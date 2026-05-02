import type { APIRoute } from 'astro'
import { getUserNetCents, MIN_SETTLEMENT_CENTS } from '../../../lib/balances'
import { json, jsonPublicError, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group)   return json(400, { error: 'Not in a group' })

  let netCents: number
  try {
    netCents = await getUserNetCents(supabase, session.user.id, group.id)
  } catch (error) {
    return jsonPublicError(500, error, 'Could not calculate balance')
  }

  if (Math.abs(netCents) >= MIN_SETTLEMENT_CENTS) {
    return json(400, {
      error: netCents < 0
        ? 'Settle your outstanding debts before leaving.'
        : 'You are still owed money — settle up before leaving.',
    })
  }

  let newOwnerId: string | null = null
  if (group.role === 'owner') {
    try {
      const body = await request.json()
      if (body?.new_owner_id) {
        const parsed = requireUuid(body.new_owner_id, 'new_owner_id')
        if (parsed instanceof Response) return parsed
        newOwnerId = parsed
      }
    } catch {
      // The database function will only require a new owner when one is needed.
    }

    if (newOwnerId === session.user.id) {
      return json(400, { error: 'You cannot transfer ownership to yourself.' })
    }
  }

  const { error } = await supabase.rpc('leave_group', { p_new_owner_id: newOwnerId })
  if (error) return jsonPublicError(400, error, 'Could not leave group')

  return json(200, { ok: true })
}
