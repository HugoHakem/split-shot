import { defineMiddleware } from 'astro:middleware'
import { createSupabaseServerClient, createSupabaseAdminClient } from './lib/supabase'
import type { User, Session } from '@supabase/supabase-js'

const DEV_MOCK_USER_ID = 'de22d43d-ef42-4233-8f73-0c8ab748684e'
const DEV_MOCK_EMAIL   = 'hakem@ebi.ac.uk'

export const onRequest = defineMiddleware(async (context, next) => {
  if (import.meta.env.DEV_BYPASS_AUTH === 'true') {
    const mockUser    = { id: DEV_MOCK_USER_ID, email: DEV_MOCK_EMAIL } as unknown as User
    const mockSession = { user: mockUser } as unknown as Session
    context.locals.supabase = createSupabaseAdminClient()
    context.locals.session  = mockSession
    context.locals.user     = mockUser
    return next()
  }

  const supabase = createSupabaseServerClient(context.request, context.cookies)

  const {
    data: { session },
  } = await supabase.auth.getSession()

  context.locals.supabase = supabase
  context.locals.session = session
  context.locals.user = session?.user ?? null

  return next()
})
