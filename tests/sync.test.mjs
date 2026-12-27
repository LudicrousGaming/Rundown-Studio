import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../src/sync.js',import.meta.url),'utf8');
const copy = x => structuredClone(x);
const base = {folders:[],rundowns:[{id:'a',data:{name:'News',stories:[
  {id:'1',slug:'Open',script:'First'},{id:'2',slug:'Weather',script:'Second'}
]}}]};
const stories = library => library.rundowns[0].data.stories;
const mine = copy(base), other = copy(base);
stories(mine)[0].script = 'New script';
stories(other)[0].slug = 'New slug';
stories(other).reverse();
const {mergeLibrary} = vm.runInNewContext(source+';({mergeLibrary})');
let merged = mergeLibrary(base,mine,other);
assert.equal(merged.conflicts.length,0);
assert.equal(stories(merged.library)[1].script,'New script');
assert.equal(stories(merged.library)[1].slug,'New slug');
stories(other)[1].script = 'Different script';
assert.equal(mergeLibrary(base,mine,other).conflicts.length,1);
assert.equal(stories(mergeLibrary(base,mine,other,false).library)[1].script,'Different script');
const packageBase = copy(base);
stories(packageBase)[0].packageScript = {runtime:'1:30',lines:[{id:'one',video:'Wide',audio:'VO'}]};
const video = copy(packageBase), audio = copy(packageBase);
stories(video)[0].packageScript.lines[0].video = 'Close-up';
stories(audio)[0].packageScript.lines[0].audio = 'SOT';
const packageMerge = mergeLibrary(packageBase,video,audio);
assert.equal(packageMerge.conflicts.length,0);
assert.deepEqual(copy(stories(packageMerge.library)[0].packageScript.lines[0]),{id:'one',video:'Close-up',audio:'SOT'});
const removed = copy(base);
stories(removed).shift();
assert.equal(mergeLibrary(base,mine,removed).conflicts.length,1);
const one = copy(base), two = copy(base);
one.templates = [{id:'one',name:'Morning'}];
two.templates = [{id:'two',name:'Evening'}];
const templates = mergeLibrary(base,one,two);
assert.equal(templates.conflicts.length,0);
assert.equal(templates.library.templates.length,2);
const shared = {revision:1,library:copy(base)};
let fail = false;
function client(readOnly=false) {
  let state = copy(base), task, choice;
  const context = {
    window:{addEventListener(){}},document:{hidden:false,addEventListener(){}},
    sessionStorage:{getItem(){return null},setItem(){},removeItem(){}},
    setTimeout(fn){task=fn},clearTimeout(){},AbortSignal,
    async fetch(url, request) {
      if (fail) throw Error('offline');
      if (request.method === 'GET') {
        return Number(url.split('=')[1]) === shared.revision ? new Response(null,{status:204}) : Response.json(shared);
      }
      assert.equal(readOnly,false);
      const body = JSON.parse(request.body);
      if (body.revision !== shared.revision) return Response.json(shared,{status:409});
      shared.library = body.library;
      return Response.json({revision:++shared.revision});
    }
  };
  vm.runInNewContext(source,context);
  const change = context.startStudioSync({
    readOnly, snapshot:()=>copy(state), apply:next=>state=copy(next), initial:copy,
    status(){}, resolve(paths, fn){choice=fn}
  });
  return {run:()=>task(),state:()=>state,change,choose:local=>choice(local)};
}
const a = client(), b = client(), screen = client(true);
await Promise.all([a.run(),b.run(),screen.run()]);
stories(a.state())[0].script = 'Breaking news';
a.change();
await a.run();
await screen.run();
assert.equal(stories(screen.state())[0].script,'Breaking news');
stories(b.state())[1].slug = 'Forecast';
b.change();
await b.run();
await b.run();
await a.run();
assert.equal(stories(a.state())[1].slug,'Forecast');
assert.equal(stories(b.state())[0].script,'Breaking news');
stories(a.state())[0].script = 'On air';
a.change();
fail = true;
await a.run();
fail = false;
stories(b.state())[0].script = 'Updated';
b.change();
await b.run();
await a.run();
a.choose(true);
await a.run();
await screen.run();
assert.equal(stories(screen.state())[0].script,'On air');
console.log('Merge, conflict resolution, offline retry and prompter sync passed.');
