import type { APIRoute } from 'astro'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  let bean_bag_id: string | null = null
  try {
    const body = await request.json()
    bean_bag_id = body?.bean_bag_id ?? null
  } catch {
    // no body — log without a bag
  }

  const group = locals.group
  if (!group) {
    return new Response(JSON.stringify({ error: 'Not in a group' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { data: log, error } = await supabase
    .from('coffee_logs')
    .insert({ user_id: session.user.id, bean_bag_id, group_id: group.id })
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
