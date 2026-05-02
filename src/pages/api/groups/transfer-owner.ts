import type { APIRoute } from 'astro'
import { json, jsonPublicError, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can transfer ownership' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const newOwnerId = requireUuid(body.new_owner_id, 'new_owner_id')
  if (newOwnerId instanceof Response) return newOwnerId

  const { error } = await supabase.rpc('transfer_group_ownership', { p_new_owner_id: newOwnerId })

  if (error) return jsonPublicError(400, error, 'Could not transfer ownership')

  return json(200, { ok: true })
}
