import { getDatabase } from '@netlify/database';
import { getUser, verifyRequestOrigin } from '@netlify/identity';

const headers = { 'Cache-Control': 'private, no-store' };
const json = (data, status = 200) => Response.json(data, { status, headers });

function validList(list, check) {
  if (!Array.isArray(list)) return false;
  const seen = new Set();
  return list.every(item => {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return check(item);
  });
}

function validTemplate(template) {
  const {name,data} = template;
  if (typeof name !== 'string' || !name.trim() || name.length > 100) return false;
  if (!data || typeof data.air !== 'string' || typeof data.end !== 'string' ||
      !Array.isArray(data.anchors) || !data.anchors.every(a=>typeof a?.cue==='string' && typeof a.name==='string') ||
      !Array.isArray(data.stories) || !data.stories.length) return false;
  const allowed = new Set([...writingFields,'floated']);
  return data.stories.every(story=>story && typeof story.page==='string' && typeof story.slug==='string' &&
    typeof story.script==='string' && Object.keys(story).every(key=>allowed.has(key) &&
      (key==='floated' ? typeof story[key]==='boolean' : typeof story[key]==='string')));
}

function validLibrary(value) {
  if (value?.templates !== undefined && !validList(value.templates,validTemplate)) return false;
  if (!value || !validList(value.folders, f => typeof f.name === 'string')) return false;
  if (!Array.isArray(value.rundowns) || !value.rundowns.length) return false;
  const parents = new Map(value.folders.map(f=>[f.id,f.parent]));
  for (const folder of value.folders) {
    const seen = new Set();
    let id = folder.id;
    while (id) {
      if (seen.has(id) || !parents.has(id)) return false;
      seen.add(id);
      id = parents.get(id);
    }
  }
  return validList(value.rundowns, r => {
    const show = r.data;
    if (r.folder && !parents.has(r.folder)) return false;
    return show && typeof show.name === 'string' && typeof show.air === 'string' &&
      typeof show.end === 'string' && Array.isArray(show.anchors) &&
      show.anchors.every(a => typeof a?.cue === 'string' && typeof a.name === 'string') &&
      validList(show.stories, s =>
        (s.locked === undefined || typeof s.locked === 'boolean') &&
        validAssignees(s) &&
        ['page','slug','script','actual','est'].every(key => typeof s[key] === 'string') &&
        [...writingFields].every(key => s[key] === undefined || typeof s[key] === 'string') &&
        (!s.workflow || (typeof s.workflow.status === 'string' && typeof s.workflow.notes === 'string' &&
          s.workflow.checks && typeof s.workflow.checks === 'object'))) &&
      (!show.production || ['completed','skipped'].every(key => Array.isArray(show.production[key])));
  });
}

function validAssignees(story) {
  const ids = story.assigneeIds;
  if (ids === undefined) {
    return story.assigneeId == null || typeof story.assigneeId === 'string';
  }
  return story.assigneeId == null && Array.isArray(ids) &&
    ids.every(id => typeof id === 'string' && id.length > 0) && new Set(ids).size === ids.length;
}

function assignees(story) {
  return story?.assigneeIds ?? (story?.assigneeId ? [story.assigneeId] : []);
}

const writingFields = new Set([
  'page','slug','writer','editor','segment','talent','shot','effect','graphic','vtr',
  'notes','file','est','script'
]);

// PostgreSQL jsonb can reorder keys. Compare values, including missing fields.
function equal(a,b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && equal(a[k],b[k]));
}

function sameExcept(a,b,allowed) {
  return [...new Set([...Object.keys(a),...Object.keys(b)])].every(key =>
    allowed.has(key) || (Object.hasOwn(a,key) === Object.hasOwn(b,key) && equal(a[key],b[key])));
}

const roleOrder = ['student','editor','producer','admin'];
function highestRole(roles) {
  if (!Array.isArray(roles)) return 'student';
  return roleOrder.slice().reverse().find(role=>roles.includes(role)) || 'student';
}

function maySubmitForReview(before,after) {
  if (equal(before,after)) return true;
  if (before?.status === 'Approved' || after?.status !== 'Needs review') return false;
  const initial = before ?? {status:'Not started',notes:'',checks:{script:false,graphics:false,video:false}};
  return sameExcept(initial,after,new Set(['status']));
}

function permitted(before, after, member, members) {
  const level = roleOrder.indexOf(member.role);
  const editor = level >= roleOrder.indexOf('editor');
  const producer = level >= roleOrder.indexOf('producer');
  const admin = member.role === 'admin';
  const eligibleWriters = new Set(members.map(m=>m.id));
  if (!admin) {
    if (!equal(before.templates ?? [],after.templates ?? []) || !equal(before.folders,after.folders)) return false;
    if (before.rundowns.some(old=>!after.rundowns.some(show=>show.id===old.id))) return false;
    if (!producer && !equal(before.rundowns.map(r=>r.id),after.rundowns.map(r=>r.id))) return false;
  }
  for (const show of after.rundowns) {
    const old = before.rundowns.find(r=>r.id===show.id);
    if (!producer && (!old || !sameExcept(old,show,new Set(['data','updated'])) ||
        !sameExcept(old.data,show.data,new Set(['stories'])) ||
        !equal(old.data.stories.map(s=>s.id),show.data.stories.map(s=>s.id)))) return false;
    if (producer && !admin && old && !sameExcept(old,show,new Set(['data','updated']))) return false;
    for (const story of show.data.stories) {
      const previous = old?.data.stories.find(s=>s.id===story.id);
      const assigned = assignees(story);
      if (!equal(assigned,assignees(previous)) && assigned.some(id=>!eligibleWriters.has(id))) return false;
      if (equal(previous,story) || producer) continue;
      if (!previous) return false;
      if (editor) {
        if (!sameExcept(previous,story,editorFields)) return false;
      } else if (previous.locked || !assignees(previous).includes(member.id) ||
          !sameExcept(previous,story,studentFields) || !maySubmitForReview(previous.workflow,story.workflow)) {
        return false;
      }
    }
  }
  for (const show of before.rundowns) {
    const next = after.rundowns.find(r=>r.id===show.id);
    for (const story of show.data.stories) {
      if (!story.locked) continue;
      const updated = next?.data.stories.find(s=>s.id===story.id);
      // Unlock in a separate save. Live production can still record actuals.
      if (!updated || !sameExcept(story,updated,lockedFields)) return false;
    }
  }
  return true;
}

const studentFields = new Set([...writingFields,'workflow']);
const editorFields = new Set([...studentFields,'assigneeId','assigneeIds','locked']);
const lockedFields = new Set(['locked','actual']);

async function factChecks(request, db, user, role, params) {
  const rundown = params.get('rundown');
  const story = params.get('facts');
  const [row] = await db.sql`
    SELECT w.revision AS "workspaceRevision", w.library, f.revision, f.entries
    FROM studio_workspace w
    LEFT JOIN studio_fact_checks f ON f.rundown_id = ${rundown} AND f.story_id = ${story}
    WHERE w.id = 1`;
  const show = row.library.rundowns.find(item => item.id === rundown);
  const item = show?.data.stories.find(entry => entry.id === story);
  if (!item) return json({error:'Story unavailable'},404);
  if (role === 'student' && !assignees(item).includes(user.id)) {
    return json({error:'Story access changed'},403);
  }
  const revision = row.revision ?? 0;
  if (request.method === 'GET') return json({revision, entries:row.entries ?? []});
  if (item.locked) return json({error:'Story locked'},403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({error:'Expected JSON'},415);
  }
  const body = await request.json().catch(()=>null);
  const entries = body?.entries;
  if (!Array.isArray(entries) || entries.length > 100 || !entries.every(entry =>
    typeof entry?.claim === 'string' && entry.claim.trim() && entry.claim.length <= 1000 &&
    typeof entry.source === 'string' && entry.source.length <= 2000 &&
    typeof entry.verified === 'boolean' && (!entry.verified || entry.source.trim()))) {
    return json({error:'Invalid fact checks'},400);
  }
  if (body.revision !== revision) return json({error:'Fact checks changed'},409);
  const clean = entries.map(({claim,source,verified})=>({claim:claim.trim(),source:source.trim(),verified}));
  // Recheck the authorization snapshot under a row lock before committing.
  const [saved] = await db.sql`
    INSERT INTO studio_fact_checks (rundown_id,story_id,entries)
    SELECT ${rundown}, ${story}, ${JSON.stringify(clean)}::jsonb
    FROM studio_workspace WHERE id = 1 AND revision = ${row.workspaceRevision}
    FOR SHARE
    ON CONFLICT (rundown_id,story_id) DO UPDATE
    SET entries = EXCLUDED.entries, revision = studio_fact_checks.revision + 1
    WHERE studio_fact_checks.revision = ${revision}
    RETURNING revision, entries`;
  return saved ? json(saved) : json({error:'Story or fact checks changed'},409);
}

export default async function workspace(request) {
  const user = await getUser();
  if (!user?.id || !user.email) return json({ error: 'Sign in required' }, 401);
  const db = getDatabase();
  const name = [user.userMetadata?.full_name, user.name].find(value =>
    typeof value === 'string' && value.trim() && !value.includes('@'));
  const displayName = name?.trim().slice(0,100) || null;
  // Only verified Identity claims authorize writes. The roster is for writer selection.
  const role = highestRole(user.roles);
  if (!['GET','PUT'].includes(request.method)) return json({error:'Method not allowed'},405);
  if (request.method === 'PUT') verifyRequestOrigin(request);
  const params = new URL(request.url).searchParams;
  if (params.has('facts')) return factChecks(request, db, user, role, params);
  await db.sql`
    WITH changed AS (
      INSERT INTO studio_members (id,email,role,display_name) VALUES (${user.id},${user.email},${role},${displayName})
      ON CONFLICT (id) DO UPDATE SET email=EXCLUDED.email, role=EXCLUDED.role, display_name=EXCLUDED.display_name
      WHERE studio_members.email <> EXCLUDED.email OR studio_members.role <> EXCLUDED.role
        OR studio_members.display_name IS DISTINCT FROM EXCLUDED.display_name
      RETURNING id
    )
    UPDATE studio_workspace SET revision=revision+1 WHERE id=1 AND EXISTS (SELECT 1 FROM changed)`;
  const since = Number(new URL(request.url).searchParams.get('since') ?? -1);
  const [row] = await db.sql`
    SELECT revision,library,(SELECT jsonb_agg(jsonb_build_object('id',id,'displayName',display_name,'role',role)
      ORDER BY display_name NULLS LAST, id) FROM studio_members) AS members
    FROM studio_workspace WHERE id=1 AND revision <> ${request.method==='GET' ? since : -1}`;
  if (!row) return new Response(null, { status: 204, headers });
  const member = {id:user.id,role};
  const access = {...member,members:role==='student'?[]:row.members};
  const current = {revision:row.revision,library:{templates:[],...row.library},access};
  if (request.method === 'GET') {
    if (!params.has('history')) return json(current);
    const rundown = params.get('rundown');
    const story = params.get('history');
    const show = row.library.rundowns.find(item => item.id === rundown);
    const item = show?.data.stories.find(entry => entry.id === story);
    if (!item) return json({error:'Story unavailable'},404);
    if (role === 'student' && !assignees(item).includes(user.id)) {
      return json({error:'Story access changed'},403);
    }
    const versions = await db.sql`
      SELECT revision, script, author, saved_at AS "savedAt"
      FROM studio_script_history
      WHERE rundown_id = ${rundown} AND story_id = ${story}
      ORDER BY revision DESC LIMIT 100`;
    return json({versions});
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({error:'Expected JSON'},415);
  }
  const body = await request.json().catch(()=>null);
  if (!Number.isSafeInteger(body?.revision)) return json({error:'Invalid revision'},400);
  if (body.revision !== row.revision) return json(current,409);
  if (!validLibrary(body.library)) return json({error:'Invalid rundown data'},400);
  if (row.library.templates && body.library.templates === undefined) body.library.templates = row.library.templates;
  if (!permitted(row.library,body.library,member,row.members)) return json({...current,error:'Story access changed'},403);
  const [result] = await db.sql`
    UPDATE studio_workspace
    SET library = ${JSON.stringify(body.library)}::jsonb, revision = revision + 1,
        updated_by = ${user.id}, updated_at = now()
    WHERE id = 1 AND revision = ${body.revision}
    RETURNING revision`;
  if (result) return json(result);
  return json({error:'Revision changed'},409);
}
