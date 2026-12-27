import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part = (a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code = part('fields=[',';const make=')+';'+part('function seconds(v)','function getStory')+
  part('function cueText','function timing()');
const first = {id:'a',shot:'Camera 1',slug:'Open',actual:'0:20',est:'0:30',script:'[Shot] [TAKE VO]'};
const next = {id:'b',shot:'Camera 2',slug:'Weather',actual:'',est:'0:40',script:'[Shot] [TAKE VO]'};
const state = {air:'23:59:50',end:'00:01:00',anchors:[{cue:'ANCHOR',name:'Lee'}],
  stories:[first,{id:'float',floated:true,est:'2:00',actual:''},next]};
const {cueText,rundownTiming,fields} = new Function('state','workflow','let '+code+
  ';return {cueText,rundownTiming,fields}')(state,()=>({status:'Approved'}));
const {rows,total} = rundownTiming();
assert.equal(total,60);
assert.equal(rows.has('float'),false);
assert.equal(cueText('[Shot]',first),'[Camera 1]');
assert.equal(cueText('[  sHoT ]',next),'[Camera 2]');
assert.equal(cueText('[Story Slug]',next),'[Weather]');
assert.equal(cueText('[Actual]',next),'[Actual]');
assert.equal(cueText('[Graphic]',{graphic:'  '}),'[Graphic]');
assert.equal(cueText('[TAKE VO]',first),'[TAKE VO]');
assert.equal(cueText('{ANCHOR}',first),'{Lee}');
state.anchors.push({cue:'ANCHOR 1',name:'  Ryan Ingram  '});
assert.equal(cueText('{ANCHOR 1:first}',first),'Ryan');
assert.equal(cueText('{ANCHOR 1:FULL}',first),'Ryan Ingram');
assert.equal(cueText('{ANCHOR 1}',first),'{Ryan Ingram}');
assert.equal(cueText('{ANCHOR 2:FIRST}',first),'{ANCHOR 2:FIRST}');
assert.equal(cueText('(pause)',first),'(pause)');
assert.equal(cueText('[Status]',first),'[Approved]');
assert.equal(cueText('[Front Time]',next,rows.get('b')),'[00:00:10]');
assert.equal(cueText('[Back Time]',first,rows.get('a')),'[00:00:00]');
for(const [key,label] of fields) assert.equal(cueText('['+label+']',{[key]:'Sample'}),'[Sample]');
next.shot = 'Camera 3';
assert.equal(cueText('[Shot]',next),'[Camera 3]');
assert.equal(next.script,'[Shot] [TAKE VO]');
assert.match(html,/styled\(s,rows.get\(s.id\)\)/);
assert.match(html,/styled\(story,rundownTiming\(\).rows.get\(story.id\)\)/);
console.log('Row-linked cues, fallback text, speaker cues and timing passed.');
