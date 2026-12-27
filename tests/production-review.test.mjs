import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part = (a,b) => html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const nodes = {};
const $ = id => nodes[id] ??= {
  dataset:{},classList:{toggle(){},remove(){}},setAttribute(){},querySelectorAll(){return []},
  querySelector(){return null},focus(){},scrollIntoView(){}
};
const state = {stories:['A1','A2','A3'].map(id=>({id,page:id,slug:'Story'})),running:true,current:'A1'};
const review = new Function('$','state',part('let reviewId = null;', 'function productionStatus')+
  part("$('followStory').onclick =","$('homeBtn').onclick")+`
  const currentLive = () => state.stories.find(item=>item.id===state.current);
  const session = () => state;
  const textOf = () => '';
  return {reviewScript,refresh:()=>reviewScript(reviewId)};
`)($,state);
review.reviewScript('A3');
assert.equal($('followStory').textContent,'Return to A1 · On air');
state.current = 'A2';
review.refresh();
assert.equal($('followStory').textContent,'Return to A2 · On air');
assert.equal($('reviewText').dataset.story,'A3');
$('followStory').onclick();
assert.equal($('reviewText').dataset.story,'A2');
state.current = 'A3';
review.refresh();
assert.equal($('reviewText').dataset.story,'A3');
assert.equal($('followStory').textContent,'Follow current story');

const library = {active:'show'};
const requests = [];
let age = null;
const check = new Function('$','library','fetch','Date','isPrompt',
  'const view="live",sharedReady=true;'+part('let lastPrompterCheck','function setSyncStatus')+';return checkPrompter;');
let now = 10000;
const fetch = async (url,options)=>{
  requests.push([url,options.method]);
  return Response.json({age});
};
const studio = check($,library,fetch,{now:()=>now},false);
const display = check($,library,fetch,{now:()=>now},true);
await display();
await display();
assert.deepEqual(requests,[['/.netlify/functions/workspace?prompter=show','PUT']]);
await studio();
assert.equal($('prompterPresence').textContent,'No prompter detected');
age = 3;
now += 4000;
await studio();
assert.equal($('prompterPresence').textContent,'Prompter connected');
age = 12;
now += 4000;
await studio();
assert.equal($('prompterPresence').textContent,'Prompter last synced 12s ago');
library.active = 'new show';
age = null;
await studio();
assert.equal(requests.at(-1)[0],'/.netlify/functions/workspace?prompter=new%20show');
assert.equal($('prompterPresence').textContent,'No prompter detected');
