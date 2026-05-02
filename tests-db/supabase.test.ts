import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = requiredEnv('SUPABASE_TEST_URL')
const anonKey = requiredEnv('SUPABASE_TEST_ANON_KEY')
const serviceRoleKey = requiredEnv('SUPABASE_TEST_SERVICE_ROLE_KEY')
const password = 'CorrectHorseBatteryStaple42!'

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

interface TestUser {
  id: string
  client: SupabaseClient
}

function requiredEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is required`)
  return value
}

function assertNoError(error: { message?: string } | null, label: string) {
  assert.equal(error, null, `${label}: ${error?.message ?? 'unknown error'}`)
}

async function createSignedInUser(label: string): Promise<TestUser> {
  const email = `${label}-${randomUUID()}@ebi.ac.uk`
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  assertNoError(created.error, `create ${label}`)
  assert.ok(created.data.user?.id)

  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const signedIn = await client.auth.signInWithPassword({ email, password })
  assertNoError(signedIn.error, `sign in ${label}`)

  return { id: created.data.user.id, client }
}

async function createGroup(owner: TestUser, name: string) {
  const result = await owner.client.rpc('create_group', { p_name: name })
  assertNoError(result.error, `create group ${name}`)
  const row = Array.isArray(result.data) ? result.data[0] : result.data
  assert.ok(row?.id)
  assert.ok(row?.invite_token)
  return row as { id: string; name: string; invite_token: string }
}

async function joinGroup(user: TestUser, inviteToken: string) {
  const result = await user.client.rpc('join_group_by_invite', { p_invite_token: inviteToken })
  assertNoError(result.error, 'join group by invite')
}

test('local Supabase enforces invite join, one-group membership, and group visibility', { timeout: 120_000 }, async () => {
  const owner = await createSignedInUser('owner')
  const member = await createSignedInUser('member')
  const outsider = await createSignedInUser('outsider')
  const otherOwner = await createSignedInUser('other-owner')

  const group = await createGroup(owner, 'Integration Lab A')
  await joinGroup(member, group.invite_token)

  const otherGroup = await createGroup(otherOwner, 'Integration Lab B')
  const secondJoin = await member.client.rpc('join_group_by_invite', { p_invite_token: otherGroup.invite_token })
  assert.ok(secondJoin.error)
  assert.match(secondJoin.error.message, /already in a group/i)

  const directInsert = await outsider.client.from('group_members').insert({
    group_id: group.id,
    user_id: outsider.id,
    role: 'owner',
  })
  assert.ok(directInsert.error)

  const visibleGroups = await otherOwner.client.from('groups').select('id, invite_token')
  assertNoError(visibleGroups.error, 'select visible groups')
  assert.deepEqual(visibleGroups.data?.map(row => row.id), [otherGroup.id])
})

test('local Supabase supports owner transfer, kick, and final-member group deletion', { timeout: 120_000 }, async () => {
  const owner = await createSignedInUser('transfer-owner')
  const member = await createSignedInUser('transfer-member')
  const target = await createSignedInUser('kick-target')

  const group = await createGroup(owner, 'Transfer Lab')
  await joinGroup(member, group.invite_token)

  const leave = await owner.client.rpc('leave_group', { p_new_owner_id: member.id })
  assertNoError(leave.error, 'owner transfer and leave')

  const memberRole = await admin
    .from('group_members')
    .select('role')
    .eq('group_id', group.id)
    .eq('user_id', member.id)
    .single()
  assertNoError(memberRole.error, 'read transferred owner')
  assert.ok(memberRole.data)
  assert.equal(memberRole.data.role, 'owner')

  const oldOwnerMembership = await admin
    .from('group_members')
    .select('user_id')
    .eq('group_id', group.id)
    .eq('user_id', owner.id)
    .maybeSingle()
  assertNoError(oldOwnerMembership.error, 'read old owner membership')
  assert.equal(oldOwnerMembership.data, null)

  await joinGroup(target, group.invite_token)

  const nonOwnerKick = await target.client.rpc('remove_group_member', { p_user_id: member.id })
  assert.ok(nonOwnerKick.error)
  assert.match(nonOwnerKick.error.message, /only the group owner/i)

  const kick = await member.client.rpc('remove_group_member', { p_user_id: target.id })
  assertNoError(kick.error, 'owner removes debt-free member')

  const removedMembership = await admin
    .from('group_members')
    .select('user_id')
    .eq('group_id', group.id)
    .eq('user_id', target.id)
    .maybeSingle()
  assertNoError(removedMembership.error, 'read removed membership')
  assert.equal(removedMembership.data, null)

  const finalLeave = await member.client.rpc('leave_group', { p_new_owner_id: null })
  assertNoError(finalLeave.error, 'final member leaves')

  const deletedGroup = await admin.from('groups').select('id').eq('id', group.id).maybeSingle()
  assertNoError(deletedGroup.error, 'read deleted group')
  assert.equal(deletedGroup.data, null)
})

test('local Supabase supports profile display names, group rename, and standalone ownership transfer', { timeout: 120_000 }, async () => {
  const owner = await createSignedInUser('settings-owner')
  const member = await createSignedInUser('settings-member')

  const group = await createGroup(owner, 'Settings Lab')
  await joinGroup(member, group.invite_token)

  const profileUpdate = await owner.client.rpc('update_profile_display_name', { p_full_name: 'Dr Settings Owner' })
  assertNoError(profileUpdate.error, 'update display name')

  const renamed = await owner.client.rpc('rename_group', { p_name: 'Renamed Settings Lab' })
  assertNoError(renamed.error, 'owner renames group')

  const nonOwnerRename = await member.client.rpc('rename_group', { p_name: 'Member Rename Attempt' })
  assert.ok(nonOwnerRename.error)
  assert.match(nonOwnerRename.error.message, /only the group owner/i)

  const transfer = await owner.client.rpc('transfer_group_ownership', { p_new_owner_id: member.id })
  assertNoError(transfer.error, 'standalone owner transfer')

  const roles = await admin
    .from('group_members')
    .select('user_id, role')
    .eq('group_id', group.id)
  assertNoError(roles.error, 'read transferred roles')
  assert.equal(roles.data?.find(row => row.user_id === owner.id)?.role, 'member')
  assert.equal(roles.data?.find(row => row.user_id === member.id)?.role, 'owner')

  const oldOwnerRename = await owner.client.rpc('rename_group', { p_name: 'Old Owner Rename Attempt' })
  assert.ok(oldOwnerRename.error)
  assert.match(oldOwnerRename.error.message, /only the group owner/i)

  const newOwnerRename = await member.client.rpc('rename_group', { p_name: 'New Owner Rename' })
  assertNoError(newOwnerRename.error, 'new owner renames group')
})

test('local Supabase only undoes the current user latest coffee from today', { timeout: 120_000 }, async () => {
  const owner = await createSignedInUser('undo-owner')
  const member = await createSignedInUser('undo-member')

  const group = await createGroup(owner, 'Undo Lab')
  await joinGroup(member, group.invite_token)

  const oldLog = await owner.client.from('coffee_logs').insert({
    group_id: group.id,
    user_id: owner.id,
    logged_at: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
  })
  assertNoError(oldLog.error, 'insert old coffee log')

  const oldUndo = await owner.client.rpc('undo_last_coffee_log')
  assert.ok(oldUndo.error)
  assert.match(oldUndo.error.message, /today/i)

  const memberLog = await member.client.from('coffee_logs').insert({
    group_id: group.id,
    user_id: member.id,
  })
  assertNoError(memberLog.error, 'insert member coffee log')

  const ownerLog = await owner.client
    .from('coffee_logs')
    .insert({
      group_id: group.id,
      user_id: owner.id,
    })
    .select('id')
    .single()
  assertNoError(ownerLog.error, 'insert owner coffee log')
  assert.ok(ownerLog.data)

  const undone = await owner.client.rpc('undo_last_coffee_log')
  assertNoError(undone.error, 'undo owner latest coffee')
  const undoneRow = Array.isArray(undone.data) ? undone.data[0] : null
  assert.equal(undoneRow?.id, ownerLog.data.id)

  const memberStillExists = await admin
    .from('coffee_logs')
    .select('id')
    .eq('group_id', group.id)
    .eq('user_id', member.id)
    .maybeSingle()
  assertNoError(memberStillExists.error, 'read member log')
  assert.ok(memberStillExists.data)

  const undoAudit = await admin
    .from('audit_events')
    .select('action, target_id, actor_id')
    .eq('group_id', group.id)
    .eq('action', 'coffee.undo')
    .single()
  assertNoError(undoAudit.error, 'read undo audit event')
  assert.equal(undoAudit.data?.target_id, ownerLog.data.id)
  assert.equal(undoAudit.data?.actor_id, owner.id)
})

test('local Supabase rejects non-member settlements and invalid coffee bean logs', { timeout: 120_000 }, async () => {
  const owner = await createSignedInUser('money-owner')
  const member = await createSignedInUser('money-member')
  const outsider = await createSignedInUser('money-outsider')
  const otherOwner = await createSignedInUser('other-money-owner')

  const group = await createGroup(owner, 'Money Lab')
  await joinGroup(member, group.invite_token)

  const otherGroup = await createGroup(otherOwner, 'Other Money Lab')

  const bean = await owner.client
    .from('bean_bags')
    .insert({
      group_id: group.id,
      name: 'Integration Beans',
      weight_grams: 250,
      price_cents: 1200,
      registered_by: owner.id,
    })
    .select('id')
    .single()
  assertNoError(bean.error, 'create active bean')
  assert.ok(bean.data)
  const beanId = bean.data.id

  const activeLog = await member.client.from('coffee_logs').insert({
    group_id: group.id,
    user_id: member.id,
    bean_bag_id: beanId,
  })
  assertNoError(activeLog.error, 'log active bean')

  const finish = await owner.client.rpc('finish_bean_bag', { p_bean_bag_id: beanId })
  assertNoError(finish.error, 'finish bean')

  const finishedLog = await member.client.from('coffee_logs').insert({
    group_id: group.id,
    user_id: member.id,
    bean_bag_id: beanId,
  })
  assert.ok(finishedLog.error)
  assert.match(finishedLog.error.message, /bean bag is not active/i)

  const reopen = await member.client.rpc('reopen_bean_bag', { p_bean_bag_id: beanId })
  assertNoError(reopen.error, 'reopen bean')

  const reopenedLog = await member.client.from('coffee_logs').insert({
    group_id: group.id,
    user_id: member.id,
    bean_bag_id: beanId,
  })
  assertNoError(reopenedLog.error, 'log reopened bean')

  const otherBean = await otherOwner.client
    .from('bean_bags')
    .insert({
      group_id: otherGroup.id,
      name: 'Other Integration Beans',
      weight_grams: 250,
      price_cents: 1200,
      registered_by: otherOwner.id,
    })
    .select('id')
    .single()
  assertNoError(otherBean.error, 'create other bean')
  assert.ok(otherBean.data)
  const otherBeanId = otherBean.data.id

  const crossGroupLog = await member.client.from('coffee_logs').insert({
    group_id: group.id,
    user_id: member.id,
    bean_bag_id: otherBeanId,
  })
  assert.ok(crossGroupLog.error)
  assert.match(crossGroupLog.error.message, /bean bag is not active/i)

  const validSettlement = await member.client.from('settlements').insert({
    group_id: group.id,
    payer_id: member.id,
    receiver_id: owner.id,
    amount_cents: 1,
  }).select('id').single()
  assertNoError(validSettlement.error, 'valid settlement')
  assert.ok(validSettlement.data)

  const reverse = await member.client.rpc('reverse_settlement', {
    p_settlement_id: validSettlement.data.id,
    p_note: null,
  })
  assertNoError(reverse.error, 'reverse valid settlement')

  const invalidSettlement = await member.client.from('settlements').insert({
    group_id: group.id,
    payer_id: member.id,
    receiver_id: outsider.id,
    amount_cents: 1,
  })
  assert.ok(invalidSettlement.error)
  assert.match(invalidSettlement.error.message, /receiver is not in the group/i)

  const audit = await admin
    .from('audit_events')
    .select('action, target_id, actor_id')
    .eq('group_id', group.id)
  assertNoError(audit.error, 'read financial audit events')
  const auditActions = new Set(audit.data?.map(row => row.action))
  assert.ok(auditActions.has('bean.finish'))
  assert.ok(auditActions.has('bean.reopen'))
  assert.ok(auditActions.has('settlement.create'))
  assert.ok(auditActions.has('settlement.reverse'))
})
