import type { SupabaseClient, User } from '@supabase/supabase-js'

type DevGroup = {
  id: string
  name: string
  invite_token?: string
  created_by?: string
  created_at?: string
}

function assertDevBypassEnabled() {
  if (!import.meta.env.DEV || import.meta.env.DEV_BYPASS_AUTH !== 'true') {
    throw new Error('Dev group bypass is only available during local dev bypass auth.')
  }
}

type DevUser = Pick<User, 'id' | 'email'>

function displayNameFor(user: DevUser) {
  return user.email?.split('@')[0] ?? user.id.slice(0, 8)
}

function devUsernameFor(user: DevUser) {
  return `dev-${user.id}`
}

function legacyDevUsernameFor(user: DevUser) {
  return `dev-${user.id.replaceAll('-', '').slice(0, 12)}`
}

function createDevMockPassword() {
  return `CoffeeCounterDev-${crypto.randomUUID()}-${crypto.randomUUID()}!`
}

async function findAuthUserByEmail(supabase: SupabaseClient, email: string | undefined) {
  if (!email) return null

  const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (error) throw error

  return data.users.find(authUser => authUser.email?.toLowerCase() === email.toLowerCase()) ?? null
}

async function findDevProfile(supabase: SupabaseClient, user: DevUser): Promise<DevUser | null> {
  const username = displayNameFor(user)
  const devUsername = devUsernameFor(user)
  const legacyDevUsername = legacyDevUsernameFor(user)

  const byId = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle()
  if (byId.error) throw byId.error
  if (byId.data) return { id: byId.data.id, email: user.email }

  const byUsername = await supabase
    .from('profiles')
    .select('id')
    .in('username', [username, devUsername, legacyDevUsername])
    .limit(1)
    .maybeSingle()
  if (byUsername.error) throw byUsername.error
  if (byUsername.data) return { id: byUsername.data.id, email: user.email }

  const byFullName = await supabase
    .from('profiles')
    .select('id')
    .eq('full_name', username)
    .limit(1)
    .maybeSingle()
  if (byFullName.error) throw byFullName.error
  if (byFullName.data) return { id: byFullName.data.id, email: user.email }

  return null
}

async function ensureDevUserProfile(supabase: SupabaseClient, user: User): Promise<DevUser> {
  assertDevBypassEnabled()

  const authUser = await supabase.auth.admin.getUserById(user.id)
  let effectiveUser = authUser.data.user ?? await findAuthUserByEmail(supabase, user.email)
  let devUser = effectiveUser
    ? { id: effectiveUser.id, email: effectiveUser.email ?? user.email }
    : await findDevProfile(supabase, user)

  if (!devUser) {
    const created = await supabase.auth.admin.createUser({
      id: user.id,
      email: user.email,
      password: createDevMockPassword(),
      email_confirm: true,
      user_metadata: {
        user_name: devUsernameFor(user),
        full_name: displayNameFor(user),
      },
    })
    if (created.error || !created.data.user) throw created.error ?? new Error('Could not create dev mock user.')
    effectiveUser = created.data.user
    devUser = { id: effectiveUser.id, email: effectiveUser.email ?? user.email }
  }

  const fullName = displayNameFor(devUser)
  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: devUser.id,
      username: devUsernameFor(devUser),
      full_name: fullName,
    }, { onConflict: 'id' })
  if (error) throw error

  return devUser
}

async function assertNotInGroup(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from('group_members')
    .select('group_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  if (data) throw new Error('You are already in a group.')
}

export function canUseDevGroupBypass() {
  return import.meta.env.DEV && import.meta.env.DEV_BYPASS_AUTH === 'true'
}

export async function devGetGroupForInvite(
  supabase: SupabaseClient,
  inviteToken: string,
): Promise<Pick<DevGroup, 'id' | 'name'> | null> {
  assertDevBypassEnabled()

  const { data, error } = await supabase
    .from('groups')
    .select('id, name')
    .eq('invite_token', inviteToken)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function devJoinGroupByInvite(
  supabase: SupabaseClient,
  user: User,
  inviteToken: string,
): Promise<Pick<DevGroup, 'id' | 'name'>> {
  assertDevBypassEnabled()
  const devUser = await ensureDevUserProfile(supabase, user)
  await assertNotInGroup(supabase, devUser.id)

  const targetGroup = await devGetGroupForInvite(supabase, inviteToken)
  if (!targetGroup) throw new Error('Invalid invite link.')

  const { error } = await supabase
    .from('group_members')
    .insert({ group_id: targetGroup.id, user_id: devUser.id, role: 'member' })
  if (error) throw error

  return targetGroup
}

export async function devCreateGroup(
  supabase: SupabaseClient,
  user: User,
  name: string,
): Promise<DevGroup> {
  assertDevBypassEnabled()
  const cleanName = name.trim()
  if (!cleanName || cleanName.length > 80) throw new Error('Group name must be 1-80 characters.')

  const devUser = await ensureDevUserProfile(supabase, user)
  await assertNotInGroup(supabase, devUser.id)

  const { data: group, error: groupError } = await supabase
    .from('groups')
    .insert({ name: cleanName, created_by: devUser.id })
    .select('id, name, invite_token, created_by, created_at')
    .single()
  if (groupError) throw groupError

  const { error: memberError } = await supabase
    .from('group_members')
    .insert({ group_id: group.id, user_id: devUser.id, role: 'owner' })
  if (memberError) {
    await supabase.from('groups').delete().eq('id', group.id)
    throw memberError
  }

  return group
}
