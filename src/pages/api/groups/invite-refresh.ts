import type { APIRoute } from 'astro'
import { json, jsonPublicError } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals }) => {
  const { session, supabase, group } = locals

  if (!session)             return json(401, { error: 'Unauthorized' })
  if (!group)               return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can regenerate the invite link' })

  const newToken = crypto.randomUUID()

  const { data, error } = await supabase
    .from('groups')
    .update({ invite_token: newToken })
    .eq('id', group.id)
    .select('invite_token')
    .maybeSingle()

  if (error) return jsonPublicError(500, error, 'Could not regenerate invite link')
  if (!data) return json(404, { error: 'Group not found' })

  return json(200, { invite_token: newToken })
}
