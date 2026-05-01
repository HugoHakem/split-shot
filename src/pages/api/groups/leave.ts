import type { APIRoute } from 'astro'
import type { SupabaseClient } from '@supabase/supabase-js'

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function getUserNetCents(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
): Promise<number> {
  const [bagsRes, logsRes, settRes] = await Promise.all([
    supabase
      .from('bean_bags')
      .select('id, price_cents, registered_by')
      .eq('is_active', false)
      .eq('group_id', groupId),
    supabase
      .from('coffee_logs')
      .select('user_id, bean_bag_id')
      .not('bean_bag_id', 'is', null)
      .eq('group_id', groupId),
    supabase
      .from('settlements')
      .select('payer_id, receiver_id, amount_cents')
      .eq('group_id', groupId),
  ])

  const bags        = bagsRes.data ?? []
  const logs        = logsRes.data ?? []
  const settlements = settRes.data ?? []

  const bagUserCups = new Map<string, Map<string, number>>()
  for (const log of logs) {
    if (!log.bean_bag_id) continue
    if (!bagUserCups.has(log.bean_bag_id)) bagUserCups.set(log.bean_bag_id, new Map())
    const m = bagUserCups.get(log.bean_bag_id)!
    m.set(log.user_id, (m.get(log.user_id) ?? 0) + 1)
  }

  const net = new Map<string, number>()
  for (const bag of bags) {
    if (!bag.registered_by) continue
    const userMap = bagUserCups.get(bag.id)
    if (!userMap) continue
    const totalCups = [...userMap.values()].reduce((a, b) => a + b, 0)
    if (totalCups === 0) continue
    const costPerCup = bag.price_cents / totalCups
    net.set(bag.registered_by, (net.get(bag.registered_by) ?? 0) + bag.price_cents)
    for (const [uid, cups] of userMap) {
      net.set(uid, (net.get(uid) ?? 0) - Math.round(cups * costPerCup))
    }
  }

  for (const s of settlements) {
    net.set(s.payer_id,    (net.get(s.payer_id)    ?? 0) + s.amount_cents)
    net.set(s.receiver_id, (net.get(s.receiver_id) ?? 0) - s.amount_cents)
  }

  return net.get(userId) ?? 0
}

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group)   return json(400, { error: 'Not in a group' })

  const netCents = await getUserNetCents(supabase, session.user.id, group.id)
  if (Math.abs(netCents) >= 1) {
    return json(400, {
      error: netCents < 0
        ? 'Settle your outstanding debts before leaving.'
        : 'You are still owed money — settle up before leaving.',
    })
  }

  const { count } = await supabase
    .from('group_members')
    .select('*', { count: 'exact', head: true })
    .eq('group_id', group.id)

  if ((count ?? 0) === 1) {
    // Last member — delete the group entirely
    await supabase.from('groups').delete().eq('id', group.id)
    return json(200, { ok: true })
  }

  if (group.role === 'owner') {
    let new_owner_id: string | undefined
    try { new_owner_id = (await request.json())?.new_owner_id } catch {}

    if (!new_owner_id) {
      return json(400, { error: 'Choose a new owner before leaving.' })
    }
    if (new_owner_id === session.user.id) {
      return json(400, { error: 'You cannot transfer ownership to yourself.' })
    }

    const { data: candidate } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', group.id)
      .eq('user_id', new_owner_id)
      .maybeSingle()

    if (!candidate) return json(400, { error: 'Selected user is not in the group.' })

    await supabase
      .from('group_members')
      .update({ role: 'owner' })
      .eq('group_id', group.id)
      .eq('user_id', new_owner_id)
  }

  await supabase
    .from('group_members')
    .delete()
    .eq('group_id', group.id)
    .eq('user_id', session.user.id)

  return json(200, { ok: true })
}
