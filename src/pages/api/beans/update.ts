import type { APIRoute } from 'astro'
import {
  LIMITS,
  cleanOptionalString,
  json,
  jsonPublicError,
  readJsonObject,
  requirePositiveInteger,
  requireString,
  requireUuid,
} from '../../../lib/validation'

export const POST: APIRoute = async ({ locals, request }) => {
  const { session, supabase, group } = locals

  if (!session) return json(401, { error: 'Unauthorized' })
  if (!group) return json(400, { error: 'Not in a group' })
  if (group.role !== 'owner') return json(403, { error: 'Only the group owner can edit bean bags' })

  const body = await readJsonObject(request)
  if (body instanceof Response) return body

  const beanBagId = requireUuid(body.bean_bag_id, 'bean_bag_id')
  if (beanBagId instanceof Response) return beanBagId

  const name = requireString(body.name, LIMITS.beanName, 'name')
  if (name instanceof Response) return name

  const roaster = cleanOptionalString(body.roaster, LIMITS.beanMeta, 'roaster')
  if (roaster instanceof Response) return roaster

  const origin = cleanOptionalString(body.origin, LIMITS.beanMeta, 'origin')
  if (origin instanceof Response) return origin

  const notes = cleanOptionalString(body.notes, LIMITS.beanNotes, 'notes')
  if (notes instanceof Response) return notes

  const weightGrams = requirePositiveInteger(body.weight_grams, LIMITS.weightGrams, 'weight_grams')
  if (weightGrams instanceof Response) return weightGrams

  const priceCents = requirePositiveInteger(body.price_cents, LIMITS.priceCents, 'price_cents')
  if (priceCents instanceof Response) return priceCents

  const { data: bean, error } = await supabase
    .from('bean_bags')
    .update({
      name,
      roaster,
      origin,
      weight_grams: weightGrams,
      price_cents: priceCents,
      notes,
    })
    .eq('id', beanBagId)
    .eq('group_id', group.id)
    .eq('is_active', true)
    .eq('is_void', false)
    .select()
    .maybeSingle()

  if (error) return jsonPublicError(500, error, 'Could not update bean bag')
  if (!bean) return json(404, { error: 'Active bean bag not found in your group' })

  return json(200, { bean })
}
