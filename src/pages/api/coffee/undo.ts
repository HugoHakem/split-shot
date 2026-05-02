import type { APIRoute } from 'astro'
import { json, jsonPublicError } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })

  const { data, error } = await supabase.rpc('undo_last_coffee_log')
  if (error) return jsonPublicError(400, error, 'Could not undo coffee log')

  return json(200, { log: data?.[0] ?? null })
}
