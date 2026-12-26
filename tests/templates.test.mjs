import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part = (start,end) => html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const fields = [['page'],['slug'],['writer'],['editor'],['est'],['actual'],['shot'],['notes']];
let next = 0;
const uid = ()=>'id-'+(++next);
const make = ()=>({id:uid(),actual:'',writer:'',editor:''});
const code = part('function templateData(', 'function activateRundown(') +
  part('function templateNameError(', 'function setupLibrary(');
const library = {templates:[],folders:[{id:'news'}],rundowns:[]};
const state = {name:'Evening',air:'18:00',end:'18:30',anchors:[{cue:'A',name:'Lee'}],
  stories:[{id:'old',page:'A1',slug:'Open',shot:'Cam 1',script:'Welcome',actual:'1:00',locked:true,
    assigneeIds:['student'],writer:'Student',editor:'Editor',workflow:{status:'Approved'}}],
  production:{running:false,completed:['old']}};
const elements = {};
const element = () => ({children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},
  select(){},showModal(){this.open=true},close(){this.open=false},click(){}});
const $ = key=>elements[key]??=element();
let published=0,opened,view;
const api = new Function('uid','make','fields','normalizeAnchors','defaultAnchors','safeHTML','library','state',
  'isAdmin','canProduce','persistLibrary','document','$','libButton','prompt','confirm','folderView','saveLibraryUI','activateRundown','showView',
  code+';setupTemplates();return {templateData,readPreset,instantiateTemplate,openNewRundown,savePreset}')(
  uid,make,fields,anchors=>structuredClone(anchors||[]),()=>[],text=>text.replace(/<script>.*?<\/script>/g,''),
  library,state,()=>true,()=>true,()=>published++,{createElement:element},$,(text,onclick)=>({text,onclick}),()=> 'Renamed',()=>true,
  'news',()=>published++,id=>{library.active=opened=id},v=>view=v);
const submit = id=>$(id).onsubmit({preventDefault(){}});
const sample = JSON.parse(readFileSync(new URL('../examples/evening-newscast.json',import.meta.url),'utf8'));
assert.equal(api.readPreset(sample).data.stories.length,4);
$('saveTemplate').onclick();
submit('saveTemplateForm');
assert.equal(library.templates.length,1);
const template = library.templates[0];
assert.equal(template.data.stories[0].script,'Welcome');
assert.equal(template.data.stories[0].actual,undefined);
assert.equal(template.data.stories[0].assigneeIds,undefined);
assert.equal(template.data.stories[0].locked,undefined);
assert.equal(template.data.stories[0].workflow,undefined);
assert.equal(template.data.production,undefined);
assert.equal(api.templateData(state,false).stories[0].script,'');
assert.throws(()=>api.savePreset({name:'evening',data:template.data}),/already exists/);
assert.throws(()=>api.readPreset({name:'Bad',stories:[]}));
assert.throws(()=>api.readPreset({name:'Bad',stories:[null]}));
assert.throws(()=>api.readPreset({name:'Bad',air:'25:30',stories:[{}]}));
assert.equal(api.readPreset({name:'Preset',stories:[{script:'<script>bad</script>Copy'}]}).data.stories[0].script,'Copy');
$('templateList').children[0].children[2].onclick();
assert.equal(template.name,'Renamed');
api.openNewRundown();
$('templateChoice').value = template.id;
$('newRundownName').value = 'Monday';
submit('newRundownForm');
const show = library.rundowns[0];
assert.equal(show.id,opened);
assert.equal(view,'edit');
assert.equal(show.folder,'news');
assert.equal(show.data.name,'Monday');
assert.equal(show.data.air,'18:00');
assert.equal(show.data.stories[0].actual,'');
assert.notEqual(show.data.stories[0].id,'old');
assert.notEqual(api.instantiateTemplate(template,'Tuesday').stories[0].id,show.data.stories[0].id);
show.data.stories[0].slug = 'Changed';
assert.equal(template.data.stories[0].slug,'Open');
$('templateList').children[0].children.at(-1).onclick();
assert.equal(library.templates.length,0);
assert.equal(library.rundowns.length,1);
const file = {files:[{text:async()=>JSON.stringify({name:'Imported',stories:[{slug:'Weather'}]})}],value:'preset.json'};
await $('templateFile').onchange({target:file});
assert.equal(library.templates[0].data.stories[0].slug,'Weather');
assert.equal(file.value,'');
assert.ok(published>=5);
console.log('Template creation, reuse, rename, deletion, import and reset checks passed.');
