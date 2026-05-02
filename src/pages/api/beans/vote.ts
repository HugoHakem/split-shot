import type { APIRoute } from 'astro'
import { json, jsonPublicError, readJsonObject, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) return json(401, { error: 'Unauthorized' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const { bean_bag_id, rating } = body

  const beanBagId = requireUuid(bean_bag_id, 'bean_bag_id')
  if (beanBagId instanceof Response) return beanBagId

  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return json(400, { error: 'rating must be an integer from 1 to 5' })
  }

  const group = locals.group
  if (!group) return json(400, { error: 'Not in a group' })

  const { data: bean, error: beanError } = await supabase
    .from('bean_bags')
    .select('id')
    .eq('id', beanBagId)
    .eq('group_id', group.id)
    .eq('is_void', false)
    .maybeSingle()

  if (beanError) return jsonPublicError(500, beanError, 'Could not verify bean bag')
  if (!bean) return json(403, { error: 'Bean not found in your group' })

  const { data: vote, error } = await supabase
    .from('bean_votes')
    .upsert(
      { user_id: session.user.id, bean_bag_id: beanBagId, rating },
      { onConflict: 'user_id,bean_bag_id' }
    )
    .select()
    .single()

  if (error) return jsonPublicError(500, error, 'Could not save vote')

  return json(200, { vote })
}
