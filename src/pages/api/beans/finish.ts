import type { APIRoute } from 'astro'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  let bean_bag_id: string | undefined
  try {
    const body = await request.json()
    bean_bag_id = body?.bean_bag_id
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  if (!bean_bag_id) {
    return new Response(JSON.stringify({ error: 'bean_bag_id required' }), {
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

  const { error } = await supabase
    .from('bean_bags')
    .update({ is_active: false })
    .eq('id', bean_bag_id)
    .eq('group_id', group.id)

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}
