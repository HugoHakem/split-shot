import type { APIRoute } from 'astro'
import { json, jsonPublicError, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can deactivate bean bags' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const beanBagId = requireUuid(body.bean_bag_id, 'bean_bag_id')
  if (beanBagId instanceof Response) return beanBagId

  const { data, error } = await supabase.rpc('deactivate_bean_bag', { p_bean_bag_id: beanBagId })

  if (error) return jsonPublicError(400, error, 'Could not deactivate bean bag')
  if (!data?.[0]) return json(404, { error: 'Active bean bag not found in your group' })

  return json(200, { ok: true })
}
