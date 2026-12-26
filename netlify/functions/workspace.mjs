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

function validLibrary(value) {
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
        (s.assigneeId === undefined || s.assigneeId === null || typeof s.assigneeId === 'string') &&
        ['page','slug','script','actual','est'].every(key => typeof s[key] === 'string') &&
        [...writingFields].every(key => s[key] === undefined || typeof s[key] === 'string') &&
        (!s.workflow || (typeof s.workflow.status === 'string' && typeof s.workflow.notes === 'string' &&
          s.workflow.checks && typeof s.workflow.checks === 'object'))) &&
      (!show.production || ['completed','skipped'].every(key => Array.isArray(show.production[key])));
  });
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

function permitted(before, after, member, members) {
  const admin = member.role === 'admin';
  const students = new Set(members.filter(m=>m.role==='student').map(m=>m.id));
  if (!admin && (!equal(before.folders,after.folders) ||
      !equal(before.rundowns.map(r=>r.id),after.rundowns.map(r=>r.id)))) return false;
  for (const show of after.rundowns) {
    const old = before.rundowns.find(r=>r.id===show.id);
    if (!admin && (!old || !sameExcept(old,show,new Set(['data','updated'])) ||
        !sameExcept(old.data,show.data,new Set(['stories'])) ||
        !equal(old.data.stories.map(s=>s.id),show.data.stories.map(s=>s.id)))) return false;
    for (const story of show.data.stories) {
      const previous = old?.data.stories.find(s=>s.id===story.id);
      if (story.assigneeId && story.assigneeId !== previous?.assigneeId && !students.has(story.assigneeId)) return false;
      if (!admin && !equal(previous,story)) {
        if (!previous || previous.locked || previous.assigneeId !== member.id ||
            !sameExcept(previous,story,writingFields)) return false;
      }
    }
  }
  for (const show of before.rundowns) {
    const next = after.rundowns.find(r=>r.id===show.id);
    for (const story of show.data.stories) {
      if (!story.locked) continue;
      const updated = next?.data.stories.find(s=>s.id===story.id);
      // A locked story must be unlocked in its own save before editing or deleting it.
      if (!updated || !sameExcept(story,updated,new Set(['locked','actual']))) return false;
    }
  }
  return true;
}

export default async function workspace(request) {
  const user = await getUser();
  if (!user?.id || !user.email) return json({ error: 'Sign in required' }, 401);
  const db = getDatabase();
  const owner = process.env.STUDIO_ADMIN_ID;
  const trusted = user.id === owner;
  const role = trusted ? 'admin' : 'student';
  // Register a signed-in account once. A new member or a trusted promotion refreshes all clients.
  await db.sql`
    WITH changed AS (
      INSERT INTO studio_members (id,email,role) VALUES (${user.id},${user.email},${role})
      ON CONFLICT (id) DO UPDATE SET email=EXCLUDED.email,
        role=CASE WHEN EXCLUDED.role='admin' THEN 'admin' ELSE studio_members.role END
      WHERE studio_members.email <> EXCLUDED.email OR
        (EXCLUDED.role='admin' AND studio_members.role <> 'admin')
      RETURNING id
    )
    UPDATE studio_workspace SET revision=revision+1 WHERE id=1 AND EXISTS (SELECT 1 FROM changed)`;
  const since = Number(new URL(request.url).searchParams.get('since') ?? -1);
  const [row] = await db.sql`
    SELECT revision,library,(SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,'role',role)
      ORDER BY email) FROM studio_members) AS members
    FROM studio_workspace WHERE id=1 AND revision <> ${request.method==='GET' ? since : -1}`;
  if (!row) return new Response(null, { status: 204, headers });
  const member = row.members.find(m=>m.id===user.id);
  const access = {id:user.id,role:member.role,owner:trusted,members:member.role==='admin'?row.members.map(m=>({...m,owner:m.id===owner})):[]};
  const current = {revision:row.revision,library:row.library,access};
  if (request.method === 'GET') return json(current);
  if (!['PUT','PATCH'].includes(request.method)) return json({error:'Method not allowed'},405);
  verifyRequestOrigin(request);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({error:'Expected JSON'},415);
  }
  const body = await request.json().catch(()=>null);
  if (!Number.isSafeInteger(body?.revision)) return json({error:'Invalid revision'},400);
  if (body.revision !== row.revision) return json(current,409);
  if (request.method === 'PATCH') {
    if (member.role !== 'admin' || body.id === user.id || body.id === owner) return json({error:'Role change denied'},403);
    if (!['student','admin'].includes(body.role) || !row.members.some(m=>m.id===body.id)) return json({error:'Invalid member'},400);
    const [changed] = await db.sql`
      WITH updated AS (
        UPDATE studio_workspace SET revision=revision+1 WHERE id=1 AND revision=${row.revision}
        RETURNING revision
      )
      UPDATE studio_members SET role=${body.role} WHERE id=${body.id} AND EXISTS (SELECT 1 FROM updated)
      RETURNING id`;
    return changed ? json({ok:true}) : json({error:'Reload before changing roles'},409);
  }
  if (!validLibrary(body.library)) return json({error:'Invalid rundown data'},400);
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
