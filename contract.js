// Wire contract shared by the host (index.js) and the browser module (client-source.jsx).
export const PACKAGE = 'dsh-editline'
export const NAMESPACE = 'editline'
export const SOURCE = `plugin:${PACKAGE}`
// Checkpoints written by earlier private builds are still understood.
export const LEGACY_SOURCES = ['plugin:dsh-message-actions']

const MAX_TEXT = 200_000
const REQUEST_ID = /^[\w-]{12,100}$/
const isText = (value, max) => typeof value === 'string' && value.length <= max

// One entry per accepted field; a check returns true or the message shown to the user.
const CHECKS = {
  requestId: v => REQUEST_ID.test(typeof v === 'string' ? v : '') || '请求标识不合法，需要 12 到 100 位字母、数字、下划线或连字符。',
  seq: v => (Number.isSafeInteger(v) && v >= 0) || '消息序号不合法。',
  messageId: v => (isText(v, 200) && v !== '') || '无法定位原消息，请刷新页面后重试。',
  originalText: v => isText(v, MAX_TEXT) || '缺少原消息文本，请刷新页面后重试。',
  text: v => (isText(v, MAX_TEXT) && v.trim() !== '') || `新消息不能为空，且不超过 ${MAX_TEXT} 个字符。`,
}

export function requestOf(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('编辑请求的格式不正确。')
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(CHECKS, key)) throw new Error(`请求带有不支持的字段：${key}`)
  }
  const request = {}
  for (const [key, check] of Object.entries(CHECKS)) {
    const verdict = check(value[key])
    if (verdict !== true) throw new Error(verdict)
    request[key] = value[key]
  }
  return request
}

const strict = (name, parse = value => value) => ({
  mode: 'strict',
  typeSymbol: `${PACKAGE}#${name}`,
  create: () => ({parse}),
})

// The session lookup must carry the host's own SessionId type symbol.
const sessionCodec = {
  ...strict('SessionId', id => {
    if (typeof id !== 'string' || id === '' || id.length > 200) throw new Error('会话标识不合法。')
    return id
  }),
  typeSymbol: '@deepseek-ai/dsh-session/types#SessionId',
}

const EXTRA_PARAMETERS = {
  state: [],
  mutate: [{name: 'request', wire: 'request', source: 'json', codec: strict('EditRequest', requestOf)}],
}

export const REMOTE = {
  package: PACKAGE,
  face: 'host',
  schemas: [],
  model: {services: [], events: [], objects: []},
  invocations: Object.entries(EXTRA_PARAMETERS).map(([method, extra]) => ({
    id: `${NAMESPACE}/${method}`,
    service: NAMESPACE,
    namespace: NAMESPACE,
    method,
    invocation: {kind: 'direct'},
    parameters: [{name: 'agent', wire: 'agentId', source: 'lookup', lookup: 'agent', codec: sessionCodec}, ...extra],
    cancellation: {parameter: 'signal'},
    result: strict('ActionResult'),
  })),
}
