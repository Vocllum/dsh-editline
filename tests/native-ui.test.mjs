import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
const req=createRequire(new URL('../package.json',import.meta.url))
const {Window}=req('happy-dom'),window=new Window({url:'https://isolated.invalid/'}),document=window.document
for(const[key,value]of Object.entries({window,document,navigator:window.navigator,HTMLElement:window.HTMLElement,Node:window.Node,MutationObserver:window.MutationObserver,IS_REACT_ACT_ENVIRONMENT:true}))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
const React=req('react'),{act}=React,{createRoot}=req('react-dom/client'),{Context}=req('@deepseek-ai/cordis')
const modules=new Map()
window.__ModuleLoader__={load({id,factory}){modules.set(id,factory(req))}}
await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-client-ui-renderer/client')))
await import(new URL('../client.js',import.meta.url))
const native=modules.get('@deepseek-ai/dsh-client-ui-renderer'),client=modules.get('dsh-editline')
async function harness(){
 const ctx=new Context(),effects=[],calls=[]
 native.apply(ctx)
 const id='session-native-ui-isolated',binding={key:id,ctx,hooks:{},keyedHooks:{},props:{sessionId:id}},source={getSnapshot:()=>binding,subscribe:()=>()=>{}}
 ctx.slots.installScope('session',{current:source,bindingSource:()=>source,renderArea:(_binding,{children})=>children})
 const node={kind:'user',data:{seq:6,time:1,source:{kind:'user'},content:[{type:'text',text:'NATIVE_UI_ORIGINAL'}]}}
 ctx.slots.register({name:'root',children:{'conversation.chat.node':{kind:'keyed',scope:'session'}}},({renderSlot})=>React.createElement('main',{'data-slot':'conversation.chat.flow'},React.createElement('section',{'data-chat-turn':'2','data-chat-node-key':'2:input-messageu2'},renderSlot('conversation.chat.node',{node,loadImage:async()=>{}},{entryKey:'user'})),React.createElement('section',{'data-chat-turn':'2','data-chat-node-key':'2:assistant-step7'},'NATIVE_UI_ASSISTANT')))
 // A real native declaration already exists. A shadow renderer must not claim it.
 const NativeUser=({renderSlotChain})=>React.createElement('p',{},renderSlotChain('conversation.chat.user.before',{source:node.data.source,kind:'user'},{fallback:null}),'NATIVE_FALLBACK')
 ctx.slots.register({name:'conversation.chat.node',key:'user',children:{'conversation.chat.user.before':{kind:'chain',scope:'session'}}},NativeUser)
 ctx.slots.registerFactory({name:'conversation.chat.user.content',scope:'session'},({content})=>React.createElement('p',{'data-test-bubble':''},content.text))
 const state={ok:true,sessionId:id,editable:[{seq:6,id:'u2'}],cuts:[],hiddenIds:[],hiddenCommandIds:[]}
 const remote={state:async()=>({ok:true,value:state}),mutate:async(_id,request)=>{calls.push(request);return{ok:true,value:{...state,editable:[],cuts:[{fromSeq:6,untilSeq:20,fromTurn:2,toTurn:3}]}}}}
 // The two places DSH draws its turn rail from, both still listing turns 1 to 4 of the raw log.
 const raw=[1,2,3,4].map(turn=>({turn})),rail={rebuilds:0,outline:{getSnapshot:()=>raw,subscribe:()=>()=>{}},chat:{getSnapshot:()=>({navigation:{items:()=>raw}}),subscribe:()=>()=>{}}}
 const sessionBinding={eventSource:{subscribe:()=>()=>{}},session:{projections:{faceOf:key=>{assert.equal(key,'turnOutline');return rail.outline}}}}
 const conversation={target:name=>{assert.equal(name,'chat');return rail.chat},rebuild:()=>{rail.rebuilds++}}
 const facade={slots:ctx.slots,effect:fn=>{const stop=fn();if(typeof stop==='function')effects.push(stop)},remote:{$mount:async()=>()=>{}},get:name=>{assert.equal(name,'remote.editline');return remote},sessions:{binding:()=>sessionBinding},uiConversation:{binding:value=>{assert.equal(value,id);return conversation}}}
 await client.apply(facade)
 const winner=ctx.slots.entriesOfSlot('conversation.chat.node').find(entry=>entry.options.key==='user')
 assert.equal(winner.component,client.MessageRow)
 const host=document.createElement('div');document.body.append(host)
 const root=createRoot(host)
 await act(async()=>root.render(ctx.slots.renderSlot('root',{})))
 const button=label=>[...host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent===label)
 async function click(label){const target=button(label);assert.ok(target,`native renderer must display ${label}`);await act(async()=>target.click())}
 async function cleanup(){await act(async()=>root.unmount());for(const stop of effects.reverse())stop();await ctx.fiber.dispose();host.remove()}
 const railTurns=()=>({outline:rail.outline.getSnapshot().map(entry=>entry.turn),loaded:rail.chat.getSnapshot().navigation.items().map(entry=>entry.turn)})
 return{ctx,host,calls,click,cleanup,rail,railTurns,sessionId:id}
}
test('real DSH registry and renderer display editing controls alongside native child declaration',async()=>{
 const x=await harness()
 assert.ok(x.host.querySelector('[aria-label="编辑"]'))
 assert.ok(x.host.querySelector('[aria-label="复制"]'))
 assert.equal(x.host.querySelector('[aria-label="重新生成"]'),null)
 assert.equal(x.host.querySelector('[aria-label="撤回此轮"]'),null)
 assert.equal(x.calls.length,0)
 assert.ok(x.ctx.slots.entries('conversation.chat.user.before'))
 await x.cleanup()
})
test('real DSH rendered editor cancels without mutating or hiding later messages',async()=>{
 const x=await harness();await x.click('编辑')
 assert.equal(x.host.querySelector('textarea').value,'NATIVE_UI_ORIGINAL')
 assert.equal(x.host.querySelector('[data-editline-hidden]'),null)
 await x.click('取消');assert.equal(x.host.querySelector('textarea'),null);assert.equal(x.calls.length,0)
 await x.cleanup()
})
test('real DSH rendered Send submits typed text and hides old assistant only on success',async()=>{
 const x=await harness();await x.click('编辑')
 const field=x.host.querySelector('textarea'),setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set
 await act(async()=>{setter.call(field,'NATIVE_UI_EDITED');field.dispatchEvent(new window.Event('input',{bubbles:true}))})
 assert.equal(x.calls.length,0);await x.click('发送')
 assert.equal(x.calls[0].text,'NATIVE_UI_EDITED')
 assert.ok(x.host.querySelector('[data-chat-node-key="2:assistant-step7"]').hasAttribute('data-editline-hidden'))
 await x.cleanup()
})
test.after(async()=>{await window.happyDOM.close()})
test('real DSH flow: the turn rail drops the edited turns and is rebuilt once',async()=>{
 const x=await harness()
 assert.deepEqual(x.railTurns(),{outline:[1,2,3,4],loaded:[1,2,3,4]})
 await x.click('编辑')
 const field=x.host.querySelector('textarea'),setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set
 await act(async()=>{setter.call(field,'NATIVE_UI_EDITED');field.dispatchEvent(new window.Event('input',{bubbles:true}))})
 assert.deepEqual(x.railTurns(),{outline:[1,2,3,4],loaded:[1,2,3,4]})
 await x.click('发送')
 assert.deepEqual(x.railTurns(),{outline:[1,4],loaded:[1,4]})
 assert.equal(x.rail.rebuilds,1)
 await x.cleanup()
 assert.deepEqual(x.railTurns(),{outline:[1,2,3,4],loaded:[1,2,3,4]})
})
