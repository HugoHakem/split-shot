import type { APIRoute } from 'astro'
import { LIMITS, cleanOptionalString, json, jsonPublicError, readJsonObject, requirePositiveInteger, requireString } from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase } = locals

  if (!session) return json(401, { error: 'Unauthorized' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const { name, roaster, origin, weight_grams, price_cents, notes } = body

  const cleanName = requireString(name, LIMITS.beanName, 'name')
  if (cleanName instanceof Response) return cleanName

  const cleanRoaster = cleanOptionalString(roaster, LIMITS.beanMeta, 'roaster')
  if (cleanRoaster instanceof Response) return cleanRoaster

  const cleanOrigin = cleanOptionalString(origin, LIMITS.beanMeta, 'origin')
  if (cleanOrigin instanceof Response) return cleanOrigin

  const cleanNotes = cleanOptionalString(notes, LIMITS.beanNotes, 'notes')
  if (cleanNotes instanceof Response) return cleanNotes

  const weightGrams = requirePositiveInteger(weight_grams, LIMITS.weightGrams, 'weight_grams')
  if (weightGrams instanceof Response) return weightGrams

  const priceCents = requirePositiveInteger(price_cents, LIMITS.priceCents, 'price_cents')
  if (priceCents instanceof Response) return priceCents

  const group = locals.group
  if (!group) return json(400, { error: 'Not in a group' })

  const { data: bean, error } = await supabase
    .from('bean_bags')
    .insert({
      name: cleanName,
      roaster: cleanRoaster,
      origin: cleanOrigin,
      weight_grams: weightGrams,
      price_cents: priceCents,
      notes: cleanNotes,
      registered_by: session.user.id,
      group_id: group.id,
    })
    .select()
    .single()

  if (error) return jsonPublicError(500, error, 'Could not add bean bag')

  return json(201, { bean })
}
