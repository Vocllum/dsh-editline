import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
const req=createRequire(new URL('../package.json',import.meta.url))
const {Window}=req('happy-dom'),window=new Window({url:'https://isolated.invalid/'}),document=window.document
for(const[key,value]of Object.entries({window,document,navigator:window.navigator,HTMLElement:window.HTMLElement,Node:window.Node,MutationObserver:window.MutationObserver,IS_REACT_ACT_ENVIRONMENT:true}))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
const React=req('react'),{act}=React,{createRoot}=req('react-dom/client')
let client
window.__ModuleLoader__={load({id,factory}){assert.equal(id,'dsh-editline');client=factory(req)}}
await import(new URL('../client.js',import.meta.url))
async function harness(mutate){
 const effects=[],registrations=[],calls=[],states=new Map()
 const initial=id=>({ok:true,sessionId:id,editable:[{seq:6,id:'u2'},{seq:11,id:'u3'}],cuts:[],hiddenIds:[],hiddenCommandIds:[]})
 const ctx={effect(fn){const stop=fn();if(typeof stop==='function')effects.push(stop)},sessions:{binding:()=>({eventSource:{subscribe:()=>()=>{}}})},
  remote:{$mount:async manifest=>{assert.equal(manifest.descriptors.length,2);return()=>{}},editline:{state:async id=>({ok:true,value:states.get(id)||initial(id)}),mutate:async(id,r)=>{calls.push(r);const value=mutate?await mutate(id,r,calls.length):{ok:true,...initial(id),cuts:[{fromSeq:6,untilSeq:20,fromTurn:2,toTurn:3}],editable:[]};states.set(id,value);return{ok:true,value}}},commands:{execute(){throw Error('Must not execute commands')}}},
  slots:{inject(_name,fn){fn()},register(def,component){registrations.push({def,component});return()=>{}}}}
 const dynamic=ctx.remote.editline
 delete ctx.remote.editline
 ctx.get=name=>{assert.equal(name,'remote.editline');return dynamic}
 await client.apply(ctx)
 const {def,component}=registrations[0],roots=[]
 const composer=document.createElement('textarea');composer.setAttribute('data-test-composer','');composer.value='DRAFT_KEEP';document.body.append(composer)
 async function mount(id='session-a'){
  const flow=document.createElement('main');flow.setAttribute('data-slot','conversation.chat.flow');document.body.append(flow)
  const user=document.createElement('section');user.setAttribute('data-chat-turn','2');user.setAttribute('data-chat-node-key','2:input-messageu2');flow.append(user)
  const assistant=document.createElement('section');assistant.setAttribute('data-chat-turn','2');assistant.setAttribute('data-chat-node-key','2:assistant-step7');assistant.textContent='ORIGINAL_ASSISTANT';flow.append(assistant)
  const later=document.createElement('section');later.setAttribute('data-chat-turn','3');later.textContent='LATER_ASSISTANT';flow.append(later)
  const root=createRoot(user);roots.push(root)
  await act(async()=>root.render(React.createElement(component,{...def.inject(id),node:{kind:'user',data:{seq:6,time:1,source:{kind:'user'},content:[{type:'text',text:'ORIGINAL_USER'}]}},renderFactorySlot:(_name,{content})=>React.createElement('p',{'data-test-bubble':''},content.text),loadImage:async()=>{}})))
  return{flow,user,assistant,later,button:label=>[...flow.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent===label)}
 }
 const view=await mount()
 async function cleanup(){await act(async()=>{for(const root of roots)root.unmount()});for(const fn of effects.reverse())fn();document.body.replaceChildren()}
 return{...view,calls,mount,composer,cleanup}
}
async function click(button){assert.ok(button,'button must exist');await act(async()=>{button.click()})}
test('opening and cancelling preserves history and composer; no RPC mutation',async()=>{
 const x=await harness();await click(x.button('编辑'));assert.ok(x.flow.querySelector('textarea'));assert.equal(x.assistant.hasAttribute('data-editline-hidden'),false);assert.equal(x.later.hasAttribute('data-editline-hidden'),false);assert.equal(x.calls.length,0);assert.equal(x.composer.value,'DRAFT_KEEP');await click(x.button('取消'));assert.equal(x.flow.querySelector('textarea'),null);assert.ok(x.flow.textContent.includes('ORIGINAL_USER'));assert.equal(x.calls.length,0);await x.cleanup()
})
test('only Send mutates; success hides assistant and later rows without commands',async()=>{
 const x=await harness();await click(x.button('编辑'));assert.equal(x.calls.length,0);await click(x.button('发送'));assert.equal(x.calls.length,1);assert.equal('mode' in x.calls[0],false);assert.equal(x.calls[0].text,'ORIGINAL_USER');assert.ok(x.assistant.hasAttribute('data-editline-hidden'));assert.ok(x.later.hasAttribute('data-editline-hidden'));assert.equal(x.composer.value,'DRAFT_KEEP');await x.cleanup()
})
test('server failure keeps editor and original history intact',async()=>{
 const x=await harness(async()=>({ok:false,error:'isolated save failure'}));await click(x.button('编辑'));await click(x.button('发送'));assert.equal(x.flow.querySelector('textarea').value,'ORIGINAL_USER');assert.ok(x.flow.textContent.includes('isolated save failure'));assert.equal(x.assistant.hasAttribute('data-editline-hidden'),false);assert.ok(x.button('取消'));await x.cleanup()
})
test('typed edits are submitted instead of original text',async()=>{
 const x=await harness();await click(x.button('编辑'))
 const field=x.flow.querySelector('textarea'),setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set
 await act(async()=>{setter.call(field,'EDITED_TEXT');field.dispatchEvent(new window.Event('input',{bubbles:true}))})
 await click(x.button('发送'));assert.equal(x.calls[0].text,'EDITED_TEXT');assert.equal(x.composer.value,'DRAFT_KEEP');await x.cleanup()
})
test('partial persistence failure retains editor; retry reuses exact request',async()=>{
 const x=await harness(async(id,_r,n)=>({ok:n>1,historyChanged:n===1,error:n===1?'isolated partial failure':undefined,sessionId:id,editable:[],cuts:[{fromSeq:6,untilSeq:20,fromTurn:2,toTurn:3}],hiddenIds:[],hiddenCommandIds:[]}));await click(x.button('编辑'));await click(x.button('发送'));assert.ok(x.flow.querySelector('textarea'));assert.equal(x.user.hasAttribute('data-editline-hidden'),false);await click(x.button('重试'));assert.equal(x.calls.length,2);assert.deepEqual(x.calls[0],x.calls[1]);await x.cleanup()
})
test('a cut never hides another session with the same turn numbers',async()=>{
 const x=await harness(),other=await x.mount('session-b');await click(x.button('编辑'));await click(x.button('发送'));assert.ok(x.assistant.hasAttribute('data-editline-hidden'));assert.equal(other.user.hasAttribute('data-editline-hidden'),false);assert.equal(other.assistant.hasAttribute('data-editline-hidden'),false);await x.cleanup()
})
test('the row offers only copy and edit; the editor has no hint text, retry or recall',async()=>{
 const x=await harness(),labelOf=b=>b.getAttribute('aria-label')||b.textContent
 assert.deepEqual([...x.flow.querySelectorAll('button')].map(labelOf),['复制','编辑'])
 await click(x.button('编辑'))
 assert.deepEqual([...x.flow.querySelectorAll('button')].map(labelOf),['取消','发送'])
 assert.equal(x.flow.textContent.includes('发送后将移除'),false);assert.equal(x.flow.querySelector('small'),null);assert.equal(x.flow.querySelector('textarea').getAttribute('rows'),'1')
 await x.cleanup()
})
test('Send is disabled when the text is empty',async()=>{
 const x=await harness();await click(x.button('编辑'))
 const field=x.flow.querySelector('textarea'),setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set
 await act(async()=>{setter.call(field,'   ');field.dispatchEvent(new window.Event('input',{bubbles:true}))})
 assert.equal(x.button('发送').disabled,true);await click(x.button('发送'));assert.equal(x.calls.length,0);await x.cleanup()
})
test('Escape cancels edit without changing session or composer',async()=>{
 const x=await harness();await click(x.button('编辑'));await act(async()=>x.flow.querySelector('textarea').dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(x.calls.length,0);assert.equal(x.flow.querySelector('textarea'),null);assert.equal(x.composer.value,'DRAFT_KEEP');await x.cleanup()
})
test('works on a plain-HTTP origin without crypto.randomUUID or the async clipboard',async()=>{
  Object.defineProperty(globalThis.crypto,'randomUUID',{value:undefined,configurable:true,writable:true})
  Object.defineProperty(window.navigator,'clipboard',{value:undefined,configurable:true,writable:true})
  const copied=[],execCommand=document.execCommand
  document.execCommand=command=>{copied.push([command,document.body.querySelector('textarea[readonly]')?.value]);return true}
  try {
    const x=await harness()
    await click(x.button('复制'))
    assert.deepEqual(copied,[['copy','ORIGINAL_USER']])
    assert.equal(document.body.querySelector('textarea[readonly]'),null)
    await click(x.button('编辑'));assert.ok(x.flow.querySelector('textarea'))
    await click(x.button('发送'));assert.equal(x.calls.length,1);assert.match(x.calls[0].requestId,/^[0-9a-f]{32}$/)
    await x.cleanup()
  } finally {
    delete globalThis.crypto.randomUUID
    delete window.navigator.clipboard
    document.execCommand=execCommand
  }
})
test.after(async()=>{await window.happyDOM.close()})
