import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../netlify/functions/workspace.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'');
let account = null, originVerified = false;
let record = {revision:0,library:{folders:[],rundowns:[]}};
const db = {
  async sql(parts,...values) {
    if (parts[0].includes('UPDATE')) {
      const [library,user,revision] = values;
      assert.equal(user,account.id);
      if (revision !== record.revision) return [];
      record = {revision:revision+1,library:JSON.parse(library)};
      return [{revision:record.revision}];
    }
    return values[0] === record.revision ? [] : [record];
  }
};
const handler = new Function('getDatabase','getUser','verifyRequestOrigin',source.replace('export default async function workspace','return async function workspace'))(
  ()=>db,()=>account,()=>{originVerified=true}
);
const url = 'https://example.test/.netlify/functions/workspace';
const get = query => handler(new Request(url+query));
const put = body => handler(new Request(url,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
assert.equal((await get('')).status,401);
account = {id:'editor'};
assert.equal((await get('?since=0')).status,204);
const body = {revision:0,library:{folders:[],rundowns:[{id:'show',data:{name:'News',air:'17:00',end:'17:30',anchors:[],stories:[{id:'1',page:'A1',slug:'Open',script:'Hello',est:'0:30',actual:''}]}}]}};
assert.equal((await put(body)).status,200);
assert.equal(originVerified,true);
account = {id:'producer'};
assert.equal((await put(body)).status,409);
assert.equal((await get('?since=0')).status,200);
assert.equal((await put({revision:1,library:{rundowns:[],folders:[]}})).status,400);
console.log('Authenticated read, stale-write rejection and validation passed.');
