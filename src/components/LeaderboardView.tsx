import { useState } from 'react'
import type { LeaderboardEntry } from '../types'

interface Props {
  userId: string | null
  entries: LeaderboardEntry[]
  totalCostCents: number
  totalCups: number
  period: 'week' | 'month' | 'all'
}

function MedalIcon({ rank }: { rank: number }) {
  const colors = ['var(--c-accent)', '#8B9299', '#A0714A']
  const c = colors[rank - 1] ?? 'var(--c-ink4)'
  if (rank > 3) return <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', color: 'var(--c-ink4)', minWidth: '24px', textAlign: 'center' }}>#{rank}</span>
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="9" fill={c} fillOpacity="0.12" stroke={c} strokeWidth="1.5"/>
      <text x="12" y="16.5" textAnchor="middle" fill={c} fontSize="10" fontFamily="IBM Plex Mono" fontWeight="600">{rank}</text>
    </svg>
  )
}

export default function LeaderboardView({ userId, entries: initialEntries, totalCostCents, totalCups }: Props) {
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('month')

  const costPerCup = totalCups > 0 ? totalCostCents / totalCups : 0
  const fmtEur = (cents: number) => `€${(cents / 100).toFixed(2)}`

  return (
    <div style={{ padding: '0 20px' }}>
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '28px', fontWeight: 600, color: 'var(--c-ink)', margin: 0, marginBottom: '16px' }}>
          Rankings
        </h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['week', 'month', 'all'] as const).map(p => (
            <button key={p} onClick={() => setPeriod(p)} style={{ padding: '7px 16px', borderRadius: '100px', border: 'none', cursor: 'pointer', fontFamily: "'Outfit', sans-serif", fontSize: '13px', fontWeight: 500, background: period === p ? 'var(--c-accent)' : 'var(--c-surface3)', color: period === p ? '#FFFFFF' : 'var(--c-ink3)', transition: 'all 120ms' }}>
              {p === 'week' ? 'This week' : p === 'month' ? 'This month' : 'All time'}
            </button>
          ))}
        </div>
      </div>

      {totalCups > 0 && (
        <div style={{ background: `linear-gradient(135deg, var(--c-surface2), var(--c-surface3))`, border: '1px solid var(--c-border)', borderRadius: '14px', padding: '16px', marginBottom: '20px', boxShadow: `0 1px 4px rgba(var(--c-ink-rgb),0.05)` }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', textAlign: 'center' }}>
            {[
              { label: 'Total spend', value: fmtEur(totalCostCents) },
              { label: 'Total cups',  value: String(totalCups) },
              { label: 'Per cup',     value: fmtEur(costPerCup) },
            ].map(item => (
              <div key={item.label}>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '18px', fontWeight: 500, color: 'var(--c-accent)' }}>
                  {item.value}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--c-ink4)', marginTop: '3px', fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {initialEntries.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--c-ink4)' }}>
          <p style={{ fontSize: '15px' }}>No coffees logged yet.</p>
          <p style={{ fontSize: '13px', marginTop: '6px' }}>
            <a href="/" style={{ color: 'var(--c-accent)', textDecoration: 'none' }}>Log your first cup →</a>
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {initialEntries.map((entry, i) => {
            const rank = i + 1
            const share = entry.cup_count > 0 ? (entry.cup_count / totalCups) * 100 : 0
            const isMe = entry.profile.id === userId
            const name = entry.profile.full_name || entry.profile.username || 'Anonymous'

            return (
              <div
                key={entry.profile.id}
                className="animate-fade-up"
                style={{
                  animationDelay: `${i * 0.06}s`,
                  background: isMe ? `rgba(var(--c-accent-rgb),0.06)` : 'var(--c-surface)',
                  border: isMe ? `1px solid rgba(var(--c-accent-rgb),0.25)` : '1px solid var(--c-border)',
                  borderRadius: '14px',
                  padding: '14px',
                  boxShadow: `0 1px 3px rgba(var(--c-ink-rgb),0.04)`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                  <MedalIcon rank={rank} />
                  {entry.profile.avatar_url ? (
                    <img src={entry.profile.avatar_url} alt={name} width={36} height={36}
                      style={{ borderRadius: '50%', border: '1.5px solid var(--c-border)', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--c-surface3)', border: '1.5px solid var(--c-border)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--c-accent)', fontFamily: "'IBM Plex Mono', monospace", textTransform: 'uppercase' }}>
                        {name.slice(0, 2)}
                      </span>
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '15px', color: isMe ? 'var(--c-accent)' : 'var(--c-ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {name}
                      {isMe && <span style={{ fontSize: '11px', background: `rgba(var(--c-accent-rgb),0.1)`, color: 'var(--c-accent)', padding: '1px 6px', borderRadius: '100px', fontWeight: 500 }}>you</span>}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--c-ink3)', marginTop: '1px' }}>
                      Cost owed: <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: 'var(--c-ink2)' }}>{fmtEur(entry.cost_cents)}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '22px', fontWeight: 500, color: isMe ? 'var(--c-accent)' : 'var(--c-ink2)', lineHeight: 1 }}>
                      {entry.cup_count}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--c-ink4)', marginTop: '2px' }}>cups</div>
                  </div>
                </div>

                <div style={{ background: 'var(--c-surface3)', borderRadius: '100px', height: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${share}%`, background: isMe ? `linear-gradient(90deg, var(--c-accent), var(--c-accentbr))` : `linear-gradient(90deg, var(--c-borderlt), var(--c-borderlt))`, borderRadius: '100px', transition: 'width 0.6s cubic-bezier(0.22,1,0.36,1)' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: 'var(--c-ink4)' }}>
                    {share.toFixed(1)}%
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {initialEntries.length > 0 && (
        <div style={{ marginTop: '24px', padding: '14px', background: 'var(--c-surface3)', border: '1px solid var(--c-border)', borderRadius: '12px' }}>
          <p style={{ fontSize: '12px', color: 'var(--c-ink3)', margin: 0, lineHeight: 1.6 }}>
            Costs are split per bag based on consumption (~9 g/cup).
            Active bags use estimated servings; finished bags use actual cups logged.
          </p>
        </div>
      )}
    </div>
  )
}
