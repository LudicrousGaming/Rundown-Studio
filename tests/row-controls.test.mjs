import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part = (a,b) => html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code = part('function assignees(', 'function rejectedEdit(') +
  part('const rowMoveKey', 'function setupResizableRundownColumns()') +
  part('const defaultStatusColors', 'const checkNames');
function element(tag='div') {
  return {tag,children:[],style:{setProperty(k,v){this[k]=v}},dataset:{},classList:{toggle(){},add(){}},setAttribute(key,value){this[key]=value},
    append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},
    closest(){return this},querySelector(tag){return this.children.find(c=>c.tag===tag)},
    focus(){},addEventListener(){},showModal(){this.open=true},close(){this.open=false},
    offsetWidth:260,offsetHeight:310,getBoundingClientRect(){return {top:10,left:10}}};
}
const nodes = new Map();
const $ = id => {
  if (!nodes.has(id)) nodes.set(id,element());
  return nodes.get(id);
};
$('rowMoveMode').value = 'arrows';
$('rowControls').value = 'fixed';
let saved = {};
const storage = {getItem:key=>saved[key],setItem:(key,value)=>saved[key]=value};
const story={id:'a',page:'A1',slug:'Open',locked:false,assigneeId:'a'};
const account={id:'a',role:'admin',members:[{id:'a',displayName:'Alex'},{id:'b',displayName:null}]};
const state={stories:[story]};
const library={active:'show'};
let opened;
const controls = new Function('fetch','$','document','window','localStorage','account','state','library','canEdit','canProduce','canWrite','libButton','addDragHandle','workflow','fields','selected','timing','sync','renderEditor','selectStory',code+';return {renderRows,openRowMenu}')(
  async()=>({ok:true,json:async()=>({writers:account.members})}),$,{createElement:element,createTextNode:text=>({textContent:text})},{innerWidth:800,innerHeight:600},storage,account,state,library,
  ()=>account.role!=='student',()=>['producer','admin'].includes(account.role),s=>!s.locked && account.role!=='student',
  (text,fn)=>({...element('button'),textContent:text,onclick:fn}),
  parent=>parent.append({...element('button'),textContent:'⠿'}),()=>({status:'Writing'}),[['page','Page',75],['slug','Story Slug',190]],null,()=>{},()=>{},()=>{},id=>opened=id
);
const row = ()=>$('rows').children[0];
const actions = ()=>row().children[0].children;
controls.renderRows();
assert.equal(row().children.length,5);
assert.equal(row().children[1].children[0].value,'A1');
const line = row().children[2].children[0];
assert.equal(line.className,'statusLine');
assert.equal(line.style['--status-bg'],'#2563eb');
assert.match(line['aria-label'],/A1 · Open — Writing/);
line.onclick();
assert.equal(opened,'a');
assert.equal(row().children[2].children[1].value,'Open');
assert.equal(actions().at(-1).children[0].textContent,'Alex');
await actions().at(-1).children[0].onclick();
const choices = $('writerList').children;
assert.equal(choices[0].children[0].checked,true);
assert.match(choices[1].children[1].textContent,/Unnamed writer/);
choices[1].children[0].checked=true;
choices[1].children[0].onchange();
$('cancelWriters').onclick();
assert.equal(story.assigneeId,'a');
await actions().at(-1).children[0].onclick();
const second = $('writerList').children[1].children[0];
second.checked=true;
second.onchange();
$('saveWriters').onclick();
assert.deepEqual(story.assigneeIds,['a','b']);
assert.equal(story.assigneeId,undefined);
assert.equal(actions().at(-1).children[0].textContent,'2 writers');
assert.equal(actions().at(-1).children[1].textContent,'🔓');
$('rowControls').value='menu';
$('rowControls').onchange();
assert.deepEqual(actions().map(x=>x.textContent),['⠿','✎']);
assert.equal($('movePreference').hidden,true);
row().oncontextmenu({preventDefault(){},clientX:795,clientY:590});
assert.equal($('rowMenu').style.left,'532px');
assert.equal($('rowMenu').style.top,'282px');
const menu = $('rowMenuActions').children;
assert.ok(menu.some(x=>x.textContent==='Add package script'));
assert.ok(menu.some(x=>x.textContent==='Move up'));
assert.ok(menu.some(x=>x.textContent==='Delete story'));
menu.at(-2).children[1].onclick();
assert.equal(story.locked,true);
assert.equal($('rowMenu').open,false);
assert.deepEqual(actions().map(x=>x.textContent),['✎']);
row().onkeydown({key:'F10',shiftKey:true,preventDefault(){}});
assert.equal($('rowMenuActions').children.some(x=>x.textContent==='Add package script'),false);
assert.equal($('rowMenuActions').children.at(-2).children[1].textContent,'Unlock');
assert.equal($('rowMenuActions').children.at(-2).children[0].disabled,true);
$('rowMenu').close();
story.locked=false;
account.role='editor';
controls.renderRows();
assert.deepEqual(actions().map(x=>x.textContent),['✎']);
row().oncontextmenu({preventDefault(){}});
assert.equal($('rowMenuActions').children.at(-2).children[0].disabled,false);
assert.equal($('rowMenuActions').children.at(-1).children[0].disabled,false);
assert.equal($('rowMenuActions').children.some(x=>x.textContent==='Delete story'),false);
account.role='producer';
controls.renderRows();
assert.deepEqual(actions().map(x=>x.textContent),['⠿','✎']);
row().oncontextmenu({preventDefault(){}});
assert.equal($('rowMenuActions').children.some(x=>x.textContent==='Delete story'),true);
account.role='student';
controls.renderRows();
row().oncontextmenu({preventDefault(){}});
assert.equal($('rowMenuActions').children.some(x=>x.textContent==='Delete story'),false);
assert.equal($('rowMenuActions').children.at(-1).children[0].disabled,true);
console.log('Fixed and menu layouts, writer names, edge positioning and locked access passed.');
