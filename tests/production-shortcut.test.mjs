import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source = html.slice(html.indexOf('function handleProductionShortcut'),html.indexOf('function setupWorkspace'));
const state = {view:'live',running:true,producer:true,next:true,dialog:false,menu:false,hidden:false};
const body = {closest:()=>null};
let takes = 0;
const nodes = {
  studio:{classList:{contains:()=>state.hidden}},
  liveTake:{click(){takes++;state.next=false;}},
  liveBtn:{},
  prompterMenu:{matches:()=>state.menu}
};
const handle = new Function('$','state','document',source+`
  const canProduce = () => state.producer;
  const session = () => state;
  const upcoming = () => state.next ? [{}] : [];
  let view;
  return event => {view = state.view; handleProductionShortcut(event);};
`)(id=>nodes[id],state,{querySelector:()=>state.dialog});
function press(options={}) {
  const event = {code:'Space',target:body,preventDefault(){this.defaultPrevented=true;},...options};
  handle(event);
  return !!event.defaultPrevented;
}
for (const [key,value] of Object.entries({view:'edit',running:false,producer:false,dialog:true,menu:true,hidden:true})) {
  const previous = state[key];
  state[key] = value;
  assert.equal(press(),false,key);
  state[key] = previous;
}
for (const options of [{code:'Enter'},{shiftKey:true},{ctrlKey:true},{altKey:true},{metaKey:true},
  {isComposing:true},{target:{isContentEditable:true}},{target:{closest:()=>true}}]) {
  assert.equal(press(options),false);
}
assert.equal(press({repeat:true}),true);
assert.equal(takes,0);
assert.equal(press(),true);
assert.equal(takes,1);
assert.equal(press({target:nodes.liveTake}),true);
assert.equal(takes,1);
state.next=true;
assert.equal(press({target:nodes.liveBtn}),true);
assert.equal(takes,2);
