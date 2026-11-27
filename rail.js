import {turnHidden} from './visibility.js'

// DSH draws its turn rail from two places: the host's outline of the whole log, and the window the page
// has loaded. A cut only replaces a range of that log, so both keep listing the cut turns. A theme that
// draws its own rail reads the same two places, so the fix wraps these sources and leaves both rails alone.

const hasCuts = state => Array.isArray(state?.cuts) && state.cuts.length > 0
const signature = state => JSON.stringify(state?.cuts ?? [])

// Callers compare identities, so the same input must always come back as the same output.
function remember(compute) {
  let seen,cuts,result
  return (value,state) => {
    if (value !== seen || state.cuts !== cuts) {result = compute(value,state);seen = value;cuts = state.cuts}
    return result
  }
}

function without(list,state) {
  const kept = list.filter(entry => !turnHidden(entry?.turn,state))
  return kept.length === list.length ? list : kept
}

export function outlineView() {
  const filter = remember(without)
  return (outline,state) => Array.isArray(outline) && hasCuts(state) ? filter(outline,state) : outline
}

// The chat snapshot only exposes its rail through navigation.items(); the rest passes through as it is.
export function snapshotView() {
  const filter = remember(without)
  const view = remember((snapshot,state) => ({...snapshot,navigation:{items:() => {
    const items = snapshot.navigation.items()
    return Array.isArray(items) ? filter(items,state) : items
  }}}))
  return (snapshot,state) => typeof snapshot?.navigation?.items === 'function' && hasCuts(state) ? view(snapshot,state) : snapshot
}

// Reads go through the view. Subscribers also hear the editline store, so a cut that arrives late reaches them.
// The rail only observes the store. The message rows already keep it fresh, so the rail adds no requests of its own.
function wrap(source,store,view) {
  const {getSnapshot,subscribe} = source
  if (typeof getSnapshot !== 'function' || typeof subscribe !== 'function') return () => {}
  const read = () => view(getSnapshot.call(source),store.getSnapshot())
  const listen = listener => {
    const stops = [subscribe.call(source,listener),store.observe(() => listener())]
    return () => {for (const stop of stops) if (typeof stop === 'function') stop()}
  }
  source.getSnapshot = read
  source.subscribe = listen
  return () => {
    if (source.getSnapshot === read) source.getSnapshot = getSnapshot
    if (source.subscribe === listen) source.subscribe = subscribe
  }
}

export function installRail(ctx,sessionId,store) {
  const stops = []
  const stop = () => {while (stops.length) stops.pop()()}
  try {
    const binding = ctx.sessions.binding(sessionId)
    const outline = binding?.session?.projections?.faceOf?.('turnOutline')
    const conversation = binding && ctx.uiConversation?.binding?.(sessionId)
    const chat = conversation?.target?.('chat')
    if (outline) stops.push(wrap(outline,store,outlineView()))
    if (chat) stops.push(wrap(chat,store,snapshotView()))
    if ((outline || chat) && typeof conversation?.rebuild === 'function') {
      // Anything that subscribed before the wrap has only seen the raw lists, so the first cuts, and every change
      // after them, republish the page once.
      let seen = '[]',live = true
      const check = () => {
        const next = signature(store.getSnapshot())
        if (next === seen) return
        seen = next
        queueMicrotask(() => {
          if (!live) return
          try {conversation.rebuild()} catch (error) {console.warn('dsh-editline: the turn rail could not refresh.',error)}
        })
      }
      const watch = store.observe(check)
      stops.push(() => {live = false;watch()})
      check()
    }
  } catch (error) {
    stop()
    console.warn('dsh-editline: the turn rail will keep listing edited turns.',error)
  }
  return stop
}
