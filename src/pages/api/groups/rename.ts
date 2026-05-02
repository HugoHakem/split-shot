import type { APIRoute } from 'astro'
import { LIMITS, json, jsonPublicError, readJsonObject, requireString } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can rename the group' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const name = requireString(body.name, LIMITS.groupName, 'group name')
  if (name instanceof Response) return name

  const { data, error } = await supabase.rpc('rename_group', { p_name: name })

  if (error) return jsonPublicError(400, error, 'Could not rename group')
  if (!data?.[0]) return json(404, { error: 'Group not found' })

  return json(200, { group: data[0] })
}
