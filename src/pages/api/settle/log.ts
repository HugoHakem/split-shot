import type { APIRoute } from 'astro'
import { LIMITS, cleanOptionalString, json, jsonPublicError, readJsonObject, requirePositiveInteger, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) return json(401, { error: 'Unauthorized' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const { receiver_id, amount_cents, note } = body

  const receiverId = requireUuid(receiver_id, 'receiver_id')
  if (receiverId instanceof Response) return receiverId

  const amountCents = requirePositiveInteger(amount_cents, LIMITS.settlementCents, 'amount_cents')
  if (amountCents instanceof Response) return amountCents

  const cleanNote = cleanOptionalString(note, LIMITS.settlementNote, 'note')
  if (cleanNote instanceof Response) return cleanNote

  if (receiverId === session.user.id) return json(400, { error: 'Cannot settle with yourself' })

  const group = locals.group
  if (!group) return json(400, { error: 'Not in a group' })

  const { data: receiverMember, error: memberError } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', group.id)
    .eq('user_id', receiverId)
    .maybeSingle()

  if (memberError) return jsonPublicError(500, memberError, 'Could not verify settlement receiver')
  if (!receiverMember) return json(403, { error: 'Settlement receiver is not in your group' })

  const { data, error } = await supabase
    .from('settlements')
    .insert({
      payer_id: session.user.id,
      receiver_id: receiverId,
      amount_cents: amountCents,
      note: cleanNote,
      group_id: group.id,
    })
    .select()
    .single()

  if (error) return jsonPublicError(500, error, 'Could not record settlement')

  return json(201, { settlement: data })
}
