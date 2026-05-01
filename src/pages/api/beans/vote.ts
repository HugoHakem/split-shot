import type { APIRoute } from 'astro'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { bean_bag_id, rating } = body

  if (!bean_bag_id || typeof rating !== 'number' || rating < 1 || rating > 5) {
    return new Response(JSON.stringify({ error: 'Invalid vote data' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const group = locals.group
  if (!group) {
    return new Response(JSON.stringify({ error: 'Not in a group' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { data: bean } = await supabase
    .from('bean_bags')
    .select('id')
    .eq('id', bean_bag_id)
    .eq('group_id', group.id)
    .maybeSingle()

  if (!bean) {
    return new Response(JSON.stringify({ error: 'Bean not found in your group' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const { data: vote, error } = await supabase
    .from('bean_votes')
    .upsert(
      { user_id: session.user.id, bean_bag_id, rating },
      { onConflict: 'user_id,bean_bag_id' }
    )
    .select()
    .single()

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ vote }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}
