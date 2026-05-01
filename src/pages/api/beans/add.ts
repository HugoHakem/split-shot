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

  const { name, roaster, origin, weight_grams, price_cents, notes } = body

  if (!name || typeof weight_grams !== 'number' || typeof price_cents !== 'number') {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), {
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

  const { data: bean, error } = await supabase
    .from('bean_bags')
    .insert({
      name,
      roaster: roaster || null,
      origin: origin || null,
      weight_grams,
      price_cents,
      notes: notes || null,
      registered_by: session.user.id,
      group_id: group.id,
    })
    .select()
    .single()

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ bean }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  })
}
