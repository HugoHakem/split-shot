import type { APIRoute } from 'astro'
import { getUserNetCents } from './leave'

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session)               return json(401, { error: 'Unauthorized' })
  if (!group)                 return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can remove members' })

  let user_id: string | undefined
  try { user_id = (await request.json())?.user_id } catch {}

  if (!user_id)                    return json(400, { error: 'user_id required' })
  if (user_id === session.user.id) return json(400, { error: 'Cannot remove yourself — use Leave group instead' })

  const { data: member } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', group.id)
    .eq('user_id', user_id)
    .maybeSingle()

  if (!member) return json(404, { error: 'Member not found in this group' })

  const netCents = await getUserNetCents(supabase, user_id, group.id)
  if (Math.abs(netCents) >= 1) {
    return json(400, {
      error: netCents < 0
        ? 'This member has unsettled debts and cannot be removed yet.'
        : 'This member is still owed money — settle their balance first.',
    })
  }

  await supabase
    .from('group_members')
    .delete()
    .eq('group_id', group.id)
    .eq('user_id', user_id)

  return json(200, { ok: true })
}
