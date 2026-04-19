import type { APIRoute } from 'astro'

export const POST: APIRoute = async ({ locals }) => {
  const { session, supabase } = locals

  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { data: log, error } = await supabase
    .from('coffee_logs')
    .insert({ user_id: session.user.id })
    .select('*, profiles(username, avatar_url)')
    .single()

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ log }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  })
}
