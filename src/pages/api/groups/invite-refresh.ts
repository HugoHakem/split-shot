import type { APIRoute } from 'astro'

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export const POST: APIRoute = async ({ locals }) => {
  const { session, supabase, group } = locals

  if (!session)             return json(401, { error: 'Unauthorized' })
  if (!group)               return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can regenerate the invite link' })

  const newToken = crypto.randomUUID()

  const { error } = await supabase
    .from('groups')
    .update({ invite_token: newToken })
    .eq('id', group.id)

  if (error) return json(500, { error: error.message })

  return json(200, { invite_token: newToken })
}
