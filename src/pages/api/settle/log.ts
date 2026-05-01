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

  const { receiver_id, amount_cents, note } = body

  if (
    !receiver_id ||
    typeof receiver_id !== 'string' ||
    typeof amount_cents !== 'number' ||
    !Number.isInteger(amount_cents) ||
    amount_cents <= 0
  ) {
    return new Response(
      JSON.stringify({ error: 'receiver_id (string) and amount_cents (positive integer) are required' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )
  }

  if (receiver_id === session.user.id) {
    return new Response(JSON.stringify({ error: 'Cannot settle with yourself' }), {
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

  const { data, error } = await supabase
    .from('settlements')
    .insert({
      payer_id: session.user.id,
      receiver_id,
      amount_cents,
      note: (typeof note === 'string' && note.trim()) ? note.trim() : null,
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

  return new Response(JSON.stringify({ settlement: data }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  })
}
