import type { SupabaseClient } from '@supabase/supabase-js'
import type { BagBalanceBreakdown, Profile, SettlementTx } from '../types'

export const MIN_SETTLEMENT_CENTS = 1

export interface BalanceBean {
  id: string
  name?: string
  price_cents: number
  registered_by: string | null
}

export interface BalanceLog {
  user_id: string
  bean_bag_id: string | null
}

export interface BalanceSettlement {
  payer_id: string
  receiver_id: string
  amount_cents: number
}

export interface SettlementPlan {
  from_id: string
  to_id: string
  amount_cents: number
}

interface CupShare {
  user_id: string
  cups: number
}

export function allocateCents(priceCents: number, shares: CupShare[]): Map<string, number> {
  const totalCups = shares.reduce((sum, share) => sum + share.cups, 0)
  const allocated = new Map<string, number>()
  if (!Number.isInteger(priceCents) || priceCents <= 0 || totalCups <= 0) return allocated

  const rows = shares
    .filter(share => share.cups > 0)
    .map(share => {
      const numerator = priceCents * share.cups
      const base = Math.floor(numerator / totalCups)
      return {
        user_id: share.user_id,
        base,
        remainder: numerator % totalCups,
      }
    })

  let assigned = rows.reduce((sum, row) => sum + row.base, 0)
  rows.sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder
    return a.user_id < b.user_id ? -1 : a.user_id > b.user_id ? 1 : 0
  })

  for (const row of rows) {
    const extraCent = assigned < priceCents ? 1 : 0
    allocated.set(row.user_id, row.base + extraCent)
    assigned += extraCent
  }

  return allocated
}

export function calculateNetBalances(
  finishedBags: BalanceBean[],
  logs: BalanceLog[],
  settlements: BalanceSettlement[],
): Map<string, number> {
  const bagUserCups = new Map<string, Map<string, number>>()
  for (const log of logs) {
    if (!log.bean_bag_id) continue
    if (!bagUserCups.has(log.bean_bag_id)) bagUserCups.set(log.bean_bag_id, new Map())
    const userCups = bagUserCups.get(log.bean_bag_id)!
    userCups.set(log.user_id, (userCups.get(log.user_id) ?? 0) + 1)
  }

  const net = new Map<string, number>()
  for (const bag of finishedBags) {
    if (!bag.registered_by) continue
    const userMap = bagUserCups.get(bag.id)
    if (!userMap) continue

    const allocatedShares = allocateCents(
      bag.price_cents,
      [...userMap.entries()].map(([user_id, cups]) => ({ user_id, cups })),
    )
    if (allocatedShares.size === 0) continue

    net.set(bag.registered_by, (net.get(bag.registered_by) ?? 0) + bag.price_cents)
    for (const [userId, cents] of allocatedShares) {
      net.set(userId, (net.get(userId) ?? 0) - cents)
    }
  }

  for (const settlement of settlements) {
    net.set(settlement.payer_id, (net.get(settlement.payer_id) ?? 0) + settlement.amount_cents)
    net.set(settlement.receiver_id, (net.get(settlement.receiver_id) ?? 0) - settlement.amount_cents)
  }

  return net
}

export function calculateBagBreakdowns(
  finishedBags: (BalanceBean & { name: string })[],
  logs: BalanceLog[],
  userId: string,
): BagBalanceBreakdown[] {
  const bagUserCups = new Map<string, Map<string, number>>()
  for (const log of logs) {
    if (!log.bean_bag_id) continue
    if (!bagUserCups.has(log.bean_bag_id)) bagUserCups.set(log.bean_bag_id, new Map())
    const userCups = bagUserCups.get(log.bean_bag_id)!
    userCups.set(log.user_id, (userCups.get(log.user_id) ?? 0) + 1)
  }

  return finishedBags.flatMap(bag => {
    const userMap = bagUserCups.get(bag.id)
    if (!userMap) return []

    const shares = [...userMap.entries()].map(([shareUserId, cups]) => ({ user_id: shareUserId, cups }))
    const allocatedShares = allocateCents(bag.price_cents, shares)
    if (allocatedShares.size === 0) return []

    const userShareCents = allocatedShares.get(userId) ?? 0
    const userPaidCents = bag.registered_by === userId ? bag.price_cents : 0

    return [{
      id: bag.id,
      name: bag.name,
      price_cents: bag.price_cents,
      registered_by: bag.registered_by,
      total_cups: shares.reduce((sum, share) => sum + share.cups, 0),
      user_cups: userMap.get(userId) ?? 0,
      user_share_cents: userShareCents,
      net_cents: userPaidCents - userShareCents,
    }]
  })
}

export function minimumCashFlow(netMap: Map<string, number>): SettlementPlan[] {
  const debtors = [...netMap.entries()]
    .filter(([, net]) => net <= -MIN_SETTLEMENT_CENTS)
    .map(([id, net]) => ({ id, net }))
    .sort((a, b) => a.net - b.net)

  const creditors = [...netMap.entries()]
    .filter(([, net]) => net >= MIN_SETTLEMENT_CENTS)
    .map(([id, net]) => ({ id, net }))
    .sort((a, b) => b.net - a.net)

  const plans: SettlementPlan[] = []
  let debtorIndex = 0
  let creditorIndex = 0

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]
    const creditor = creditors[creditorIndex]
    const amount = Math.min(-debtor.net, creditor.net)

    if (amount >= MIN_SETTLEMENT_CENTS) {
      plans.push({ from_id: debtor.id, to_id: creditor.id, amount_cents: amount })
    }

    debtor.net += amount
    creditor.net -= amount
    if (debtor.net > -MIN_SETTLEMENT_CENTS) debtorIndex++
    if (creditor.net < MIN_SETTLEMENT_CENTS) creditorIndex++
  }

  return plans
}

export function hydrateSettlementPlans(
  plans: SettlementPlan[],
  profileMap: Map<string, Profile>,
): SettlementTx[] {
  return plans.flatMap(plan => {
    const from = profileMap.get(plan.from_id)
    const to = profileMap.get(plan.to_id)
    if (!from || !to) return []
    return [{ from, to, amount_cents: plan.amount_cents }]
  })
}

function assertSupabaseResult<T>(
  result: { data: T | null; error: { message: string } | null },
  label: string,
): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`)
  return result.data ?? ([] as T)
}

export async function fetchGroupBalances(
  supabase: SupabaseClient,
  groupId: string,
): Promise<Map<string, number>> {
  const [bagsRes, logsRes, settlementsRes] = await Promise.all([
    supabase
      .from('bean_bags')
      .select('id, price_cents, registered_by')
      .eq('is_active', false)
      .eq('is_void', false)
      .eq('group_id', groupId),
    supabase
      .from('coffee_logs')
      .select('user_id, bean_bag_id')
      .not('bean_bag_id', 'is', null)
      .eq('group_id', groupId),
    supabase
      .from('settlements')
      .select('payer_id, receiver_id, amount_cents')
      .eq('group_id', groupId)
      .is('reversed_at', null),
  ])

  const finishedBags = assertSupabaseResult<BalanceBean[]>(bagsRes, 'Could not load bean bags')
  const logs = assertSupabaseResult<BalanceLog[]>(logsRes, 'Could not load coffee logs')
  const settlements = assertSupabaseResult<BalanceSettlement[]>(settlementsRes, 'Could not load settlements')

  return calculateNetBalances(finishedBags, logs, settlements)
}

export async function fetchUserBagBreakdowns(
  supabase: SupabaseClient,
  groupId: string,
  userId: string,
): Promise<BagBalanceBreakdown[]> {
  const [bagsRes, logsRes] = await Promise.all([
    supabase
      .from('bean_bags')
      .select('id, name, price_cents, registered_by')
      .eq('is_active', false)
      .eq('is_void', false)
      .eq('group_id', groupId)
      .order('created_at', { ascending: false }),
    supabase
      .from('coffee_logs')
      .select('user_id, bean_bag_id')
      .not('bean_bag_id', 'is', null)
      .eq('group_id', groupId),
  ])

  const finishedBags = assertSupabaseResult<(BalanceBean & { name: string })[]>(bagsRes, 'Could not load bean bags')
  const logs = assertSupabaseResult<BalanceLog[]>(logsRes, 'Could not load coffee logs')

  return calculateBagBreakdowns(finishedBags, logs, userId)
}

export async function getUserNetCents(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
): Promise<number> {
  const balances = await fetchGroupBalances(supabase, groupId)
  return balances.get(userId) ?? 0
}
