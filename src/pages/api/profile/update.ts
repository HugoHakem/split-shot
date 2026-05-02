import type { APIRoute } from 'astro'
import { LIMITS, json, jsonPublicError, readJsonObject, requireString } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) return json(401, { error: 'Unauthorized' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const fullName = requireString(body.full_name, LIMITS.displayName, 'display name')
  if (fullName instanceof Response) return fullName

  const { data, error } = await supabase.rpc('update_profile_display_name', { p_full_name: fullName })

  if (error) return jsonPublicError(400, error, 'Could not update profile')
  if (!data?.[0]) return json(404, { error: 'Profile not found' })

  return json(200, { profile: data[0] })
}
