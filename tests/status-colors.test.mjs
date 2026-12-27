import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const section = (start,end) => html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const source = section('const defaultStatusColors','const checkNames') +
  section('function productionStatus','function renderProductionTable');
const saved = {};
const storage = {getItem:key=>saved[key],setItem:(key,value)=>saved[key]=value};
function open() {
  const nodes = {}, all = [];
  const element = () => {
    const style = {setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}};
    const node = {dataset:{},style,children:[],append(...items){this.children.push(...items)},setAttribute(){}};
    all.push(node);
    return node;
  };
  const $ = key=>nodes[key]??=element();
  const document = {createElement:element,querySelectorAll:()=>all.filter(x=>x.dataset.workflowStatus)};
  const api = new Function('localStorage','document','$','workflow','ready',source+
    ';setupStatusColors();return {statusBadge,productionStatus,defaultStatusColors}')(
      storage,document,$,story=>story.workflow,story=>story.ready);
  return {...api,$};
}
saved['rundown-studio-status-colors-v1'] = JSON.stringify({'Not started':'#64748b',Writing:'#abcdef'});
const first = open();
assert.equal(first.statusBadge('Not started').style['--status-bg'],'#dc2626');
assert.equal(first.statusBadge('Writing').style['--status-bg'],'#abcdef');
const controls = first.$('statusColors').children;
assert.equal(controls.length,6);
const approved = controls.at(-1);
assert.equal(controls[0].children[1].value,'#dc2626');
assert.equal(approved.children[0].textContent,'Approved');
assert.equal(approved.children[1].value,'#15803d');
const badge = first.statusBadge('Approved');
approved.children[1].value = '#ffffff';
approved.children[1].oninput();
assert.equal(badge.style['--status-bg'],'#ffffff');
assert.equal(badge.style['--status-fg'],'#000000');
const next = open();
assert.equal(next.statusBadge('Approved').style['--status-bg'],'#ffffff');
next.$('resetStatusColors').onclick();
assert.equal(open().statusBadge('Writing').style['--status-bg'],'#2563eb');
assert.equal(open().statusBadge('Approved').style['--status-bg'],'#15803d');
assert.equal(next.statusBadge('Approved').style['--status-fg'],'#ffffff');
const story = {id:'a',workflow:{status:'Approved'}};
const production = {current:null,completed:[],skipped:[]};
assert.deepEqual(next.productionStatus(story,production).children.map(x=>x.textContent),['Approved','Checks pending']);
production.current = 'a';
assert.deepEqual(next.productionStatus(story,production).children.map(x=>x.textContent),['Approved','ON AIR']);
saved['rundown-studio-status-colors-v2'] = JSON.stringify({Approved:'invalid'});
assert.equal(open().statusBadge('Approved').style['--status-bg'],'#15803d');
console.log('Status colors, contrast, persistence, reset and production labels passed.');
