export interface Profile {
  id: string
  username: string | null
  full_name: string | null
  avatar_url: string | null
}

export interface BeanBag {
  id: string
  name: string
  roaster: string | null
  origin: string | null
  weight_grams: number
  price_cents: number
  purchase_date: string
  registered_by: string | null
  notes: string | null
  is_active: boolean
  is_void: boolean
  voided_at: string | null
  voided_by: string | null
  finished_at: string | null
  finished_by: string | null
  created_at: string
}

export interface CoffeeLog {
  id: string
  user_id: string
  bean_bag_id: string | null
  logged_at: string
}

export interface BeanVote {
  id: string
  user_id: string
  bean_bag_id: string
  rating: number
  created_at: string
}

export interface LogWithProfile extends CoffeeLog {
  profiles: { username: string | null; full_name: string | null; avatar_url: string | null } | null
}

export interface BeanWithStats extends BeanBag {
  avg_rating: number
  vote_count: number
  user_vote: number | null
  cups_logged: number
  cups_possible: number
}

export interface LeaderboardEntry {
  profile: Profile
  cup_count: number
}

export interface Settlement {
  id: string
  payer_id: string
  receiver_id: string
  amount_cents: number
  note: string | null
  settled_at: string
  created_at: string
  reversed_at: string | null
  reversed_by: string | null
  reversal_note: string | null
}

export interface SettlementWithProfiles extends Settlement {
  payer: Pick<Profile, 'id' | 'username' | 'full_name'>
  receiver: Pick<Profile, 'id' | 'username' | 'full_name'>
}

export interface SettlementTx {
  from: Profile
  to: Profile
  amount_cents: number
}

export interface AuditEvent {
  id: string
  group_id: string
  actor_id: string | null
  action: 'coffee.undo' | 'bean.update' | 'bean.finish' | 'bean.reopen' | 'bean.deactivate' | 'settlement.create' | 'settlement.reverse'
  target_type: string
  target_id: string | null
  summary: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface AuditEventWithActor extends AuditEvent {
  actor: Pick<Profile, 'id' | 'username' | 'full_name'> | null
}

export interface BagBalanceBreakdown {
  id: string
  name: string
  price_cents: number
  registered_by: string | null
  total_cups: number
  user_cups: number
  user_share_cents: number
  net_cents: number
}

export interface BagBalanceBreakdownWithProfile extends BagBalanceBreakdown {
  registered_by_profile: Pick<Profile, 'id' | 'username' | 'full_name'> | null
}

export interface Group {
  id: string
  name: string
  invite_token: string
  created_by: string | null
  created_at: string
}

export interface UserGroup extends Group {
  role: 'owner' | 'member'
}
