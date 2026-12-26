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
        ['page','slug','script','actual','est'].every(key => typeof s[key] === 'string') &&
        (!s.workflow || (typeof s.workflow.status === 'string' && typeof s.workflow.notes === 'string' &&
          s.workflow.checks && typeof s.workflow.checks === 'object'))) &&
      (!show.production || ['completed','skipped'].every(key => Array.isArray(show.production[key])));
  });
}

export default async function workspace(request) {
  const user = await getUser();
  if (!user?.id) return json({ error: 'Sign in required' }, 401);
  const db = getDatabase();
  if (request.method === 'GET') {
    const since = Number(new URL(request.url).searchParams.get('since') ?? -1);
    const [row] = await db.sql`SELECT revision, library FROM studio_workspace WHERE id=1 AND revision <> ${since}`;
    return row ? json(row) : new Response(null, { status: 204, headers });
  }
  if (request.method !== 'PUT') return json({ error: 'Method not allowed' }, 405);
  verifyRequestOrigin(request);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'Expected JSON' }, 415);
  }
  const body = await request.json().catch(() => null);
  if (!Number.isSafeInteger(body?.revision) || !validLibrary(body.library)) {
    return json({ error: 'Invalid rundown data' }, 400);
  }
  const [result] = await db.sql`
    UPDATE studio_workspace
    SET library = ${JSON.stringify(body.library)}::jsonb, revision = revision + 1,
        updated_by = ${user.id}, updated_at = now()
    WHERE id = 1 AND revision = ${body.revision}
    RETURNING revision`;
  if (result) return json(result);
  const [current] = await db.sql`SELECT revision, library FROM studio_workspace WHERE id=1`;
  return json(current, 409);
}
