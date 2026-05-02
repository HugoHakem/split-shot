import type { APIRoute } from 'astro'
import { json, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can deactivate bean bags' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const beanBagId = requireUuid(body.bean_bag_id, 'bean_bag_id')
  if (beanBagId instanceof Response) return beanBagId

  const { data: bean, error } = await supabase
    .from('bean_bags')
    .update({
      is_active: false,
      is_void: true,
      voided_at: new Date().toISOString(),
      voided_by: session.user.id,
    })
    .eq('id', beanBagId)
    .eq('group_id', group.id)
    .eq('is_active', true)
    .eq('is_void', false)
    .select('id')
    .maybeSingle()

  if (error) return json(500, { error: error.message })
  if (!bean) return json(404, { error: 'Active bean bag not found in your group' })

  return json(200, { ok: true })
}
