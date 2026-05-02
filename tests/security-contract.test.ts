import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { publicErrorMessage } from '../src/lib/validation.ts'

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
}

test('publicErrorMessage hides database internals but preserves app messages', () => {
  assert.equal(
    publicErrorMessage(
      { message: 'new row violates row-level security policy for table "group_members"' },
      'Could not update group',
    ),
    'Could not update group',
  )
  assert.equal(
    publicErrorMessage({ message: 'Choose a new owner before leaving.' }, 'Could not leave group'),
    'Choose a new owner before leaving.',
  )
})

test('invite joining and one-group membership are enforced through database RPCs', () => {
  const migration = read('supabase/migrations/004_security_financial_guards.sql')
  const joinPage = read('src/pages/join/[token].astro')
  const groupPage = read('src/pages/groups/new.astro')

  assert.match(migration, /raise exception 'Cannot enforce one group per user/)
  assert.match(migration, /create unique index group_members_one_group_per_user_idx\s+on public\.group_members \(user_id\)/)
  assert.match(migration, /drop policy if exists "groups_select_auth"/)
  assert.match(migration, /create policy "groups_select_member" on public\.groups for select\s+using \(id = public\.get_my_group_id\(\)\)/)
  assert.match(migration, /drop policy if exists "group_members_insert_self"/)
  assert.match(migration, /drop policy if exists "group_members_delete_self"/)
  assert.match(migration, /create or replace function public\.join_group_by_invite/)
  assert.match(migration, /values \(v_group_id, v_user, 'member'\)/)

  assert.match(joinPage, /rpc\('get_group_for_invite'/)
  assert.match(joinPage, /rpc\('join_group_by_invite'/)
  assert.match(groupPage, /rpc\('join_group_by_invite'/)
  assert.match(groupPage, /rpc\('create_group'/)
})

test('owner leave, ownership transfer, and kick paths use authoritative RPCs', () => {
  const migration = read('supabase/migrations/004_security_financial_guards.sql')
  const migration010 = read('supabase/migrations/010_lock_reopen_and_active_departures.sql')
  const leaveRoute = read('src/pages/api/groups/leave.ts')
  const kickRoute = read('src/pages/api/groups/kick.ts')

  assert.match(migration, /create or replace function public\.leave_group/)
  assert.match(migration, /set role = 'owner'/)
  assert.match(migration, /delete from public\.groups g where g\.id = v_group_id/)
  assert.match(migration, /create or replace function public\.remove_group_member/)
  assert.match(migration, /Only the group owner can remove members\./)
  assert.match(migration010, /create or replace function public\.member_has_active_bean_bag_involvement/)
  assert.match(migration010, /Finish or void active bean bags you bought or logged before leaving\./)
  assert.match(migration010, /This member bought or logged active bean bags\./)

  assert.match(leaveRoute, /getUserNetCents/)
  assert.match(leaveRoute, /supabase\.rpc\('leave_group'/)
  assert.match(leaveRoute, /jsonPublicError\(400, error, 'Could not leave group'\)/)
  assert.match(kickRoute, /group\.role !== 'owner'/)
  assert.match(kickRoute, /getUserNetCents/)
  assert.match(kickRoute, /supabase\.rpc\('remove_group_member'/)
})

test('settlement receiver and coffee bean guards exist in routes and database triggers', () => {
  const migration = read('supabase/migrations/004_security_financial_guards.sql')
  const settleRoute = read('src/pages/api/settle/log.ts')
  const coffeeRoute = read('src/pages/api/coffee/log.ts')

  assert.match(settleRoute, /\.from\('group_members'\)/)
  assert.match(settleRoute, /\.eq\('group_id', group\.id\)/)
  assert.match(settleRoute, /\.eq\('user_id', receiverId\)/)
  assert.match(settleRoute, /Settlement receiver is not in your group/)
  assert.match(migration, /create or replace function public\.assert_settlement_members/)
  assert.match(migration, /where gm\.group_id = new\.group_id\s+and gm\.user_id = new\.receiver_id/)
  assert.match(migration, /create trigger settlements_members_guard/)

  assert.match(coffeeRoute, /let bean_bag_id: string \| null = null/)
  assert.match(coffeeRoute, /if \(bean_bag_id\)/)
  assert.match(coffeeRoute, /\.eq\('is_active', true\)/)
  assert.match(coffeeRoute, /\.eq\('is_void', false\)/)
  assert.match(migration, /create or replace function public\.assert_coffee_log_bean_is_active/)
  assert.match(migration, /create trigger coffee_logs_active_bean_guard/)
})

test('profile visibility, csrf guard, dev bypass guard, and callback redirects are hardened', () => {
  const migration = read('supabase/migrations/004_security_financial_guards.sql')
  const middleware = read('src/middleware.ts')
  const devGroups = read('src/lib/dev-groups.ts')
  const callback = read('src/pages/auth/callback.astro')
  const readme = read('README.md')

  assert.match(migration, /drop policy if exists "profiles_select_all"/)
  assert.match(migration, /create policy "profiles_select_self_or_group"/)
  assert.match(middleware, /MUTATING_METHODS/)
  assert.match(middleware, /isSameOriginRequest/)
  assert.match(middleware, /DEV_BYPASS_AUTH=true is only allowed during local Astro development on localhost\./)
  assert.match(middleware, /auth\.admin\.listUsers/)
  assert.match(devGroups, /import\.meta\.env\.DEV/)
  assert.match(devGroups, /import\.meta\.env\.DEV_BYPASS_AUTH !== 'true'/)
  assert.match(devGroups, /auth\.admin\.createUser/)
  assert.match(devGroups, /crypto\.randomUUID/)
  assert.match(devGroups, /devJoinGroupByInvite/)
  assert.match(devGroups, /devCreateGroup/)
  assert.match(callback, /startsWith\('\/'\) === true/)
  assert.match(callback, /startsWith\('\/\/'\) === false/)
  assert.match(readme, /DEV_BYPASS_AUTH=false/)
  assert.match(readme, /SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(readme, /pnpm check`, `pnpm test`, and `pnpm build/)
})

test('financial correction workflows are present and audit-preserving', () => {
  const migration004 = read('supabase/migrations/004_security_financial_guards.sql')
  const migration005 = read('supabase/migrations/005_deactivate_bean_rpc.sql')
  const migration006 = read('supabase/migrations/006_reopen_bean_rpc.sql')
  const migration008 = read('supabase/migrations/008_same_day_coffee_undo.sql')
  const migration009 = read('supabase/migrations/009_audit_events.sql')
  const migration010 = read('supabase/migrations/010_lock_reopen_and_active_departures.sql')
  const reopenRoute = read('src/pages/api/beans/reopen.ts')
  const beansList = read('src/components/BeansList.tsx')
  const profilePage = read('src/pages/profile.astro')

  assert.match(migration004, /create or replace function public\.undo_last_coffee_log/)
  assert.match(migration004, /create or replace function public\.reverse_settlement/)
  assert.match(migration004, /reversed_at = now\(\)/)
  assert.match(migration005, /create or replace function public\.deactivate_bean_bag/)
  assert.match(migration005, /is_void = true/)
  assert.match(migration005, /voided_at = now\(\)/)
  assert.match(migration005, /voided_by = v_user/)
  assert.match(migration006, /create or replace function public\.reopen_bean_bag/)
  assert.match(migration006, /set is_active = true/)
  assert.match(migration006, /grant execute on function public\.reopen_bean_bag\(uuid\) to authenticated/)
  assert.match(reopenRoute, /supabase\.rpc\('reopen_bean_bag'/)
  assert.match(beansList, /\/api\/beans\/reopen/)
  assert.match(beansList, /Confirm reopen\?/)
  assert.match(migration008, /create or replace function public\.undo_last_coffee_log/)
  assert.match(migration008, /cl\.logged_at >= date_trunc\('day', now\(\)\)/)
  assert.match(migration008, /No coffee log from today to undo\./)
  assert.match(migration009, /create table public\.audit_events/)
  assert.match(migration009, /create policy "audit_events_select_group"/)
  assert.match(migration009, /create trigger bean_bags_audit_changes/)
  assert.match(migration009, /create trigger settlements_audit_insert/)
  assert.match(migration009, /create trigger settlements_audit_reverse/)
  assert.match(migration009, /'coffee\.undo'/)
  assert.match(migration009, /'Undid a coffee log\.'/)
  assert.match(profilePage, /\.from\('audit_events'\)/)
  assert.match(profilePage, /Recent changes/)
  assert.match(migration010, /add column if not exists finished_at/)
  assert.match(migration010, /finished_at = now\(\)/)
  assert.match(migration010, /finished_at = null/)
  assert.match(migration010, /create or replace function public\.bean_bag_has_departed_participant/)
  assert.match(migration010, /interval '7 days'/)
  assert.match(migration010, /Cannot reopen a bean bag after someone involved has left the group\./)
  assert.match(migration010, /Bean bags can only be reopened within 7 days/)
})

test('profile and group management settings have server-backed routes', () => {
  const migration = read('supabase/migrations/007_profile_group_settings.sql')
  const profileRoute = read('src/pages/api/profile/update.ts')
  const renameRoute = read('src/pages/api/groups/rename.ts')
  const transferRoute = read('src/pages/api/groups/transfer-owner.ts')
  const profilePage = read('src/pages/profile.astro')
  const homePage = read('src/pages/index.astro')
  const coffeeRoute = read('src/pages/api/coffee/log.ts')

  assert.match(migration, /create or replace function public\.update_profile_display_name/)
  assert.match(migration, /create or replace function public\.rename_group/)
  assert.match(migration, /create or replace function public\.transfer_group_ownership/)
  assert.match(migration, /set role = 'owner'/)
  assert.match(migration, /set role = 'member'/)
  assert.match(profileRoute, /rpc\('update_profile_display_name'/)
  assert.match(renameRoute, /rpc\('rename_group'/)
  assert.match(transferRoute, /rpc\('transfer_group_ownership'/)
  assert.match(profilePage, /profile-name-form/)
  assert.match(profilePage, /group-name-form/)
  assert.match(profilePage, /standalone-owner-select/)
  assert.match(homePage, /profiles\(username, full_name, avatar_url\)/)
  assert.match(coffeeRoute, /profiles\(username, full_name, avatar_url\)/)
})

test('reporting periods and validation scripts are configured consistently', () => {
  const reporting = read('src/lib/reporting.ts')
  const leaderboard = read('src/pages/leaderboard.astro')
  const profile = read('src/pages/profile.astro')
  const pkg = read('package.json')

  assert.match(reporting, /startOfCalendarMonth/)
  assert.match(reporting, /rollingDaysAgo/)
  assert.match(leaderboard, /startOfCalendarMonth/)
  assert.match(leaderboard, /rollingDaysAgo\(7\)/)
  assert.match(profile, /startOfCalendarMonth/)
  assert.match(profile, /rollingDaysAgo\(7\)/)
  assert.match(pkg, /"check": "astro check"/)
  assert.match(pkg, /"test": "node --test --experimental-strip-types tests\/\*\*\/\*\.test\.ts"/)
  assert.match(pkg, /"test:db": "node scripts\/test-db\.mjs"/)
  assert.match(pkg, /"@astrojs\/check"/)
  assert.match(pkg, /"typescript"/)
})
