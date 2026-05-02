import test from 'node:test'
import assert from 'node:assert/strict'
import { allocateCents, calculateNetBalances, minimumCashFlow } from '../src/lib/balances.ts'

test('allocateCents distributes every cent deterministically', () => {
  const allocated = allocateCents(100, [
    { user_id: 'user-b', cups: 1 },
    { user_id: 'user-a', cups: 1 },
    { user_id: 'user-c', cups: 1 },
  ])

  assert.deepEqual([...allocated.entries()], [
    ['user-a', 34],
    ['user-b', 33],
    ['user-c', 33],
  ])
  assert.equal([...allocated.values()].reduce((sum, cents) => sum + cents, 0), 100)
})

test('calculateNetBalances keeps the group total at zero with one-cent residuals', () => {
  const net = calculateNetBalances(
    [{ id: 'bag-1', price_cents: 100, registered_by: 'buyer' }],
    [
      { user_id: 'buyer', bean_bag_id: 'bag-1' },
      { user_id: 'member-a', bean_bag_id: 'bag-1' },
      { user_id: 'member-b', bean_bag_id: 'bag-1' },
    ],
    [],
  )

  assert.equal(net.get('buyer'), 66)
  assert.equal(net.get('member-a'), -33)
  assert.equal(net.get('member-b'), -33)
  assert.equal([...net.values()].reduce((sum, cents) => sum + cents, 0), 0)
})

test('settlements reduce balances and minimumCashFlow produces cent-level payments', () => {
  const net = calculateNetBalances(
    [{ id: 'bag-1', price_cents: 101, registered_by: 'buyer' }],
    [
      { user_id: 'buyer', bean_bag_id: 'bag-1' },
      { user_id: 'member-a', bean_bag_id: 'bag-1' },
    ],
    [{ payer_id: 'member-a', receiver_id: 'buyer', amount_cents: 50 }],
  )

  assert.equal(net.get('buyer'), 0)
  assert.equal(net.get('member-a'), 0)
  assert.deepEqual(minimumCashFlow(net), [])
})
