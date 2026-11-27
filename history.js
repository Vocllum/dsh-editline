import {randomUUID, createHash} from 'node:crypto'
import {SOURCE, LEGACY_SOURCES, requestOf} from './contract.js'

const clone = value => JSON.parse(JSON.stringify(value))
const refuse = message => { throw new Error(message) }
const checkAbort = signal => signal?.throwIfAborted()
const IDLE_WAIT_MS = 20_000

// Checkpoints are empty user messages this plugin appends to cut the live context.
const OWN_KINDS = new Set([SOURCE, ...LEGACY_SOURCES])
const CLEANUP_KINDS = new Set([...OWN_KINDS].map(kind => `${kind}:cleanup`))
const REQUIRED_AGENT_METHODS = ['cancel', 'whenIdle', 'runMaintenance', 'followup']

export const textOf = content => (content ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n')

const messageOf = event => (event.type === 'user/message' ? event.data : event.data?.message)
const kindOf = event => messageOf(event)?.source?.kind
const isPerson = event => event?.type === 'user/message' && event.data?.source?.kind === 'user'
const isCheckpoint = event => event.type === 'user/message' && OWN_KINDS.has(kindOf(event))

function turnIndex(events) {
  const turnBySeq = new Map()
  let turn = 0
  for (const event of events) {
    if (event.type === 'turn/start') turn = event.data.turn
    turnBySeq.set(event.seq, turn)
  }
  return turnBySeq
}

// A "cut" is one replaced range of the log: [fromSeq, untilSeq) is hidden from the page.
export function cutsOf(session) {
  const events = session.snapshotEvents()
  const bySeq = new Map(events.map(event => [event.seq, event]))
  const turnBySeq = turnIndex(events)
  const cuts = []
  for (const event of events) {
    const op = event.surfaceOp
    if (!op || op === 'append') continue
    const {startSeq, endSeq} = op
    const own = isCheckpoint(event)
    // Older tools cut the log with an empty system message, or tagged their marker as a recall.
    const emptyRedo = event.type === 'system/message' && messageOf(event)?.content?.length === 0 && isPerson(bySeq.get(startSeq))
    const kind = kindOf(event)
    const oldRecall = typeof kind === 'string' && /retrace|message-recall|message-ops/.test(kind)
    if (!own && !emptyRedo && !oldRecall) continue
    const target = bySeq.get(own ? event.data.source.targetSeq : startSeq)
    if (!target || !Number.isSafeInteger(startSeq) || !Number.isSafeInteger(endSeq)) continue
    cuts.push({
      fromSeq: target.seq, untilSeq: event.seq,
      fromTurn: turnBySeq.get(target.seq), toTurn: turnBySeq.get(endSeq),
      targetId: messageOf(target)?.id, markerId: messageOf(event)?.id,
    })
  }
  return cuts
}

export function stateOf(agent) {
  const session = agent.session
  const events = session.snapshotEvents()
  const live = new Set(session.surface.nodes)
  const cuts = cutsOf(session)
  const hidden = new Set(cuts.map(cut => cut.markerId))
  for (const event of events) {
    if (isCheckpoint(event) || CLEANUP_KINDS.has(kindOf(event))) hidden.add(messageOf(event)?.id)
  }
  return {
    ok: true,
    sessionId: session.id,
    revision: events.at(-1)?.seq ?? -1,
    editable: events.filter(event => isPerson(event) && live.has(event.seq)).map(event => ({seq: event.seq, id: event.data.id})),
    cuts,
    hiddenIds: [...hidden].filter(Boolean),
    hiddenCommandIds: events.filter(event => event.type === 'command/run' && event.data.name === 'redo').map(event => event.data.commandId),
  }
}

function findTarget(session, request) {
  const target = session.eventAt(request.seq)
  if (!isPerson(target) || target.data.id !== request.messageId) refuse('原消息的位置发生了变化，请刷新页面后重试。编辑过的文字还在。')
  if (!session.surface.nodes.includes(request.seq)) refuse('这条消息已被撤回、替换或压缩，不能直接编辑。编辑过的文字还在。')
  if (textOf(target.data.content) !== request.originalText) refuse('原消息已经变了，请核对后重试。编辑过的文字还在。')
  return target
}

function wasSent(agent, id) {
  const queued = [...agent.inbox.nextTurn, ...agent.inbox.nextStep]
  return queued.some(message => message.id === id)
    || agent.session.snapshotEvents().some(event => event.type === 'user/message' && event.data.id === id)
}

// Attachments and other blocks stay where they were; the first text block carries the new text.
export function withText(content, text) {
  const first = content.findIndex(part => part.type === 'text')
  if (first === -1) return [{type: 'text', text}, ...content.map(clone)]
  return content.flatMap((part, index) => {
    if (part.type !== 'text') return [clone(part)]
    return index === first ? [{type: 'text', text}] : []
  })
}

// Once the first new request is inside a real turn and step, fold each checkpoint into an
// empty developer message so it never reaches the model.
export function cleanCheckpoints({agent, turn, step}) {
  const session = agent.session
  const live = new Set(session.surface.nodes)
  for (const event of session.snapshotEvents()) {
    if (!isCheckpoint(event) || !live.has(event.seq)) continue
    const message = {id: randomUUID(), role: 'developer', content: [], source: {kind: `${SOURCE}:cleanup`, checkpointId: event.data.id}}
    session.append('developer/message', {turn, step, message}, {
      surfaceOp: {op: 'replace', startSeq: event.seq, endSeq: event.seq},
      sourceEventSeqs: [event.seq],
    })
  }
}

const findCheckpoint = (session, requestId) =>
  session.snapshotEvents().find(event => isCheckpoint(event) && event.data.source.requestId === requestId)

export class EditLine {
  constructor({flush}) {
    this.flush = flush
    this.tails = new Map()
  }

  // Edits to one session run one after another; a failed edit never blocks the next.
  mutate(agent, raw, signal, principal) {
    const request = requestOf(raw)
    const key = agent.session.id
    const previous = this.tails.get(key) ?? Promise.resolve()
    const result = previous.catch(() => {}).then(() => this.run(agent, request, signal, principal))
    const tail = result.then(() => {}, () => {})
    this.tails.set(key, tail)
    void tail.then(() => { if (this.tails.get(key) === tail) this.tails.delete(key) })
    return result
  }

  async run(agent, request, signal, principal) {
    checkAbort(signal)
    const {session} = agent
    const compatible = REQUIRED_AGENT_METHODS.every(name => typeof agent[name] === 'function')
      && typeof agent.inbox?.clear === 'function' && typeof session?.snapshotEvents === 'function'
    if (!compatible) refuse('当前 DSH 的消息接口不兼容，历史没有被修改。')
    if (session.header.origin === 'subagent') refuse('请在主会话里编辑消息。')

    const fingerprint = createHash('sha256').update(JSON.stringify(request)).digest('hex')
    let checkpoint = findCheckpoint(session, request.requestId)
    if (checkpoint && checkpoint.data.source.fingerprint !== fingerprint) refuse('请求标识重复，请重新打开编辑。')
    if (!checkpoint) findTarget(session, request)
    const pending = checkpoint?.data.source.replacement
    if (pending && wasSent(agent, pending.id)) return {ok: true, alreadyAccepted: true, ...stateOf(agent)}

    if (!await this.flush(session)) refuse('当前会话无法保存，历史没有被修改。')
    checkAbort(signal)
    agent.cancel({kind: 'user'})
    await this.waitUntilIdle(agent)
    checkAbort(signal)

    return agent.runMaintenance(async maintenanceSignal => {
      checkAbort(signal)
      checkAbort(maintenanceSignal)
      checkpoint ??= this.cut(agent, request, fingerprint, principal)
      try {
        if (!await this.flush(session)) throw new Error('会话保存服务不可用。')
        checkAbort(signal)
        checkAbort(maintenanceSignal)
        const replacement = checkpoint.data.source.replacement
        if (replacement && !wasSent(agent, replacement.id)) agent.followup(clone(replacement))
        if (!await this.flush(session)) throw new Error('会话保存服务不可用。')
        return stateOf(agent)
      } catch (error) {
        // The checkpoint is already in the log. Keep the request so the same retry can finish it.
        agent.cancel({kind: 'user'})
        return {...stateOf(agent), ok: false, historyChanged: true, error: `历史已更新，但操作没有完成：${error.message} 请重试。`}
      }
    })
  }

  async waitUntilIdle(agent) {
    let timer
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('回复还没有停下来，历史没有被修改，请稍后重试。')), IDLE_WAIT_MS)
    })
    try { await Promise.race([agent.whenIdle(), timeout]) } finally { clearTimeout(timer) }
  }

  // Replace the target message and everything after it with one empty checkpoint that
  // carries the new message, then drop anything still queued for the old context.
  cut(agent, request, fingerprint, principal) {
    const {session} = agent
    const target = findTarget(session, request)
    const nodes = [...session.surface.nodes]
    const removed = nodes.slice(nodes.indexOf(target.seq))
    const fromTurn = turnIndex(session.snapshotEvents()).get(target.seq)
    const origin = target.data.source
    const replacement = {
      id: randomUUID(),
      role: 'user',
      content: withText(target.data.content, request.text),
      source: {
        kind: 'user',
        rpcId: request.requestId,
        ...(origin.clientTimeZone ? {clientTimeZone: origin.clientTimeZone} : {}),
        ...(principal && principal.kind !== 'owner' ? {principal: clone(principal)} : {}),
      },
    }
    const checkpoint = session.append('user/message', {
      id: randomUUID(), role: 'user', content: [],
      source: {kind: SOURCE, requestId: request.requestId, fingerprint, targetSeq: target.seq, targetId: target.data.id, fromTurn, replacement},
    }, {
      surfaceOp: {op: 'replace', startSeq: removed[0], endSeq: removed.at(-1)},
      sourceEventSeqs: removed,
    })
    agent.inbox.clear()
    return checkpoint
  }
}
