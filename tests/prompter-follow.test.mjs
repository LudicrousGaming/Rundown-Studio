import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source = html.slice(html.indexOf('const followProductionKey'),html.indexOf("window.addEventListener('message'"));
const saved = new Map();
const storage = {getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
const listeners = [];
function open() {
  const nodes = {
    followProduction:{},followProductionBar:{},
    scroll:{scrollTop:10,clientHeight:100,getBoundingClientRect:()=>({top:0})},
    pcontent:{querySelectorAll:()=>[{dataset:{id:'A2'},getBoundingClientRect:()=>({top:138})}]}
  };
  const window = {addEventListener(type,fn){if(type==='storage') listeners.push(fn);}};
  const run = new Function('$','localStorage','window',source+`
    const isPrompt = true, library = {active:'show'};
    let state = {production:{current:'A1'}}, renders = 0;
    function renderPrompt(){renders++;}
    return {receive, state:()=>state, renders:()=>renders};
  `)(id=>nodes[id],storage,window);
  return {...run,nodes};
}
const studio = open();
const display = open();
const message = {rundown:'show',show:{production:{current:'A2'}}};
assert.equal(display.nodes.followProductionBar.checked,true);
display.receive(message);
assert.equal(display.nodes.scroll.scrollTop,110);
display.receive(message);
assert.equal(display.nodes.scroll.scrollTop,110);
studio.nodes.followProduction.checked=false;
studio.nodes.followProduction.onchange();
const [key,newValue] = [...saved][0];
listeners.forEach(fn=>fn({key,newValue}));
assert.equal(display.nodes.followProductionBar.checked,false);
const remote = open();
assert.equal(remote.nodes.followProduction.checked,false);
remote.receive(message);
assert.equal(remote.nodes.scroll.scrollTop,10);
assert.equal(remote.state(),message.show);
assert.equal(remote.renders(),1);
remote.nodes.followProductionBar.checked=true;
remote.nodes.followProductionBar.onchange();
assert.equal(remote.nodes.followProduction.checked,true);
assert.equal(remote.nodes.scroll.scrollTop,10);
remote.receive({rundown:'show',show:{production:{current:'A1'}}});
remote.receive(message);
assert.equal(remote.nodes.scroll.scrollTop,110);
