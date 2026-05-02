import type { APIRoute } from 'astro'
import { json, jsonPublicError, requireUuid } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) return json(401, { error: 'Unauthorized' })

  let bean_bag_id: string | null = null
  const rawBody = await request.text()
  if (rawBody.trim()) {
    try {
      const body = JSON.parse(rawBody)
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return json(400, { error: 'Invalid JSON payload' })
      }
      if (body.bean_bag_id !== null && body.bean_bag_id !== undefined) {
        const parsed = requireUuid(body.bean_bag_id, 'bean_bag_id')
        if (parsed instanceof Response) return parsed
        bean_bag_id = parsed
      }
    } catch {
      return json(400, { error: 'Invalid JSON' })
    }
  }

  const group = locals.group
  if (!group) return json(400, { error: 'Not in a group' })

  if (bean_bag_id) {
    const { data: activeBean, error: beanError } = await supabase
      .from('bean_bags')
      .select('id')
      .eq('id', bean_bag_id)
      .eq('group_id', group.id)
      .eq('is_active', true)
      .eq('is_void', false)
      .maybeSingle()

    if (beanError) return jsonPublicError(500, beanError, 'Could not verify bean bag')
    if (!activeBean) return json(400, { error: 'Bean bag is not active in your group' })
  }

  const { data: log, error } = await supabase
    .from('coffee_logs')
    .insert({ user_id: session.user.id, bean_bag_id, group_id: group.id })
    .select('*, profiles(username, full_name, avatar_url)')
    .single()

  if (error) return jsonPublicError(500, error, 'Could not log coffee')

  return json(201, { log })
}
