import { defineMiddleware } from 'astro:middleware'
import { createSupabaseServerClient, createSupabaseAdminClient } from './lib/supabase'
import type { User, Session } from '@supabase/supabase-js'
import type { UserGroup } from './types'

const DEV_MOCK_USERS = [
  { id: 'de22d43d-ef42-4233-8f73-0c8ab748684e', email: 'hakem@ebi.ac.uk' },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', email: 'testuser2@ebi.ac.uk' },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', email: 'testuser3@ebi.ac.uk' },
]

type DevMockUser = { id: string; email: string }

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

function isSameOriginRequest(request: Request): boolean {
  const url = new URL(request.url)
  const origin = request.headers.get('Origin')
  if (origin) return origin === url.origin

  const referer = request.headers.get('Referer')
  if (!referer) return false

  try {
    return new URL(referer).origin === url.origin
  } catch {
    return false
  }
}

function assertDevBypassIsLocal(request: Request) {
  if (import.meta.env.DEV_BYPASS_AUTH !== 'true') return

  const hostname = new URL(request.url).hostname
  if (!import.meta.env.DEV || !LOCAL_HOSTS.has(hostname)) {
    throw new Error('DEV_BYPASS_AUTH=true is only allowed during local Astro development on localhost.')
  }
}

async function fetchGroup(supabase: ReturnType<typeof createSupabaseAdminClient>, userId: string): Promise<UserGroup | null> {
  const { data } = await supabase
    .from('group_members')
    .select('role, groups(id, name, invite_token, created_by, created_at)')
    .eq('user_id', userId)
    .maybeSingle()
  if (!data?.groups) return null
  const g = (Array.isArray(data.groups) ? data.groups[0] : data.groups) as unknown as Omit<UserGroup, 'role'>
  return {
    id: g.id,
    name: g.name,
    invite_token: g.invite_token,
    created_by: g.created_by,
    created_at: g.created_at,
    role: data.role as 'owner' | 'member',
  }
}

async function resolveDevMockUser(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  mock: DevMockUser,
): Promise<DevMockUser> {
  const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (!error) {
    const authUser = data.users.find(user => user.email?.toLowerCase() === mock.email)
    if (authUser) {
      return {
        id: authUser.id,
        email: authUser.email ?? mock.email,
      }
    }
  }

  const username = mock.email.split('@')[0]
  const { data: profileByUsername } = await supabase
    .from('profiles')
    .select('id')
    .in('username', [username, `dev-${mock.id}`, `dev-${mock.id.replaceAll('-', '').slice(0, 12)}`])
    .limit(1)
    .maybeSingle()
  if (profileByUsername) return { id: profileByUsername.id, email: mock.email }

  const { data: profileByFullName } = await supabase
    .from('profiles')
    .select('id')
    .eq('full_name', username)
    .limit(1)
    .maybeSingle()
  if (profileByFullName) return { id: profileByFullName.id, email: mock.email }

  return mock
}

export const onRequest = defineMiddleware(async (context, next) => {
  assertDevBypassIsLocal(context.request)

  if (MUTATING_METHODS.has(context.request.method) && !isSameOriginRequest(context.request)) {
    return new Response('Forbidden', { status: 403 })
  }

  if (import.meta.env.DEV_BYPASS_AUTH === 'true') {
    const url = new URL(context.request.url)
    const devUserParam = url.searchParams.get('dev_user')
    if (devUserParam !== null) {
      context.cookies.set('dev_mock_user', devUserParam, { path: '/', maxAge: 60 * 60 * 24 })
      url.searchParams.delete('dev_user')
      return context.redirect(url.toString())
    }
    const idx     = Math.min(parseInt(context.cookies.get('dev_mock_user')?.value ?? '0', 10), DEV_MOCK_USERS.length - 1)
    const supabase    = createSupabaseAdminClient()
    const mock    = await resolveDevMockUser(supabase, DEV_MOCK_USERS[isNaN(idx) ? 0 : idx])
    const mockUser    = { id: mock.id, email: mock.email } as unknown as User
    const mockSession = { user: mockUser } as unknown as Session
    context.locals.supabase = supabase
    context.locals.session  = mockSession
    context.locals.user     = mockUser
    context.locals.group    = await fetchGroup(supabase, mock.id)
    return next()
  }

  const supabase = createSupabaseServerClient(context.request, context.cookies)
  const { data: { session } } = await supabase.auth.getSession()

  context.locals.supabase = supabase
  context.locals.session  = session
  context.locals.user     = session?.user ?? null
  context.locals.group    = null

  if (session?.user) {
    context.locals.group = await fetchGroup(supabase, session.user.id)
  }

  // Redirect authenticated users without a group to onboarding
  const path = new URL(context.request.url).pathname
  const needsOnboarding =
    session?.user &&
    !context.locals.group &&
    !path.startsWith('/auth/') &&
    !path.startsWith('/join/') &&
    path !== '/groups/new' &&
    path !== '/profile' &&
    !path.startsWith('/api/')

  if (needsOnboarding) return context.redirect('/profile')

  return next()
})
