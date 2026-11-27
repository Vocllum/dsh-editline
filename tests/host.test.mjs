import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {EditLine,cleanCheckpoints,stateOf} from '../history.js'
const req=createRequire(new URL('../package.json',import.meta.url))
const {Session}=await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-session')))
const llm=await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-llm')))
const {assertReleasedV4Relationships}=await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-session-format-v3-to-v4')))
const known=new Set(['turn/start','turn/end','step/start','step/end','system/message','developer/message','user/message','assistant/message','tool/call','tool/result','command/run','command/done'])
function fixture(){
 const session=Session.create('session-isolated-edit'),prompts=[]
 for(let turn=1;turn<=3;turn++){
  session.append('turn/start',{turn});session.append('step/start',{turn,step:1})
  if(turn===1)session.append('system/message',{turn,step:1,message:llm.createSystemMessage('Ordinary isolated test.')},{surfaceOp:'append'})
  session.append('user/message',llm.createUserMessage({content:[{type:'text',text:`QUESTION_${turn}`}],source:{kind:'user',rpcId:`normal-${turn}`}}),{surfaceOp:'append'})
  if(turn===2){
   session.append('assistant/message',{turn,step:1,stream:[],message:llm.createMessage({role:'assistant',content:[{type:'tool-call',id:'call-2',name:'ordinary_test',arguments:'{}'}],source:{kind:'model',provider:'isolated-test',model:'ordinary-test'}})},{surfaceOp:'append'})
   session.append('tool/call',{turn,step:1,callId:'call-2',name:'ordinary_test',arguments:'{}'})
   session.append('tool/result',{turn,step:1,message:llm.createToolResultMessage({callId:'call-2',content:[{type:'text',text:'TOOL_RESULT_2'}],isError:false})},{surfaceOp:'append'})
  }
  session.append('assistant/message',{turn,step:1,stream:[],message:llm.createMessage({role:'assistant',content:[{type:'text',text:`ANSWER_${turn}`}],source:{kind:'model',provider:'isolated-test',model:'ordinary-test'}})},{surfaceOp:'append'})
  session.append('step/end',{turn,step:1});session.append('turn/end',{turn,reason:{kind:'completed'}})
 }
 const agent={id:session.id,session,inbox:{nextTurn:[],nextStep:[],clear(){this.nextTurn=[];this.nextStep=[]}},cancelCount:0,cancel(){this.cancelCount++;this.inbox.clear()},async whenIdle(){},runMaintenance:fn=>fn(new AbortController().signal),followup:message=>{prompts.push(message);agent.inbox.nextTurn.push(message)}}
 let flushCount=0
 const editor=new EditLine({flush:async source=>{flushCount++;validate(source);return true}})
 const user=turn=>session.snapshotEvents().find(e=>e.type==='user/message'&&e.data.content?.some(p=>p.text===`QUESTION_${turn}`))
 const request=turn=>({requestId:`isolated_request_${turn}`,seq:user(turn).seq,messageId:user(turn).data.id,originalText:`QUESTION_${turn}`,text:`EDITED_${turn}`})
 validate(session);return{session,agent,editor,prompts,user,request,flushCount:()=>flushCount}
}
function validate(s){assertReleasedV4Relationships({header:{...s.header,version:4},events:s.snapshotEvents(),inheritedEventCount:0},known);assert.deepEqual(Session.create(s.id,s.snapshotEvents(),s.header).deriveMessages(),s.deriveMessages())}
function assertTail(session,target){const text=JSON.stringify(session.deriveMessages().map(message=>message.content));for(let i=1;i<=3;i++)for(const p of ['QUESTION','ANSWER'])assert.equal(text.includes(`${p}_${i}`),i<target);assert.equal(text.includes('TOOL_RESULT_2'),target>2)}
function deliver(f){
 f.session.append('turn/start',{turn:4});f.session.append('step/start',{turn:4,step:1});cleanCheckpoints({agent:f.agent,turn:4,step:1})
 for(const message of f.agent.inbox.nextTurn)f.session.append('user/message',message,{surfaceOp:'append'})
 f.agent.inbox.clear();f.session.append('assistant/message',{turn:4,step:1,stream:[],message:llm.createMessage({role:'assistant',content:[{type:'text',text:'NEW_REPLY'}],source:{kind:'model',provider:'isolated-test',model:'ordinary-test'}})},{surfaceOp:'append'})
 f.session.append('step/end',{turn:4,step:1});f.session.append('turn/end',{turn:4,reason:{kind:'completed'}});validate(f.session)
}
for(const turn of [1,2,3])test(`edit turn ${turn}: same session, exact tail removed, replay and new request valid`,async()=>{
 const f=fixture(),before=f.session.snapshotEvents(),r=await f.editor.mutate(f.agent,f.request(turn))
 assert.equal(r.ok,true);assert.equal(f.session.id,'session-isolated-edit');assert.equal(f.prompts.length,1);assertTail(f.session,turn);assert.deepEqual(f.session.snapshotEvents().slice(0,before.length),before);validate(f.session)
 deliver(f);assertTail(f.session,turn);assert.ok(JSON.stringify(f.session.deriveMessages()).includes(`EDITED_${turn}`));assert.ok(f.session.deriveMessages().every(m=>m.content.length>0));assert.equal(f.session.snapshotEvents().some(e=>e.type.startsWith('command/')),false)
})
test('sending the original text unchanged resends the same content',async()=>{
 const f=fixture();await f.editor.mutate(f.agent,{...f.request(2),text:'QUESTION_2'})
 assert.equal(f.prompts.length,1);assert.deepEqual(f.prompts[0].content.map(part=>part.text),['QUESTION_2']);assertTail(f.session,2);deliver(f);assert.ok(f.session.deriveMessages().every(m=>m.content.length>0))
})
test('the removed retry and recall modes are rejected without touching the session',async()=>{
 const f=fixture(),before=f.session.snapshotEvents()
 for(const mode of ['retry','recall','edit'])assert.throws(()=>f.editor.mutate(f.agent,{...f.request(2),mode}),/不支持的字段/)
 assert.deepEqual(f.session.snapshotEvents(),before);assert.equal(f.agent.cancelCount,0);assert.equal(f.prompts.length,0)
})
test('a checkpoint written under the 0.1.x package name is still recognised and cleaned',async()=>{
 const f=fixture();await f.editor.mutate(f.agent,f.request(2))
 const events=structuredClone(f.session.snapshotEvents()),marker=events.find(e=>e.type==='user/message'&&e.data.source?.kind==='plugin:dsh-editline')
 assert.ok(marker);marker.data.source.kind='plugin:dsh-message-actions'
 const legacy=Session.create(f.session.id,events,f.session.header);f.agent.session=legacy
 const state=stateOf(f.agent);assert.equal(state.cuts.length,1);assert.equal(state.cuts[0].fromTurn,2);assert.ok(state.hiddenIds.includes(marker.data.id))
 legacy.append('turn/start',{turn:4});legacy.append('step/start',{turn:4,step:1});cleanCheckpoints({agent:f.agent,turn:4,step:1})
 for(const message of f.agent.inbox.nextTurn)legacy.append('user/message',message,{surfaceOp:'append'})
 validate(legacy);const text=JSON.stringify(legacy.deriveMessages());assert.ok(text.includes('EDITED_2'));assert.equal(text.includes('QUESTION_2'),false)
 assert.ok(legacy.deriveMessages().every(m=>m.content.length>0));assert.ok(stateOf(f.agent).hiddenIds.length>=2)
})
test('same request is idempotent',async()=>{const f=fixture(),r=f.request(2);await f.editor.mutate(f.agent,r);await f.editor.mutate(f.agent,r);assert.equal(f.prompts.length,1)})
test('competing edits cannot both replace a stale target',async()=>{const f=fixture(),r=f.request(2);const results=await Promise.allSettled([f.editor.mutate(f.agent,r),f.editor.mutate(f.agent,{...r,requestId:'competing_request_2'})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.prompts.length,1)})
test('mismatched original text is rejected without cancelling or changing history',async()=>{const f=fixture(),before=f.session.snapshotEvents();await assert.rejects(f.editor.mutate(f.agent,{...f.request(2),originalText:'not the same'}));assert.deepEqual(f.session.snapshotEvents(),before);assert.equal(f.agent.cancelCount,0)})
test('nonhuman and wrong message ids cannot be edited',async()=>{const f=fixture(),r=f.request(2);await assert.rejects(f.editor.mutate(f.agent,{...r,messageId:'wrong'}));await assert.rejects(f.editor.mutate(f.agent,{...r,seq:0}));assert.equal(f.agent.cancelCount,0)})
test('pre-cancelled request never changes history',async()=>{const f=fixture(),before=f.session.snapshotEvents(),c=new AbortController();c.abort();await assert.rejects(f.editor.mutate(f.agent,f.request(2),c.signal));assert.deepEqual(f.session.snapshotEvents(),before)})
test('missing persistence never changes history',async()=>{const f=fixture(),before=f.session.snapshotEvents();f.editor.flush=async()=>false;await assert.rejects(f.editor.mutate(f.agent,f.request(2)));assert.deepEqual(f.session.snapshotEvents(),before);assert.equal(f.agent.cancelCount,0)})
test('failed checkpoint save can resume the same operation without duplicate prompts',async()=>{
 const f=fixture(),request=f.request(2);let count=0;f.editor.flush=async()=>{if(++count===2)throw Error('isolated disk error');return true}
 const r=await f.editor.mutate(f.agent,request);assert.equal(r.ok,false);assert.equal(r.historyChanged,true);assert.equal(f.prompts.length,0);validate(f.session)
 f.editor.flush=async s=>{validate(s);return true};assert.equal((await f.editor.mutate(f.agent,request)).ok,true);assert.equal(f.prompts.length,1);deliver(f)
})
test('replay of a checkpoint permits safe recovery after restart',async()=>{
 const f=fixture(),r=f.request(3);let count=0;f.editor.flush=async()=>{if(++count===2)throw Error('isolated disk error');return true};await f.editor.mutate(f.agent,r)
 f.agent.session=Session.create(f.session.id,f.session.snapshotEvents(),f.session.header);f.editor.flush=async()=>true;assert.equal((await f.editor.mutate(f.agent,r)).ok,true);assert.equal(f.prompts.length,1)
})
test('legacy redo records are hidden, never copied into model input',()=>{
 const f=fixture();f.session.append('command/run',{commandId:'test-redo',name:'redo',args:'10',source:{kind:'user'}});f.session.append('command/done',{commandId:'test-redo',kind:'success'});assert.deepEqual(stateOf(f.agent).hiddenCommandIds,['test-redo']);assert.equal(JSON.stringify(f.session.deriveMessages()).includes('test-redo'),false);validate(f.session)
})
test('invalid or empty requests do not touch the session',async()=>{const f=fixture(),before=f.session.snapshotEvents();assert.throws(()=>f.editor.mutate(f.agent,{...f.request(2),text:''}));assert.throws(()=>f.editor.mutate(f.agent,{...f.request(2),seq:-1}));assert.deepEqual(f.session.snapshotEvents(),before)})
