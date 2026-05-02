import type { APIRoute } from 'astro'
import { LIMITS, cleanOptionalString, json, jsonPublicError, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const settlementId = requireUuid(body.settlement_id, 'settlement_id')
  if (settlementId instanceof Response) return settlementId

  const note = cleanOptionalString(body.note, LIMITS.settlementNote, 'note')
  if (note instanceof Response) return note

  const { error } = await supabase.rpc('reverse_settlement', {
    p_settlement_id: settlementId,
    p_note: note,
  })

  if (error) return jsonPublicError(400, error, 'Could not reverse settlement')
  return json(200, { ok: true })
}
