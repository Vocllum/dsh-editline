import {EditLine, stateOf, cleanCheckpoints} from './history.js'
import {NAMESPACE, REMOTE} from './contract.js'

export const inject = ['typert', 'sessions', 'agents', 'loader']

export async function apply(ctx) {
  const {TypertRemoteService} = await ctx.loader.import('@deepseek-ai/dsh-typert-protocol')
  const editor = new EditLine({flush: session => ctx.sessions.flush(session)})

  class EditLineService extends TypertRemoteService {
    constructor(context) { super(context, NAMESPACE) }

    state(agent, signal) {
      signal?.throwIfAborted()
      return stateOf(agent)
    }

    async mutate(agent, request, signal) {
      try { return await editor.mutate(agent, request, signal, this.ctx.invocation?.peer.principal) }
      catch (error) { return {ok: false, error: error.message} }
    }
  }

  new EditLineService(ctx)
  ctx.typert.register(REMOTE)
  ctx.on('agent/request', (payload, next) => {
    cleanCheckpoints(payload)
    return next()
  })
  ctx.effect(() => async () => { await Promise.all(editor.tails.values()) }, 'editline: finish pending edits')
}
