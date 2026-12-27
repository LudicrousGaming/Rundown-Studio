import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const header=html.slice(html.indexOf('<header>'),html.indexOf('</header>'));
assert.match(header,/popovertarget="prompterMenu"/);
assert.match(header,/id="prompterMenu"[^>]*popover="auto"/);
assert.doesNotMatch(header,/Open prompter|Copy prompter link/);
const code=html.slice(html.indexOf('function prompterLink()'),html.indexOf('setupStatusColors();setupLibrary()'));
const items={prompterMenu:{addEventListener(){},hidePopover(){this.closed=true}},open:{},copyPrompter:{},prompterFeedback:{}};
let opened,copied,fallback;
const library={active:'show 1'};
const navigator={clipboard:{async writeText(link){copied=link}}};
new Function('$','library','location','navigator','window','prompt','let prompterWindow;'+code)(
  key=>items[key],library,{origin:'https://example.test'},navigator,
  {open(link){opened=link;return {}}},(_,link)=>fallback=link
);
items.open.onclick();
assert.equal(items.prompterMenu.closed,true);
assert.equal(new URL(opened).searchParams.get('rundown'),'show 1');
assert.equal(new URL(opened).searchParams.get('prompter'),'1');
await items.copyPrompter.onclick();
assert.equal(copied,opened);
assert.equal(items.prompterFeedback.textContent,'Link copied');
library.active='other';
navigator.clipboard.writeText=async()=>{throw Error('Denied')};
await items.copyPrompter.onclick();
assert.equal(new URL(fallback).searchParams.get('rundown'),'other');
console.log('Prompter popout, copy and manual fallback passed.');
