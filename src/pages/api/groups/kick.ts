import type { APIRoute } from 'astro'
import { getUserNetCents, MIN_SETTLEMENT_CENTS } from '../../../lib/balances'
import { json, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session)               return json(401, { error: 'Unauthorized' })
  if (!group)                 return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can remove members' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const user_id = requireUuid(body.user_id, 'user_id')
  if (user_id instanceof Response) return user_id
  if (user_id === session.user.id) return json(400, { error: 'Cannot remove yourself — use Leave group instead' })

  const { data: member, error: memberError } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', group.id)
    .eq('user_id', user_id)
    .maybeSingle()

  if (memberError) return json(500, { error: memberError.message })
  if (!member) return json(404, { error: 'Member not found in this group' })

  let netCents: number
  try {
    netCents = await getUserNetCents(supabase, user_id, group.id)
  } catch (error) {
    return json(500, { error: error instanceof Error ? error.message : 'Could not calculate balance' })
  }

  if (Math.abs(netCents) >= MIN_SETTLEMENT_CENTS) {
    return json(400, {
      error: netCents < 0
        ? 'This member has unsettled debts and cannot be removed yet.'
        : 'This member is still owed money — settle their balance first.',
    })
  }

  const { error } = await supabase.rpc('remove_group_member', { p_user_id: user_id })
  if (error) return json(400, { error: error.message })

  return json(200, { ok: true })
}
