import React,{useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react'
import {PACKAGE,REMOTE} from './contract.js'
import {installRail} from './rail.js'
import {hideNode,seqHidden} from './visibility.js'
const h = React.createElement
const EMPTY = Object.freeze({status:'loading',editable:[],cuts:[],hiddenIds:[],hiddenCommandIds:[]})
function textOf(content) {return (content || []).filter(part => part.type === 'text').map(part => part.text).join('\n')}
function contentOf(content) {
  const attachments=[],extraBlocks=[]
  for (const part of content || []) {
    if (part.type === 'text') continue
    if ((part.type === 'image' || part.type === 'file') && part.attachment) attachments.push({type:part.type,attachment:part.attachment})
    else extraBlocks.push(part)
  }
  return {text:textOf(content),attachments,extraBlocks}
}
const labels = {edit:'编辑',copy:'复制'}
function Icon({name}) {
  const paths={edit:'m11.5 2.5 2 2-8 8-3 1 1-3 8-8ZM10 4l2 2',copy:'M5 5h8v9H5zM3 11H2V2h8v1'}
  return h('svg',{width:16,height:16,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:1.3,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[name]}))
}
function requestIdOf() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID().replaceAll('-','')
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),byte => byte.toString(16).padStart(2,'0')).join('')
}
function copyText(text) {
  const legacy=() => {
    const previous=document.activeElement,area=document.createElement('textarea')
    area.value=text;area.setAttribute('readonly','');area.style.cssText='position:fixed;top:0;left:0;opacity:0;pointer-events:none'
    document.body.append(area);area.select()
    try {document.execCommand('copy')} catch {}
    area.remove();previous?.focus?.()
  }
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(legacy)
  else legacy()
}
function fit(field) {
  if (!field) return
  field.style.height='auto'
  if (field.scrollHeight > 0) field.style.height=`${field.scrollHeight}px`
}
export function MessageRow({node,renderFactorySlot,loadImage,sessionId,store}) {
  const data=node.data,snapshot=useSyncExternalStore(store.subscribe,store.getSnapshot)
  const original=textOf(data.content),content=useMemo(() => contentOf(data.content),[data.content])
  const [editing,setEditing]=useState(false),[draft,setDraft]=useState(original),[busy,setBusy]=useState(false),[error,setError]=useState(''),[requestId,setRequestId]=useState(null),[heldTarget,setHeldTarget]=useState(null),[recovering,setRecovering]=useState(false)
  const field=useRef(null),row=useRef(null),lastRequest=useRef(null)
  const editable=snapshot.editable?.find(item => item.seq === data.seq)
  const hidden=seqHidden(data.seq,snapshot)
  useLayoutEffect(() => {if (editing) {field.current?.focus();field.current?.setSelectionRange(draft.length,draft.length)}},[editing])
  useLayoutEffect(() => {if (editing) fit(field.current)},[editing,draft])
  useLayoutEffect(() => {
    if (!editing) return
    const refit=() => fit(field.current)
    window.addEventListener('resize',refit)
    return () => window.removeEventListener('resize',refit)
  },[editing])
  function open() {setDraft(original);setError('');setHeldTarget(editable);setRecovering(false);setRequestId(requestIdOf());setEditing(true)}
  function cancel() {if (busy) return;setEditing(false);setError('');setRequestId(null);setHeldTarget(null)}
  async function submit() {
    if (busy || !(heldTarget || editable)) return
    setBusy(true);setError('')
    const request=recovering ? lastRequest.current : {requestId,seq:data.seq,messageId:(heldTarget || editable).id,originalText:original,text:draft}
    lastRequest.current=request
    try {
      const result=await store.mutate(request)
      if (!result.ok) {setRecovering(result.historyChanged === true);setError(result.error || '操作未完成，编辑文字已保留。');return}
      setEditing(false);setRequestId(null)
    } catch (failure) {setError(failure.message || '连接失败，编辑文字已保留，请重试。')}
    finally {setBusy(false)}
  }
  if (hidden && !editing) return h('span',{'data-editline-empty':true,'data-editline-session':sessionId,ref:row})
  const facts={...(data.referenceLabels ? {sessionLabels:data.referenceLabels} : {}),...(data.skillNames ? {skillNames:data.skillNames} : {})}
  const renderContent=prepared => renderFactorySlot('conversation.chat.user.content',{content:prepared,loadImage,facts,interactive:true})
  const button=(name,onClick,disabled=false) => h('button',{type:'button',className:'editline-icon',title:labels[name],'aria-label':labels[name],disabled,onClick:event => {event.stopPropagation();onClick()}},h(Icon,{name}))
  return h('div',{className:'editline-row',ref:row,'data-editline-row':true,'data-editline-session':sessionId,'data-editline-editing':editing || undefined},
    editing ? h('div',{className:'editline-edit'},
      content.attachments.length > 0 || content.extraBlocks.length > 0 ? renderContent({...content,text:''}) : null,
      h('div',{className:'editline-box'},
        h('textarea',{ref:field,value:draft,rows:1,'aria-label':'编辑消息',disabled:busy || recovering,onChange:event => {setDraft(event.target.value);setRequestId(requestIdOf())},onKeyDown:event => {if (event.nativeEvent.isComposing) return;if (event.key === 'Escape') {event.stopPropagation();cancel()}if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {event.preventDefault();void submit()}}}),
        h('div',{className:'editline-bar'},
          h('button',{type:'button',className:'editline-btn',disabled:busy,onClick:cancel},recovering ? '关闭' : '取消'),
          h('button',{type:'button',className:'editline-btn editline-primary',title:'发送（Ctrl+Enter）',disabled:busy || !draft.trim(),onClick:() => void submit()},busy ? '正在发送…' : recovering ? '重试' : '发送'))))
      : renderContent(content),
    error ? h('div',{className:'editline-error',role:'alert'},error) : null,
    snapshot.status === 'error' ? h('div',{className:'editline-error',role:'alert'},`消息编辑暂不可用：${snapshot.error}`) : null,
    !editing ? h('div',{className:'editline-actions'},typeof data.time === 'number' ? h('time',{},new Date(data.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})) : null,
      button('copy',() => copyText(original)),
      data.source?.kind === 'user' ? h('span',{key:'edit',title:!editable ? '这条消息已不在有效上下文中' : undefined},button('edit',open,!editable)) : null) : null)
}
export function createStore(ctx,sessionId,scan) {
  let snapshot=EMPTY,bindingStop,timer,inflight,dirty=false,stopped=false
  const listeners=new Set(),observers=new Set()
  const remote=() => ctx.get('remote.editline')
  const notify=() => {for (const listener of [...listeners,...observers]) listener();scan(sessionId,snapshot)}
  // Identical cuts keep their identity, so the rail only recomputes when a cut really changed.
  const accept=value => {snapshot={...value,cuts:JSON.stringify(value.cuts) === JSON.stringify(snapshot.cuts) ? snapshot.cuts : value.cuts,status:'ready'};notify()}
  async function refresh() {
    if (stopped) return
    if (inflight) {dirty=true;return inflight}
    inflight=(async() => {
      try {
        const reply=await remote().state(sessionId)
        if (reply.ok && reply.value.ok) accept(reply.value)
        else {snapshot={...snapshot,status:'error',error:reply.value?.error || reply.error?.message || '读取消息状态失败'};notify()}
      } catch (error) {snapshot={...snapshot,status:'error',error:error.message};notify()}
    })()
    try {await inflight} finally {inflight=undefined;if (dirty) {dirty=false;void refresh()}}
  }
  function schedule() {clearTimeout(timer);timer=setTimeout(() => {void refresh()},120)}
  const api={
    subscribe(listener) {
      listeners.add(listener)
      if (!bindingStop) {bindingStop=ctx.sessions.binding(sessionId)?.eventSource.subscribe(schedule) || (() => {});void refresh()}
      return () => {listeners.delete(listener);if (!listeners.size) {bindingStop?.();bindingStop=undefined;clearTimeout(timer)}}
    },
    getSnapshot:() => snapshot,
    // Hears every change without starting the refreshes that a subscription starts; the turn rail uses it.
    observe(listener) {observers.add(listener);return () => observers.delete(listener)},
    async mutate(request) {
      const response=await remote().mutate(sessionId,request)
      if (!response.ok) throw new Error(response.error?.message || '连接失败，编辑文字已保留。')
      const value=response.value
      if (value.sessionId) accept(value)
      return value
    },
    refresh,
    close(){stopped=true;bindingStop?.();clearTimeout(timer);listeners.clear();observers.clear()},
  }
  return api
}
export const CSS=`
[data-editline-hidden]{display:none!important}
.editline-row{display:flex;flex-direction:column;align-items:flex-end;gap:8px;min-width:0;width:100%;font:inherit}
.editline-actions{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-tertiary,#999);font-size:12px;padding:0 7px}
.editline-icon{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;background:transparent;color:inherit;border-radius:7px;cursor:pointer}
.editline-icon:hover{background:var(--dsw-alias-interactive-bg-hover,#ffffff14);color:var(--dsw-alias-label-primary,#eee)}
.editline-icon:disabled{opacity:.35;cursor:default}
.editline-edit{display:flex;flex-direction:column;align-items:flex-end;gap:8px;width:100%}
.editline-box{box-sizing:border-box;width:100%;padding:12px 16px 10px;border-radius:var(--dsw-radius-xl,20px);background:var(--dsw-specific-bubble,#2c2c2e);color:var(--dsw-alias-label-primary,#f9fafb)}
.editline-box textarea{display:block;box-sizing:border-box;width:100%;max-height:50vh;margin:0;padding:0;border:0;outline:none;resize:none;overflow-y:auto;background:transparent;color:inherit;font:inherit;font-size:var(--dsh-content-font-size,14px);line-height:calc(22px + var(--dsh-content-font-delta,0px))}
.editline-box textarea:disabled{opacity:.7}
.editline-bar{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
.editline-btn{height:32px;padding:0 16px;border:0;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,#ffffff14);color:inherit;cursor:pointer;font:inherit;font-size:13px;font-weight:500}
.editline-btn:hover{filter:brightness(1.15)}
.editline-primary{background:var(--dsw-alias-label-primary,#f9fafb);color:var(--dsw-alias-bg-base,#0f0f0f)}
.editline-primary:hover{filter:brightness(.92)}
.editline-btn:disabled{opacity:.4;cursor:default;filter:none}
.editline-error{color:var(--dsw-alias-state-error-primary,#f87171);font-size:12px;max-width:760px}
`
export const inject=['remote','sessions','uiConversation','slots']
export async function apply(ctx) {
  const unmount=await ctx.remote.$mount({package:PACKAGE,descriptors:REMOTE.invocations})
  ctx.effect(() => unmount,'editline: remote')
  const style=document.createElement('style');style.setAttribute('data-editline','');style.textContent=CSS;document.head.append(style)
  ctx.effect(() => () => style.remove(),'editline: styles')
  const stores=new Map(),activeStates=new Map()
  function scan(sessionId,state) {
    activeStates.set(sessionId,state)
    // The page renders one active conversation. Scope by that conversation's renderer rows.
    const flows=new Set()
    for (const row of document.querySelectorAll('[data-editline-session]')) {
      if (row.getAttribute('data-editline-session') !== sessionId) continue
      const flow=row.closest('[data-slot="conversation.chat.flow"]')
      if (flow) flows.add(flow)
    }
    for (const flow of flows) {
      for (const node of flow.querySelectorAll('[data-chat-turn],[data-chat-node-key]')) {
        const turn=node.hasAttribute('data-chat-turn') ? Number(node.getAttribute('data-chat-turn')) : NaN
        if (!node.querySelector('[data-editline-editing]') && hideNode({key:node.getAttribute('data-chat-node-key') || '',turn},state)) node.setAttribute('data-editline-hidden','')
        else node.removeAttribute('data-editline-hidden')
      }
    }
  }
  const observer=new MutationObserver(() => {for (const [id,state] of activeStates) scan(id,state)})
  observer.observe(document.body,{childList:true,subtree:true})
  ctx.effect(() => () => {observer.disconnect();for (const store of stores.values()) store.close();for (const node of document.querySelectorAll('[data-editline-hidden]')) node.removeAttribute('data-editline-hidden')},'editline: session state')
  // The turn rail reads the whole-log outline and the loaded window, which still list cut turns. One install per session binding.
  const rails=new Map()
  let closed=false
  ctx.effect(() => () => {closed=true;for (const rail of rails.values()) rail.stop();rails.clear()},'editline: turn rail')
  function attach(id,store) {
    const binding=ctx.sessions.binding(id)
    if (closed || !binding || rails.get(id)?.binding === binding) return
    rails.get(id)?.stop()
    rails.set(id,{binding,stop:installRail(ctx,id,store)})
  }
  const getStore=id => {
    if (!stores.has(id)) stores.set(id,createStore(ctx,id,scan))
    const store=stores.get(id)
    if (rails.get(id)?.binding !== ctx.sessions.binding(id)) queueMicrotask(() => attach(id,store))
    return store
  }
  // Chat owns conversation.chat.user.before even while its renderer is shadowed.
  // Redeclaring that child rejects this entire registration in the real registry.
  ctx.slots.inject('conversation.chat.node',() => ctx.slots.register({name:'conversation.chat.node',key:'user',priority:-1000,
    inject:sessionId => ({sessionId,store:getStore(sessionId)})},MessageRow))
}
