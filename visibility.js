export const seqHidden = (seq,state) => state.cuts?.some(cut => seq >= cut.fromSeq && seq < cut.untilSeq) ?? false
export const turnHidden = (turn,state) => Number.isFinite(turn) && (state.cuts || []).some(cut => turn >= cut.fromTurn && turn <= cut.toTurn)
export function hideNode({key,turn},state) {
  if (!key && !Number.isFinite(turn)) return false
  if (key && [...(state.hiddenIds || []),...(state.hiddenCommandIds || [])].some(id => key.endsWith(id))) return true
  return turnHidden(turn,state)
}
