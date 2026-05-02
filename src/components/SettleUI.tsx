import { useState } from 'react'
import type { BagBalanceBreakdownWithProfile, SettlementTx, SettlementWithProfiles } from '../types'

interface Props {
  userId: string
  myNet: number
  transactions: SettlementTx[]
  breakdowns: BagBalanceBreakdownWithProfile[]
  history: SettlementWithProfiles[]
}

function fmtEur(cents: number): string {
  return `€${(Math.abs(cents) / 100).toFixed(2)}`
}

function fmtSignedEur(cents: number): string {
  if (Math.abs(cents) < 1) return '€0.00'
  return `${cents > 0 ? '+' : '−'}${fmtEur(cents)}`
}

function displayName(p: { username: string | null; full_name: string | null }): string {
  return p.full_name || p.username || 'Unknown'
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const days = Math.floor(diff / 86400000)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  if (days < 30) return `${Math.floor(days / 7)}w ago`
  return `${Math.floor(days / 30)}mo ago`
}

// ── Settle Modal ──────────────────────────────────────────────────────────────

interface ModalProps {
  tx: SettlementTx
  onClose: () => void
  onSuccess: () => void
}

function SettleModal({ tx, onClose, onSuccess }: ModalProps) {
  const suggested = (tx.amount_cents / 100).toFixed(2)
  const [amount, setAmount] = useState(suggested)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setErr(null)
    const cents = Math.round(parseFloat(amount) * 100)
    if (isNaN(cents) || cents <= 0) { setErr('Enter a valid amount'); return }

    setBusy(true)
    try {
      const res = await fetch('/api/settle/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiver_id: tx.to.id, amount_cents: cents, note: note.trim() || null }),
      })
      if (!res.ok) {
        const json = await res.json()
        setErr(json.error ?? 'Failed to record settlement')
        return
      }
      onSuccess()
    } catch {
      setErr('Network error')
    } finally {
      setBusy(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    background: 'var(--c-surface2)',
    border: '1px solid var(--c-border)',
    borderRadius: '10px',
    padding: '12px 14px',
    color: 'var(--c-ink)',
    fontSize: '15px',
    outline: 'none',
    fontFamily: "'Outfit', sans-serif",
    boxSizing: 'border-box',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '12px',
    fontWeight: 600,
    color: 'var(--c-ink3)',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    marginBottom: '6px',
  }

  return (
    <div
      className="modal-backdrop"
      onClick={e => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-modal-title"
    >
      <div className="modal-sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2
            id="settle-modal-title"
            style={{ fontFamily: "'Fraunces', serif", fontSize: '22px', fontWeight: 600, color: 'var(--c-ink)', margin: 0 }}
          >
            Record Payment
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'var(--c-surface3)', border: '1px solid var(--c-border)', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', color: 'var(--c-ink3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div style={{ background: 'var(--c-surface2)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '14px 16px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--c-ink)' }}>You</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--c-accent)" strokeWidth="2" strokeLinecap="round">
            <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
          </svg>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--c-ink)' }}>{displayName(tx.to)}</span>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label htmlFor="settle-amount" style={labelStyle}>Amount (€)</label>
            <input
              id="settle-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
              style={{ ...inputStyle, fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>
          <div>
            <label htmlFor="settle-note" style={labelStyle}>Note (optional)</label>
            <input
              id="settle-note"
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Bank transfer, cash…"
              style={inputStyle}
            />
          </div>

          {err && (
            <p
              role="alert"
              style={{ fontSize: '13px', color: 'var(--c-err)', background: `rgba(var(--c-err-rgb), 0.07)`, border: `1px solid rgba(var(--c-err-rgb), 0.2)`, borderRadius: '8px', padding: '10px 12px', margin: 0 }}
            >
              {err}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            style={{ background: 'var(--c-accent)', border: 'none', borderRadius: '12px', padding: '14px', color: '#FFFFFF', fontSize: '15px', fontWeight: 700, cursor: busy ? 'not-allowed' : 'pointer', fontFamily: "'Outfit', sans-serif", opacity: busy ? 0.6 : 1, marginTop: '4px' }}
          >
            {busy ? 'Recording…' : 'Confirm Settlement'}
          </button>
        </form>
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function SettleUI({ userId, myNet, transactions, breakdowns, history }: Props) {
  const [selectedTx, setSelectedTx] = useState<SettlementTx | null>(null)
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null)

  function showToast(msg: string, type: 'ok' | 'err') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 2800)
  }

  function handleSuccess() {
    setSelectedTx(null)
    showToast('Settlement recorded', 'ok')
    setTimeout(() => window.location.reload(), 500)
  }

  async function reverseSettlement(settlementId: string) {
    if (!window.confirm('Reverse this settlement?')) return
    try {
      const res = await fetch('/api/settle/reverse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settlement_id: settlementId }),
      })
      if (!res.ok) {
        const { error } = await res.json()
        showToast(error ?? 'Failed to reverse settlement', 'err')
        return
      }
      showToast('Settlement reversed', 'ok')
      setTimeout(() => window.location.reload(), 500)
    } catch {
      showToast('Network error', 'err')
    }
  }

  const isBalanced = Math.abs(myNet) < 1
  const iAmOwed = myNet >= 1
  const bagNetTotal = breakdowns.reduce((sum, row) => sum + row.net_cents, 0)
  const settlementAdjustment = myNet - bagNetTotal

  return (
    <div style={{ padding: '0 20px' }}>

      {/* ── Page Title ── */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '28px', fontWeight: 600, color: 'var(--c-ink)', margin: 0, marginBottom: '4px' }}>
          Settle Up
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--c-ink3)', margin: 0 }}>
          Coffee debt across finished bags
        </p>
      </div>

      {/* ── My Net Position Card ── */}
      <div
        className="animate-fade-up"
        style={{
          background: isBalanced
            ? 'var(--c-surface2)'
            : iAmOwed
              ? `rgba(var(--c-ok-rgb), 0.06)`
              : `rgba(var(--c-err-rgb), 0.06)`,
          border: isBalanced
            ? '1px solid var(--c-border)'
            : iAmOwed
              ? `1px solid rgba(var(--c-ok-rgb), 0.25)`
              : `1px solid rgba(var(--c-err-rgb), 0.25)`,
          borderRadius: '16px',
          padding: '20px',
          marginBottom: '24px',
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--c-ink4)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '8px' }}>
          Your balance
        </div>
        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '36px', fontWeight: 500, color: isBalanced ? 'var(--c-ink3)' : iAmOwed ? 'var(--c-ok)' : 'var(--c-err)', lineHeight: 1, marginBottom: '6px' }}>
          {isBalanced ? '€0.00' : (iAmOwed ? '+' : '−') + fmtEur(myNet)}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--c-ink3)' }}>
          {isBalanced
            ? 'All settled up'
            : iAmOwed
              ? 'You are owed this amount'
              : 'You owe this amount total'}
        </div>
      </div>

      {/* ── Bag Breakdown Section ── */}
      {breakdowns.length > 0 && (
        <div className="animate-fade-up" style={{ animationDelay: '0.03s', marginBottom: '24px' }}>
          <button
            type="button"
            onClick={() => setShowBreakdown(open => !open)}
            aria-expanded={showBreakdown}
            style={{
              width: '100%',
              background: 'var(--c-surface)',
              border: '1px solid var(--c-border)',
              borderRadius: '14px',
              padding: '14px 16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              color: 'var(--c-ink)',
              fontFamily: "'Outfit', sans-serif",
              textAlign: 'left',
            }}
          >
            <span>
              <span style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--c-ink4)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '3px' }}>
                Balance breakdown
              </span>
              <span style={{ fontSize: '13px', color: 'var(--c-ink3)' }}>
                {breakdowns.length} finished bag{breakdowns.length === 1 ? '' : 's'}
              </span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', fontWeight: 500, color: bagNetTotal >= 1 ? 'var(--c-ok)' : bagNetTotal <= -1 ? 'var(--c-err)' : 'var(--c-ink3)' }}>
                {fmtSignedEur(bagNetTotal)}
              </span>
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--c-ink4)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ transform: showBreakdown ? 'rotate(180deg)' : 'none', transition: 'transform 120ms' }}
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </span>
          </button>

          {showBreakdown && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
              {breakdowns.map(row => {
                const paidByMe = row.registered_by === userId
                const paidBy = row.registered_by_profile ? displayName(row.registered_by_profile) : 'Unknown'
                return (
                  <div
                    key={row.id}
                    style={{
                      background: 'var(--c-surface)',
                      border: '1px solid var(--c-border)',
                      borderRadius: '12px',
                      padding: '12px 14px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: "'Fraunces', serif", fontSize: '15px', fontWeight: 600, color: 'var(--c-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {row.name}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--c-ink4)', marginTop: '2px' }}>
                          Paid by {paidByMe ? 'you' : paidBy}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', fontWeight: 500, color: row.net_cents >= 1 ? 'var(--c-ok)' : row.net_cents <= -1 ? 'var(--c-err)' : 'var(--c-ink3)' }}>
                          {fmtSignedEur(row.net_cents)}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--c-ink4)', marginTop: '2px' }}>
                          €{(row.price_cents / 100).toFixed(2)}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                      {[
                        { label: 'Total cups', value: row.total_cups },
                        { label: 'Your cups', value: row.user_cups },
                        { label: 'Your share', value: fmtEur(row.user_share_cents) },
                      ].map(item => (
                        <div key={item.label} style={{ background: 'var(--c-surface3)', borderRadius: '8px', padding: '7px 8px', textAlign: 'center' }}>
                          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', fontWeight: 500, color: 'var(--c-ink2)' }}>
                            {item.value}
                          </div>
                          <div style={{ fontSize: '9px', color: 'var(--c-ink4)', marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>
                            {item.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}

              {Math.abs(settlementAdjustment) >= 1 && (
                <div style={{ background: 'var(--c-surface2)', border: '1px solid var(--c-border)', borderRadius: '12px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--c-ink2)' }}>
                      Recorded settlements
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--c-ink4)', marginTop: '2px' }}>
                      Payments already logged in history
                    </div>
                  </div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', fontWeight: 500, color: settlementAdjustment >= 1 ? 'var(--c-ok)' : 'var(--c-err)', flexShrink: 0 }}>
                    {fmtSignedEur(settlementAdjustment)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Optimal Settlements Section ── */}
      {transactions.length > 0 ? (
        <div className="animate-fade-up" style={{ animationDelay: '0.05s', marginBottom: '28px' }}>
          <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '11px', fontWeight: 600, color: 'var(--c-ink4)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '12px' }}>
            Optimal settlements
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {transactions.map((tx, i) => {
              const isMyDebt = tx.from.id === userId
              const isOwedToMe = tx.to.id === userId

              return (
                <div
                  key={`${tx.from.id}-${tx.to.id}-${i}`}
                  style={{
                    background: isMyDebt
                      ? `rgba(var(--c-err-rgb), 0.05)`
                      : isOwedToMe
                        ? `rgba(var(--c-ok-rgb), 0.05)`
                        : 'var(--c-surface)',
                    border: isMyDebt
                      ? `1px solid rgba(var(--c-err-rgb), 0.2)`
                      : isOwedToMe
                        ? `1px solid rgba(var(--c-ok-rgb), 0.2)`
                        : '1px solid var(--c-border)',
                    borderRadius: '14px',
                    padding: '14px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600, fontSize: '14px', color: isMyDebt ? 'var(--c-err)' : 'var(--c-ink)' }}>
                        {isMyDebt ? 'You' : displayName(tx.from)}
                      </span>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--c-ink4)" strokeWidth="2" strokeLinecap="round">
                        <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
                      </svg>
                      <span style={{ fontWeight: 600, fontSize: '14px', color: isOwedToMe ? 'var(--c-ok)' : 'var(--c-ink)' }}>
                        {isOwedToMe ? 'You' : displayName(tx.to)}
                      </span>
                    </div>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '17px', fontWeight: 500, color: isMyDebt ? 'var(--c-err)' : isOwedToMe ? 'var(--c-ok)' : 'var(--c-ink2)' }}>
                      {fmtEur(tx.amount_cents)}
                    </div>
                  </div>

                  {isMyDebt && (
                    <button
                      onClick={() => setSelectedTx(tx)}
                      style={{ background: 'var(--c-accent)', border: 'none', borderRadius: '100px', padding: '8px 16px', color: '#FFFFFF', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: "'Outfit', sans-serif", flexShrink: 0 }}
                    >
                      Settle
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="animate-fade-up" style={{ animationDelay: '0.05s', marginBottom: '28px', textAlign: 'center', padding: '36px 0', color: 'var(--c-ink4)' }}>
          <p style={{ fontSize: '15px', margin: '0 0 6px' }}>All settled up!</p>
          <p style={{ fontSize: '13px', margin: 0 }}>No outstanding debts from finished bags.</p>
        </div>
      )}

      {/* ── History Section ── */}
      {history.length > 0 && (
        <div className="animate-fade-up" style={{ animationDelay: '0.1s' }}>
          <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '11px', fontWeight: 600, color: 'var(--c-ink4)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '12px' }}>
            Settlement history
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {history.map(s => {
              const isMePaying = s.payer_id === userId
              const isMeReceiving = s.receiver_id === userId
              const isReversed = Boolean(s.reversed_at)
              return (
                <div
                  key={s.id}
                  style={{
                    background: isReversed ? 'var(--c-surface3)' : isMePaying || isMeReceiving ? `rgba(var(--c-accent-rgb), 0.05)` : 'var(--c-surface)',
                    border: isMePaying || isMeReceiving ? `1px solid rgba(var(--c-accent-rgb), 0.15)` : '1px solid var(--c-border)',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    opacity: isReversed ? 0.68 : 1,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', color: 'var(--c-ink2)', fontWeight: 500 }}>
                      {isMePaying ? 'You' : displayName(s.payer)}
                      {' → '}
                      {isMeReceiving ? 'You' : displayName(s.receiver)}
                    </div>
                    {s.note && (
                      <div style={{ fontSize: '12px', color: 'var(--c-ink4)', marginTop: '2px', fontStyle: 'italic' }}>
                        {s.note}
                      </div>
                    )}
                    {isReversed && (
                      <div style={{ fontSize: '11px', color: 'var(--c-err)', marginTop: '4px', fontWeight: 600 }}>
                        Reversed {s.reversal_note ? `· ${s.reversal_note}` : ''}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', fontWeight: 500, color: 'var(--c-ink2)' }}>
                      {fmtEur(s.amount_cents)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--c-ink4)', marginTop: '2px' }}>
                      {timeAgo(s.settled_at)}
                    </div>
                    {isMePaying && !isReversed && (
                      <button
                        onClick={() => reverseSettlement(s.id)}
                        style={{ marginTop: '6px', background: 'var(--c-surface2)', border: '1px solid var(--c-border)', borderRadius: '8px', padding: '4px 8px', color: 'var(--c-ink3)', fontSize: '11px', fontWeight: 600, cursor: 'pointer', fontFamily: "'Outfit', sans-serif" }}
                      >
                        Reverse
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Modal ── */}
      {selectedTx && (
        <SettleModal
          tx={selectedTx}
          onClose={() => setSelectedTx(null)}
          onSuccess={handleSuccess}
        />
      )}

      {/* ── Toast ── */}
      {toast && (
        <div className={`toast ${toast.type === 'ok' ? 'toast-success' : 'toast-error'} entering`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
