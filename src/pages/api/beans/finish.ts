import type { APIRoute } from 'astro'
import { json, jsonPublicError, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) return json(401, { error: 'Unauthorized' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const beanBagId = requireUuid(body.bean_bag_id, 'bean_bag_id')
  if (beanBagId instanceof Response) return beanBagId

  const group = locals.group
  if (!group) return json(400, { error: 'Not in a group' })

  const { data, error } = await supabase.rpc('finish_bean_bag', { p_bean_bag_id: beanBagId })

  if (error) return jsonPublicError(400, error, 'Could not mark bean bag as finished')
  if (!data?.[0]) return json(404, { error: 'Active bean bag not found in your group' })

  return json(200, { ok: true })
}
