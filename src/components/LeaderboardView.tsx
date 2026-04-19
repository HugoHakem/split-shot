import { useState } from 'react'
import type { LeaderboardEntry } from '../types'

interface BeanCost {
  price_cents: number
  purchase_date: string
}

interface Props {
  userId: string | null
  entries: LeaderboardEntry[]
  totalCostCents: number
  totalCups: number
  period: 'week' | 'month' | 'all'
}

function MedalIcon({ rank }: { rank: number }) {
  const colors = ['#E09020', '#B0B8C0', '#C4803A']
  const c = colors[rank - 1] ?? '#5A3A20'
  if (rank > 3) return <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', color: '#5A3A20', minWidth: '24px', textAlign: 'center' }}>#{rank}</span>
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="9" fill={c} fillOpacity="0.15" stroke={c} strokeWidth="1.5"/>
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
      {/* Header */}
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '28px', fontWeight: 600, color: '#F0DCC8', margin: 0, marginBottom: '16px' }}>
          Rankings
        </h1>
        {/* Period tabs */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['week', 'month', 'all'] as const).map(p => (
            <button key={p} onClick={() => setPeriod(p)} style={{
              padding: '7px 16px', borderRadius: '100px', border: 'none', cursor: 'pointer',
              fontFamily: "'Outfit', sans-serif", fontSize: '13px', fontWeight: 500,
              background: period === p ? '#C47820' : '#160E08',
              color: period === p ? '#0A0705' : '#7A5A3A',
              transition: 'all 120ms',
            }}>
              {p === 'week' ? 'This week' : p === 'month' ? 'This month' : 'All time'}
            </button>
          ))}
        </div>
      </div>

      {/* Cost summary card */}
      {totalCups > 0 && (
        <div style={{ background: 'linear-gradient(135deg, #221408, #2D1B0A)', border: '1px solid #422610', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', textAlign: 'center' }}>
            <div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '18px', fontWeight: 500, color: '#C47820' }}>
                {fmtEur(totalCostCents)}
              </div>
              <div style={{ fontSize: '11px', color: '#5A3A20', marginTop: '3px', fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Total spend
              </div>
            </div>
            <div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '18px', fontWeight: 500, color: '#C47820' }}>
                {totalCups}
              </div>
              <div style={{ fontSize: '11px', color: '#5A3A20', marginTop: '3px', fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Total cups
              </div>
            </div>
            <div>
              <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '18px', fontWeight: 500, color: '#C47820' }}>
                {fmtEur(costPerCup)}
              </div>
              <div style={{ fontSize: '11px', color: '#5A3A20', marginTop: '3px', fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Per cup
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Leaderboard entries */}
      {initialEntries.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 0', color: '#5A3A20' }}>
          <p style={{ fontSize: '15px' }}>No coffees logged yet.</p>
          <p style={{ fontSize: '13px', marginTop: '6px' }}>
            <a href="/" style={{ color: '#C47820', textDecoration: 'none' }}>Log your first cup →</a>
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {initialEntries.map((entry, i) => {
            const rank = i + 1
            const share = entry.cup_count > 0 ? (entry.cup_count / totalCups) * 100 : 0
            const owedCents = Math.round((entry.cup_count / Math.max(totalCups, 1)) * totalCostCents)
            const isMe = entry.profile.id === userId
            const name = entry.profile.full_name || entry.profile.username || 'Anonymous'

            return (
              <div
                key={entry.profile.id}
                className="animate-fade-up"
                style={{
                  animationDelay: `${i * 0.06}s`,
                  background: isMe ? 'rgba(196,120,32,0.08)' : '#160E08',
                  border: isMe ? '1px solid rgba(196,120,32,0.25)' : '1px solid #2D1B0A',
                  borderRadius: '14px',
                  padding: '14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                  <MedalIcon rank={rank} />
                  {entry.profile.avatar_url ? (
                    <img src={entry.profile.avatar_url} alt={name} width={36} height={36}
                      style={{ borderRadius: '50%', border: '1.5px solid #422610', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#2D1B0A', border: '1.5px solid #422610', flexShrink: 0 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '15px', color: isMe ? '#C47820' : '#F0DCC8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {name}
                      {isMe && <span style={{ fontSize: '11px', background: 'rgba(196,120,32,0.15)', color: '#C47820', padding: '1px 6px', borderRadius: '100px', fontWeight: 500 }}>you</span>}
                    </div>
                    <div style={{ fontSize: '12px', color: '#5A3A20', marginTop: '1px' }}>
                      Cost owed: <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: '#B89070' }}>{fmtEur(owedCents)}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '22px', fontWeight: 500, color: isMe ? '#E09020' : '#C47820', lineHeight: 1 }}>
                      {entry.cup_count}
                    </div>
                    <div style={{ fontSize: '11px', color: '#5A3A20', marginTop: '2px' }}>cups</div>
                  </div>
                </div>

                {/* Progress bar */}
                <div style={{ background: '#2D1B0A', borderRadius: '100px', height: '4px', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: `${share}%`,
                    background: isMe
                      ? 'linear-gradient(90deg, #C47820, #E09020)'
                      : 'linear-gradient(90deg, #422610, #5E3818)',
                    borderRadius: '100px',
                    transition: 'width 0.6s cubic-bezier(0.22,1,0.36,1)',
                  }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#5A3A20' }}>
                    {share.toFixed(1)}%
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Cost split legend */}
      {initialEntries.length > 0 && (
        <div style={{ marginTop: '24px', padding: '14px', background: '#160E08', border: '1px solid #2D1B0A', borderRadius: '12px' }}>
          <p style={{ fontSize: '12px', color: '#5A3A20', margin: 0, lineHeight: 1.6 }}>
            Costs are split proportionally based on consumption.
            Total bean spend ÷ total cups × individual cups = amount owed.
          </p>
        </div>
      )}
    </div>
  )
}
