import assert from 'node:assert/strict'
import test from 'node:test'
import {installRail,outlineView,snapshotView} from '../rail.js'

// Ten turns and four overlapping cuts, as in a real session where one message was edited several times.
const CUTS=[{fromTurn:4,toTurn:4},{fromTurn:6,toTurn:6},{fromTurn:5,toTurn:8},{fromTurn:3,toTurn:9}]
const turns=count => Array.from({length:count},(_,index) => ({turn:index+1,prompt:`prompt ${index+1}`}))
const numbers=list => list.map(entry => entry.turn)
const chatSnapshot=items => ({order:['a'],nodes:new Map(),navigation:{items:() => items},timeline:{},legacy:{}})

function source(initial) {
  const listeners=new Set()
  let value=initial
  return {getSnapshot:() => value,subscribe:listener => {listeners.add(listener);return () => listeners.delete(listener)},set(next) {value=next;for (const listener of [...listeners]) listener()},get size() {return listeners.size}}
}

function rig(cuts=[]) {
  const outline=source(turns(10)),chat=source(chatSnapshot(turns(10))),store=source({status:'ready',cuts}),rebuilds=[]
  store.observe=store.subscribe
  const binding={session:{projections:{faceOf:key => {assert.equal(key,'turnOutline');return outline}}}}
  const conversation={target:name => {assert.equal(name,'chat');return chat},rebuild:() => rebuilds.push(1)}
  const ctx={sessions:{binding:id => id === 's1' ? binding : undefined},uiConversation:{binding:id => {assert.equal(id,'s1');return conversation}}}
  return {ctx,outline,chat,store,rebuilds,cut:next => store.set({status:'ready',cuts:next})}
}

test('the outline drops every cut turn and keeps the others in order',() => {
  const outline=turns(10),result=outlineView()(outline,{cuts:CUTS})
  assert.deepEqual(numbers(result),[1,2,10])
  assert.equal(result[0],outline[0])
})

test('with no cut, or a cut that matches nothing, the original list comes back',() => {
  const view=outlineView(),outline=turns(5)
  assert.equal(view(outline,{cuts:[]}),outline)
  assert.equal(view(outline,{cuts:[{fromTurn:8,toTurn:9}]}),outline)
  assert.equal(view(undefined,{cuts:CUTS}),undefined)
})

test('one input gives one output until the list or the cuts change',() => {
  const view=outlineView(),outline=turns(10),state={cuts:CUTS}
  const first=view(outline,state)
  assert.equal(view(outline,{...state}),first)
  assert.notEqual(view(turns(10),state),first)
  assert.deepEqual(numbers(view(outline,{cuts:[{fromTurn:2,toTurn:2}]})),[1,3,4,5,6,7,8,9,10])
})

test('the loaded window is filtered through navigation.items() and the rest of the snapshot is untouched',() => {
  const view=snapshotView(),items=turns(10),snapshot=chatSnapshot(items)
  assert.equal(view(snapshot,{cuts:[]}),snapshot)
  const shaped=view(snapshot,{cuts:CUTS})
  assert.deepEqual(numbers(shaped.navigation.items()),[1,2,10])
  assert.equal(shaped.navigation.items(),shaped.navigation.items())
  assert.equal(shaped.order,snapshot.order)
  assert.equal(shaped.timeline,snapshot.timeline)
  assert.equal(snapshot.navigation.items(),items)
  const bare={order:[]}
  assert.equal(view(bare,{cuts:CUTS}),bare)
})

test('installed on a session, both rail sources lose cut turns, including a cut that arrives later',() => {
  const x=rig(),heard=[],stop=installRail(x.ctx,'s1',x.store)
  x.outline.subscribe(() => heard.push('outline'))
  x.chat.subscribe(() => heard.push('chat'))
  assert.deepEqual(numbers(x.outline.getSnapshot()),[1,2,3,4,5,6,7,8,9,10])
  x.cut(CUTS)
  assert.deepEqual(heard.sort(),['chat','outline'])
  assert.deepEqual(numbers(x.outline.getSnapshot()),[1,2,10])
  assert.deepEqual(numbers(x.chat.getSnapshot().navigation.items()),[1,2,10])
  stop()
})

test('the page is rebuilt once per change of cuts, not on every refresh',async() => {
  const x=rig(),stop=installRail(x.ctx,'s1',x.store)
  x.store.set({status:'ready',cuts:[]})
  await Promise.resolve()
  assert.equal(x.rebuilds.length,0)
  x.cut(CUTS);x.cut(CUTS.map(cut => ({...cut})))
  await Promise.resolve()
  assert.equal(x.rebuilds.length,1)
  x.cut([{fromTurn:2,toTurn:2}])
  await Promise.resolve()
  assert.equal(x.rebuilds.length,2)
  x.cut(CUTS);stop()
  await Promise.resolve()
  assert.equal(x.rebuilds.length,2)
})

test('stopping puts the original functions back and lets go of the store',() => {
  const x=rig(),{getSnapshot,subscribe}=x.outline,chatGet=x.chat.getSnapshot,stop=installRail(x.ctx,'s1',x.store)
  assert.notEqual(x.outline.getSnapshot,getSnapshot)
  const quiet=x.outline.subscribe(() => {})
  assert.ok(x.store.size > 0)
  quiet();stop()
  assert.equal(x.outline.getSnapshot,getSnapshot)
  assert.equal(x.outline.subscribe,subscribe)
  assert.equal(x.chat.getSnapshot,chatGet)
  assert.equal(x.store.size,0)
})

test('stopping does not undo a wrapper that someone else put on top',() => {
  const x=rig(),stop=installRail(x.ctx,'s1',x.store),later=() => 'later'
  x.outline.getSnapshot=later
  stop()
  assert.equal(x.outline.getSnapshot,later)
})

test('cuts that exist when the rail is installed are published once',async() => {
  const x=rig(CUTS),stop=installRail(x.ctx,'s1',x.store)
  await Promise.resolve()
  assert.equal(x.rebuilds.length,1)
  assert.deepEqual(numbers(x.outline.getSnapshot()),[1,2,10])
  stop()
})

test('the rail only observes the store and never starts its refreshes',() => {
  const x=rig()
  x.store.subscribe=() => {throw new Error('the rail must not activate the store')}
  const stop=installRail(x.ctx,'s1',x.store),quiet=x.outline.subscribe(() => {})
  assert.ok(x.store.size > 0)
  quiet();stop()
  assert.equal(x.store.size,0)
})

test('a rail that cannot be reached leaves everything as it was',() => {
  const warnings=[],warn=console.warn
  console.warn=(...args) => warnings.push(args)
  try {
    const x=rig(),before=[x.outline.getSnapshot,x.outline.subscribe,x.chat.getSnapshot,x.chat.subscribe]
    assert.doesNotThrow(() => installRail({sessions:{binding:() => undefined}},'s1',x.store)())
    assert.doesNotThrow(() => installRail({sessions:{binding:() => ({})}},'s1',x.store)())
    assert.equal(warnings.length,0)
    const broken={getSnapshot:() => {throw new Error('state unreadable')},subscribe:() => () => {}}
    assert.doesNotThrow(() => installRail(x.ctx,'s1',broken)())
    assert.deepEqual([x.outline.getSnapshot,x.outline.subscribe,x.chat.getSnapshot,x.chat.subscribe],before)
    assert.equal(warnings.length,1)
  } finally {console.warn=warn}
})
