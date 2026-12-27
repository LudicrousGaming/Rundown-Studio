import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const source=part('function templateData(', 'function instantiateTemplate(')+
  part('function renderLibrary()', 'function templateNameError(')+
  part('function exportRundown(', 'function setupLibrary()');
const nodes={};
const element=()=>({children:[],value:'',append(...entries){this.children.push(...entries)},replaceChildren(){this.children=[]},click(){this.onclick?.()}});
const $=key=>nodes[key]??=element();
const library={active:'active',folders:[{id:'f',name:'News'}],rundowns:[
  {id:'active',folder:'f',data:{name:'Morning',stories:[]}},
  {id:'other',folder:'f',data:{name:'Evening',air:'18:00',end:'18:30',anchors:[],
    stories:[{id:'old',slug:'Story',page:'A1',script:'[SHOT]',packageScript:{runtime:'1:12',lines:[{id:'old-line',video:'Wide',audio:'VO'}]},shot:'Camera 2',actual:'0:30',locked:true,assigneeIds:['writer']}],
    production:{running:true}}}
]};
let admin=true,download,filename,next=0;
const uid=()=>String(++next);
const document={createElement:tag=>tag==='a'?{click(){filename=this.download}}:element(),createTextNode:text=>text};
const run=new Function('$','document','library','state','isPrompt','folderView','isAdmin','canProduce','libButton','folderLabel','uid','make','fields','normalizeAnchors','safeHTML','cleanWorkflow','URL','setTimeout','persistLibrary',source+
  ';function saveLibraryUI(){persistLibrary();renderLibrary()} setupRundownImport();renderLibrary();return renderLibrary')(
    $,document,library,library.rundowns[0].data,false,'f',()=>admin,()=>admin,
    (textContent,onclick)=>({textContent,onclick}),()=> 'News',uid,()=>({id:uid()}),[['page'],['slug'],['shot'],['actual']],
    anchors=>anchors??[],text=>text,()=>({status:'Not started'}),{createObjectURL(file){download=file;return 'blob:test'}},()=>{},()=>{}
  );
const entries=()=>$('libItems').children;
const exported=entry=>entry.children.find(button=>button.textContent==='Export JSON');
assert.ok(exported(entries()[0]));
exported(entries()[1]).onclick();
assert.equal(filename,'Evening.json');
const data=await download.text();
assert.equal(JSON.parse(data).name,'Evening');
const input=$('importFile');
input.files=[{text:async()=>data}];
await input.onchange();
assert.equal(library.active,'active');
assert.equal(library.rundowns.length,3);
const imported=library.rundowns[2];
assert.equal(imported.folder,'f');
assert.notEqual(imported.id,'other');
assert.notEqual(imported.data.stories[0].id,'old');
assert.equal(imported.data.stories[0].script,'[SHOT]');
const pkg = imported.data.stories[0].packageScript;
assert.equal(pkg.runtime,'1:12');
assert.notEqual(pkg.lines[0].id,'old-line');
assert.equal(pkg.lines[0].video,'Wide');
assert.equal(pkg.lines[0].audio,'VO');
assert.equal(imported.data.stories[0].actual,'0:30');
assert.equal(imported.data.stories[0].locked,undefined);
assert.equal(imported.data.stories[0].assigneeIds,undefined);
assert.equal(imported.data.production,undefined);
input.files=[{text:async()=>JSON.stringify(library.rundowns[0].data)}];
await input.onchange();
assert.equal(library.rundowns[3].data.stories.length,0);
input.files=[{text:async()=>'{invalid'}];
await input.onchange();
assert.equal(library.rundowns.length,4);
assert.match($('rundownImportStatus').textContent,/Invalid JSON/);
admin=false;
run();
assert.equal(exported(entries()[1]),undefined);
assert.doesNotMatch(part('<header>','</header>'),/Export JSON|Import rundown/);
console.log('Per-entry export, independent import, folder placement and permissions passed.');
