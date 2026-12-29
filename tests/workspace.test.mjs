import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../netlify/functions/workspace.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'');
let account = null, originVerified = false;
const members = [];
let record = {revision:0,library:{folders:[],rundowns:[]}};
const db = {
  async sql(parts,...values) {
    const query = parts.join('?');
    if (query.includes('INSERT INTO studio_prompter_checkins')) {
      assert.equal(values[0],values[1]);
      return record.library.rundowns.some(r=>r.id===values[0]) ? [{rundown_id:values[0]}] : [];
    }
    if (query.includes('FROM studio_prompter_checkins')) {
      return values[0]==='show' ? [{age:12}] : [];
    }
    if (query.includes('FROM studio_script_history')) {
      assert.deepEqual(values,['show','1']);
      return [{revision:1,script:'Original'}];
    }
    if (query.includes('INSERT INTO studio_members')) {
      const [id,email,role,displayName] = values;
      const existing = members.find(m=>m.id===id);
      if (!existing || existing.role !== role || existing.displayName !== displayName) {
        if (existing) Object.assign(existing,{role,displayName});
        else members.push({id,role,displayName});
        record.revision++;
      }
      return [];
    }
    if (query.includes('UPDATE studio_workspace')) {
      const [library,user,revision] = values;
      assert.equal(user,account.id);
      if (revision !== record.revision) return [];
      record = {revision:revision+1,library:JSON.parse(library)};
      return [{revision:record.revision}];
    }
    return values[0] === record.revision ? [] : [{...record,members}];
  }
};
let removed = null;
const identity = {listUsers:async ({page})=>page===1 ? members.filter(m=>m.id!==removed) : []};
const handler = new Function('admin','getDatabase','getUser','verifyRequestOrigin',source.replace('export default async function workspace','return async function workspace'))(
  identity,()=>db,()=>account,()=>{originVerified=true}
);
const url = 'https://example.test/.netlify/functions/workspace';
const get = (query='') => handler(new Request(url+query));
const write = (method,body) => handler(new Request(url,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
const put = library => write('PUT',{revision:record.revision,library});
const role = (id,role) => write('PATCH',{id,role,revision:record.revision});
const story = library => library.rundowns[0].data.stories[0];
const editor = {roles:['admin'],id:'editor',email:'editor@example.org'};
const student = {userMetadata:{roles:['admin'],full_name:'  Jordan Lee  '},id:'writer',email:'writer@example.org'};
const other = {id:'other',email:'other@example.org'};
assert.equal((await get()).status,401);
account = editor;
assert.equal((await (await get()).json()).access.role,'admin');
assert.equal((await get('?since='+record.revision)).status,204);
const library = {folders:[],rundowns:[{id:'show',data:{name:'News',air:'17:00',end:'17:30',anchors:[],stories:[{id:'1',page:'A1',slug:'Open',script:'Hello',est:'0:30',actual:''}]}}]};
assert.equal((await put(library)).status,200);
assert.equal(originVerified,true);
account = student;
const access = (await (await get()).json()).access;
assert.equal(access.role,'student');
assert.deepEqual(access.members,[]);
assert.equal((await role(student.id,'admin')).status,405);
const draft = structuredClone(library);
story(draft).script = 'My copy';
assert.equal((await put(draft)).status,403);
account = other;
await get();
account = {...other,roles:['admin']};
assert.equal((await (await get()).json()).access.role,'admin');
assert.equal((await role(student.id,'admin')).status,405);
account = other;
assert.equal((await (await get()).json()).access.role,'student');
assert.equal((await put(draft)).status,403);
account = editor;
const roster = (await (await get()).json()).access.members;
assert.equal(roster.find(m=>m.id===student.id).displayName,'Jordan Lee');
assert.equal(roster.find(m=>m.id===other.id).displayName,null);
assert.equal(roster.some(m=>m.email),false);
student.userMetadata.full_name = 'Jordan Smith';
account = student;
await get();
account = editor;
assert.equal((await (await get()).json()).access.members.find(m=>m.id===student.id).displayName,'Jordan Smith');
story(library).assigneeId = editor.id;
assert.equal((await put(library)).status,200);
assert.equal(story(record.library).assigneeId,editor.id);
story(library).assigneeId = 'unknown';
assert.equal((await put(library)).status,403);
story(library).assigneeId = student.id;
assert.equal((await put(library)).status,200);
account = student;
story(draft).assigneeId = student.id;
story(draft).slug = 'Updated';
assert.equal((await put(draft)).status,200);
// Preserve the legacy assignment and add a second student.
account = editor;
const shared = structuredClone(record.library);
delete story(shared).assigneeId;
story(shared).assigneeIds = [student.id,other.id];
assert.equal((await put(shared)).status,200);
account = other;
story(shared).script = 'Second writer';
assert.equal((await put(shared)).status,200);
account = student;
story(shared).slug = 'Joint story';
assert.equal((await put(shared)).status,200);
const escalation = structuredClone(shared);
story(escalation).assigneeIds = [student.id];
assert.equal((await put(escalation)).status,403);
account = editor;
for (const ids of [[student.id,student.id],[student.id,42],[''],null]) {
  const bad = structuredClone(shared);
  story(bad).assigneeIds = ids;
  assert.equal((await put(bad)).status,400);
}
const unknown = structuredClone(shared);
story(unknown).assigneeIds = [student.id,'unknown'];
assert.equal((await put(unknown)).status,403);
const lockedShared = structuredClone(shared);
story(lockedShared).locked = true;
assert.equal((await put(lockedShared)).status,200);
for (const writer of [student,other]) {
  account = writer;
  const blocked = structuredClone(lockedShared);
  story(blocked).script = 'Locked write';
  assert.equal((await put(blocked)).status,403);
}
account = editor;
story(lockedShared).locked = false;
assert.equal((await put(lockedShared)).status,200);
story(shared).assigneeIds = [student.id];
assert.equal((await put(shared)).status,200);
account = other;
story(shared).script = 'Removed writer';
assert.equal((await put(shared)).status,403);
account = student;
story(shared).script = 'Remaining writer';
assert.equal((await put(shared)).status,200);
Object.assign(draft,structuredClone(shared));
const stale = record.revision;
for (const change of [
  s=>s.locked=true, s=>s.assigneeIds=[other.id], s=>s.actual='1:00',
  s=>s.workflow={status:'Approved',notes:'',checks:{}}
]) {
  const altered = structuredClone(draft);
  change(story(altered));
  assert.equal((await put(altered)).status,403);
}
account = other;
story(draft).script = 'Other copy';
assert.equal((await put(draft)).status,403);
account = editor;
const locked = structuredClone(record.library);
story(locked).locked = true;
assert.equal((await put(locked)).status,200);
account = student;
assert.equal((await write('PUT',{revision:stale,library:draft})).status,409);
story(draft).locked = true;
assert.equal((await put(draft)).status,403);
account = editor;
assert.equal((await put(draft)).status,403);
const reassigned = structuredClone(locked);
story(reassigned).assigneeIds = [editor.id];
assert.equal((await put(reassigned)).status,403);
story(locked).locked = false;
assert.equal((await put(locked)).status,200);
account = student;
story(draft).locked = false;
assert.equal((await put(draft)).status,200);
assert.equal((await put({rundowns:[],folders:[]})).status,400);
const withTemplate = structuredClone(record.library);
withTemplate.templates = [{id:'t',name:'Evening',data:{air:'17:00',end:'17:30',anchors:[],stories:[{page:'A1',slug:'Open',script:''}]}}];
assert.equal((await put(withTemplate)).status,403);
account = editor;
assert.equal((await put(withTemplate)).status,200);
const invalidTemplate = structuredClone(withTemplate);
invalidTemplate.templates[0].data.stories[0].locked=true;
assert.equal((await put(invalidTemplate)).status,400);
account = student;
const changed = structuredClone(withTemplate);
changed.templates[0].name='Other';
assert.equal((await put(changed)).status,403);
const legacy = structuredClone(withTemplate);
delete legacy.templates;
story(legacy).script='Student edit';
assert.equal((await put(legacy)).status,200);
assert.equal(record.library.templates[0].name,'Evening');
console.log('Role, assignment, locked row, stale revision and authorization checks passed.');

// Netlify roles stack, with the highest recognized role taking precedence.
const tier = async (id,roles) => {
  account = {id,email:id+'@example.org',roles};
  return (await (await get()).json()).access;
};
assert.equal((await tier('writer',['student','unrelated'])).role,'student');
assert.equal((await tier('chief',['producer','admin','editor'])).role,'admin');
assert.equal((await tier('desk',['student','editor'])).role,'editor');
assert.equal((await tier('director',['editor','producer'])).role,'producer');
assert.equal((await tier('writer',['Admin'])).role,'student');
const attempt = async (change,status) => {
  const data = structuredClone(record.library);
  change(data,story(data));
  assert.equal((await put(data)).status,status);
};
await attempt((data,s)=>{s.workflow={status:'Needs review',notes:'',checks:{script:false,graphics:false,video:false}}},200);
await attempt((data,s)=>{s.workflow.status='Approved'},403);
await attempt((data,s)=>{s.workflow.checks.script=true},403);
await attempt((data,s)=>{s.workflow.notes='Unauthorized'},403);
await attempt((data,s)=>{s.assigneeIds=['writer','other']},403);
const history = '?rundown=show&history=1';
assert.equal((await get(history)).status,200);
await tier('unassigned',[]);
assert.equal((await get(history)).status,403);
assert.equal((await get('?rundown=missing&history=1')).status,404);
const pkg = {runtime:'1:30',lines:[{id:'one',video:'Wide',audio:'VO'}]};
await attempt((data,s)=>{s.packageScript=pkg},403);
await tier('writer',[]);
await attempt((data,s)=>{s.packageScript=pkg},200);
await attempt((data,s)=>{s.packageScript.runtime='1:90'},400);
await attempt((data,s)=>{s.packageScript.lines.push({...pkg.lines[0]})},400);
await tier('desk',['editor']);
assert.equal((await (await get(history)).json()).versions[0].script,'Original');
await attempt((data,s)=>{s.script='Editor copy';s.workflow.status='Approved';s.assigneeIds=['writer','other']},200);
await attempt((data,s)=>{s.locked=true},200);
await attempt((data,s)=>{s.script='Locked'},403);
await attempt((data,s)=>{delete s.packageScript},403);
await attempt((data,s)=>{s.locked=false},200);
await attempt((data,s)=>{s.actual='0:20'},403);
await attempt(data=>{data.rundowns[0].data.production={completed:[],skipped:[],running:true}},403);
await attempt(data=>{data.rundowns.push({...structuredClone(data.rundowns[0]),id:'extra'})},403);
await attempt(data=>{data.rundowns[0].data.stories.push({...story(data),id:'extra'})},403);
await tier('writer',[]);
assert.equal((await get(history)).status,200);
await tier('director',['producer','editor']);
await attempt((data,s)=>{s.script='Producer copy';s.assigneeIds=['other'];s.workflow.status='Editing'},200);
await attempt(data=>{data.rundowns.push({...structuredClone(data.rundowns[0]),id:'extra'})},200);
await attempt((data,s)=>{s.actual='0:20';data.rundowns[0].data.production={completed:[],skipped:[],running:true}},200);
await attempt(data=>{data.rundowns[0].data.stories.push({...story(data),id:'second'});data.rundowns[0].data.stories.reverse()},200);
await attempt(data=>{data.rundowns.pop()},403);
await attempt(data=>{data.templates[0].name='Producer template'},403);
await attempt(data=>{data.folders.push({id:'folder',name:'Season'})},403);
await tier('chief',['admin']);
await attempt(data=>{data.folders.push({id:'folder',name:'Season'});data.templates[0].name='Admin template';data.rundowns.pop()},200);
await tier('director',[]);
await attempt((data,s)=>{s.script='Lost producer access'},403);
console.log('Stacked role and review permissions passed.');

const beforeCheck = structuredClone(record);
originVerified = false;
const report = id => handler(new Request(url+'?prompter='+id,{method:'PUT'}));
assert.equal((await report('show')).status,204);
assert.equal(originVerified,true);
assert.equal((await report('missing')).status,404);
assert.deepEqual(await (await get('?prompter=show')).json(),{age:12});
assert.deepEqual(await (await get('?prompter=other')).json(),{age:null});
assert.deepEqual(record,beforeCheck);
account = null;
assert.equal((await get('?prompter=show')).status,401);
assert.equal((await report('show')).status,401);

await tier('desk',['editor']);
removed = 'writer';
const activeRoster = await (await get('?writers')).json();
assert.equal(activeRoster.writers.some(m=>m.id===removed),false);
await attempt((data,s)=>{s.assigneeIds=[removed]},403);
await attempt((data,s)=>{s.slug='Keep past credits'},200);
