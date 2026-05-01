import { defineMiddleware } from 'astro:middleware'
import { createSupabaseServerClient, createSupabaseAdminClient } from './lib/supabase'
import type { User, Session } from '@supabase/supabase-js'
import type { UserGroup } from './types'

const DEV_MOCK_USERS = [
  { id: 'de22d43d-ef42-4233-8f73-0c8ab748684e', email: 'hakem@ebi.ac.uk' },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', email: 'testuser2@ebi.ac.uk' },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', email: 'testuser3@ebi.ac.uk' },
]

async function fetchGroup(supabase: ReturnType<typeof createSupabaseAdminClient>, userId: string): Promise<UserGroup | null> {
  const { data } = await supabase
    .from('group_members')
    .select('role, groups(id, name, invite_token, created_by, created_at)')
    .eq('user_id', userId)
    .maybeSingle()
  if (!data?.groups) return null
  const g = data.groups as Record<string, unknown>
  return { ...(g as UserGroup), role: data.role as 'owner' | 'member' }
}

export const onRequest = defineMiddleware(async (context, next) => {
  if (import.meta.env.DEV_BYPASS_AUTH === 'true') {
    const url = new URL(context.request.url)
    const devUserParam = url.searchParams.get('dev_user')
    if (devUserParam !== null) {
      context.cookies.set('dev_mock_user', devUserParam, { path: '/', maxAge: 60 * 60 * 24 })
      url.searchParams.delete('dev_user')
      return context.redirect(url.toString())
    }
    const idx     = Math.min(parseInt(context.cookies.get('dev_mock_user')?.value ?? '0', 10), DEV_MOCK_USERS.length - 1)
    const mock    = DEV_MOCK_USERS[isNaN(idx) ? 0 : idx]
    const mockUser    = { id: mock.id, email: mock.email } as unknown as User
    const mockSession = { user: mockUser } as unknown as Session
    const supabase    = createSupabaseAdminClient()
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
