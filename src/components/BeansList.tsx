import { useState, useCallback } from 'react'
import type { BeanWithStats } from '../types'

interface Props {
  userId: string | null
  initialBeans: BeanWithStats[]
}

function StarRating({ value, interactive, onRate }: { value: number; interactive: boolean; onRate?: (r: number) => void }) {
  const [hovered, setHovered] = useState(0)
  const display = hovered || value

  return (
    <div style={{ display: 'flex', gap: '3px' }} role={interactive ? 'radiogroup' : 'presentation'} aria-label={interactive ? 'Rate this bean' : undefined}>
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          className="star-btn"
          onClick={() => onRate?.(star)}
          onMouseEnter={() => interactive && setHovered(star)}
          onMouseLeave={() => interactive && setHovered(0)}
          aria-label={`${star} star${star !== 1 ? 's' : ''}`}
          style={{
            background: 'none', border: 'none', padding: '2px', cursor: interactive ? 'pointer' : 'default',
            color: star <= display ? 'var(--c-accent)' : 'var(--c-border)', fontSize: '16px', lineHeight: 1,
          }}
          tabIndex={interactive ? 0 : -1}
        >
          ★
        </button>
      ))}
    </div>
  )
}

function BeanCard({ bean, userId, onVote, onFinish }: {
  bean: BeanWithStats
  userId: string | null
  onVote: (beanId: string, rating: number) => Promise<void>
  onFinish: (beanId: string) => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)

  const priceEur = (bean.price_cents / 100).toFixed(2)
  const costPerCup = bean.cups_possible > 0
    ? ((bean.price_cents / bean.cups_possible) / 100).toFixed(2)
    : '—'
  const remaining = Math.max(0, bean.cups_possible - bean.cups_logged)
  const pct = bean.cups_possible > 0 ? Math.min(100, (bean.cups_logged / bean.cups_possible) * 100) : 0
  const isLow = bean.is_active && pct >= 75

  async function handleFinish() {
    if (!confirming) { setConfirming(true); return }
    setIsFinishing(true)
    await onFinish(bean.id)
    setIsFinishing(false)
    setConfirming(false)
  }

  return (
    <div style={{
      background: 'var(--c-surface)',
      border: '1px solid var(--c-border)',
      borderRadius: '14px',
      padding: '16px',
      opacity: bean.is_active ? 1 : 0.6,
      boxShadow: bean.is_active ? `0 1px 4px rgba(var(--c-ink-rgb),0.05)` : 'none',
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <h3 style={{ fontFamily: "'Fraunces', serif", fontSize: '17px', fontWeight: 600, color: 'var(--c-ink)', margin: 0, lineHeight: 1.3 }}>
              {bean.name}
            </h3>
            {isLow && (
              <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--c-accent)', background: `rgba(var(--c-accent-rgb),0.1)`, border: `1px solid rgba(var(--c-accent-rgb),0.3)`, borderRadius: '100px', padding: '1px 7px', whiteSpace: 'nowrap' }}>
                Running low
              </span>
            )}
          </div>
          {(bean.roaster || bean.origin) && (
            <p style={{ fontSize: '12px', color: 'var(--c-ink3)', margin: '3px 0 0', lineHeight: 1.4 }}>
              {[bean.roaster, bean.origin].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '12px' }}>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '15px', fontWeight: 500, color: 'var(--c-accent)' }}>
            €{priceEur}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--c-ink4)', marginTop: '2px' }}>
            ~€{costPerCup}/cup
          </div>
        </div>
      </div>

      {/* Remaining heuristic (active bags only) */}
      {bean.is_active && bean.cups_possible > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
            <span style={{ fontSize: '12px', color: 'var(--c-ink3)' }}>
              ~{remaining} cups remaining
            </span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: 'var(--c-ink4)' }}>
              {bean.cups_logged}/{bean.cups_possible}
            </span>
          </div>
          <div style={{ background: 'var(--c-surface3)', borderRadius: '100px', height: '5px', overflow: 'hidden' }}>
            <div style={{
              height: '100%',
              width: `${pct}%`,
              background: isLow
                ? `linear-gradient(90deg, var(--c-accent), var(--c-accentbr))`
                : `linear-gradient(90deg, var(--c-borderlt), var(--c-borderlt))`,
              borderRadius: '100px',
              transition: 'width 0.5s cubic-bezier(0.22,1,0.36,1)',
            }} />
          </div>
        </div>
      )}

      {/* Ratings row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <StarRating value={Math.round(bean.avg_rating)} interactive={false} />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: 'var(--c-ink3)' }}>
              {bean.avg_rating > 0 ? bean.avg_rating.toFixed(1) : '—'}
              {bean.vote_count > 0 && (
                <span style={{ color: 'var(--c-ink4)' }}> ({bean.vote_count})</span>
              )}
            </span>
          </div>
          {userId && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: 'var(--c-ink4)' }}>Your vote:</span>
              <StarRating value={bean.user_vote ?? 0} interactive={true} onRate={r => onVote(bean.id, r)} />
            </div>
          )}
        </div>

        {/* Status / finish button */}
        {bean.is_active ? (
          userId ? (
            <button
              onClick={handleFinish}
              disabled={isFinishing}
              style={{
                fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                background: confirming ? `rgba(var(--c-err-rgb),0.08)` : 'var(--c-surface3)',
                color: confirming ? 'var(--c-err)' : 'var(--c-ink3)',
                border: confirming ? `1px solid rgba(var(--c-err-rgb),0.25)` : '1px solid var(--c-border)',
                borderRadius: '100px', padding: '5px 12px',
                transition: 'all 120ms', fontFamily: "'Outfit', sans-serif",
              }}
            >
              {isFinishing ? 'Marking…' : confirming ? 'Confirm finish?' : 'Mark finished'}
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: `rgba(var(--c-ok-rgb),0.08)`, border: `1px solid rgba(var(--c-ok-rgb),0.2)`, borderRadius: '100px', padding: '4px 10px' }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--c-ok)' }} />
              <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--c-ok)' }}>Active</span>
            </div>
          )
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--c-surface3)', border: '1px solid var(--c-border)', borderRadius: '100px', padding: '4px 10px' }}>
            <span style={{ fontSize: '11px', color: 'var(--c-ink4)' }}>Finished</span>
          </div>
        )}
      </div>

      {bean.notes && (
        <p style={{ fontSize: '12px', color: 'var(--c-ink3)', marginTop: '10px', fontStyle: 'italic', lineHeight: 1.5, borderTop: '1px solid var(--c-border)', paddingTop: '10px' }}>
          "{bean.notes}"
        </p>
      )}
    </div>
  )
}

export default function BeansList({ userId, initialBeans }: Props) {
  const [beans, setBeans] = useState(initialBeans)
  const [showModal, setShowModal] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null)
  const [filter, setFilter] = useState<'active' | 'all'>('active')

  const [form, setForm] = useState({ name: '', roaster: '', origin: '', weight: '', price: '', notes: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  function showToast(msg: string, type: 'ok' | 'err') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 2800)
  }

  const handleVote = useCallback(async (beanId: string, rating: number) => {
    if (!userId) return
    try {
      const res = await fetch('/api/beans/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bean_bag_id: beanId, rating }),
      })
      if (!res.ok) { showToast('Vote failed', 'err'); return }
      setBeans(prev => prev.map(b => {
        if (b.id !== beanId) return b
        const hadVote = b.user_vote !== null
        const oldSum = b.avg_rating * b.vote_count
        const newCount = hadVote ? b.vote_count : b.vote_count + 1
        const newSum = hadVote ? oldSum - (b.user_vote ?? 0) + rating : oldSum + rating
        return { ...b, user_vote: rating, vote_count: newCount, avg_rating: newCount > 0 ? newSum / newCount : 0 }
      }))
      showToast('Vote saved', 'ok')
    } catch { showToast('Network error', 'err') }
  }, [userId])

  const handleFinish = useCallback(async (beanId: string) => {
    try {
      const res = await fetch('/api/beans/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bean_bag_id: beanId }),
      })
      if (!res.ok) { showToast('Failed to mark finished', 'err'); return }
      setBeans(prev => prev.map(b => b.id === beanId ? { ...b, is_active: false } : b))
      showToast('Bag marked as finished', 'ok')
    } catch { showToast('Network error', 'err') }
  }, [])

  async function handleAddBean(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)
    if (!form.name.trim()) { setFormError('Name is required'); return }
    const weight = parseInt(form.weight)
    const price = Math.round(parseFloat(form.price) * 100)
    if (isNaN(weight) || weight <= 0) { setFormError('Enter a valid weight'); return }
    if (isNaN(price) || price <= 0) { setFormError('Enter a valid price'); return }

    setIsSubmitting(true)
    try {
      const res = await fetch('/api/beans/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name.trim(), roaster: form.roaster.trim() || null, origin: form.origin.trim() || null, weight_grams: weight, price_cents: price, notes: form.notes.trim() || null }),
      })
      if (!res.ok) { const { error } = await res.json(); setFormError(error ?? 'Failed'); return }
      const { bean } = await res.json()
      const cupsPossible = Math.floor(weight / 9)
      setBeans(prev => [{ ...bean, avg_rating: 0, vote_count: 0, user_vote: null, cups_logged: 0, cups_possible: cupsPossible }, ...prev])
      setForm({ name: '', roaster: '', origin: '', weight: '', price: '', notes: '' })
      setShowModal(false)
      showToast('Bean bag added!', 'ok')
    } catch { setFormError('Network error') }
    finally { setIsSubmitting(false) }
  }

  const displayed = filter === 'active' ? beans.filter(b => b.is_active) : beans

  const inputStyle: React.CSSProperties = {
    width: '100%', background: 'var(--c-surface2)', border: '1px solid var(--c-border)', borderRadius: '10px',
    padding: '12px 14px', color: 'var(--c-ink)', fontSize: '15px', outline: 'none',
    fontFamily: "'Outfit', sans-serif",
  }
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--c-ink3)',
    letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '6px',
  }

  return (
    <div style={{ padding: '0 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '28px', fontWeight: 600, color: 'var(--c-ink)', margin: 0 }}>
          Bean Library
        </h1>
        {userId && (
          <button onClick={() => setShowModal(true)} aria-label="Add new bean bag" style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--c-accent)', border: 'none', borderRadius: '100px', padding: '9px 16px', color: '#FFFFFF', fontSize: '13px', fontWeight: 700, cursor: 'pointer', fontFamily: "'Outfit', sans-serif" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Add Bag
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        {(['active', 'all'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{ padding: '7px 16px', borderRadius: '100px', border: 'none', cursor: 'pointer', fontFamily: "'Outfit', sans-serif", fontSize: '13px', fontWeight: 500, background: filter === f ? 'var(--c-accent)' : 'var(--c-surface3)', color: filter === f ? '#FFFFFF' : 'var(--c-ink3)', transition: 'all 120ms' }}>
            {f === 'active' ? 'Active' : 'All bags'}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {displayed.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--c-ink4)' }}>
            <p style={{ fontSize: '15px' }}>No beans found.</p>
            {userId && <p style={{ fontSize: '13px', marginTop: '6px' }}>Add the first bag above!</p>}
          </div>
        )}
        {displayed.map((bean, i) => (
          <div key={bean.id} className="animate-fade-up" style={{ animationDelay: `${i * 0.05}s` }}>
            <BeanCard bean={bean} userId={userId} onVote={handleVote} onFinish={handleFinish} />
          </div>
        ))}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setShowModal(false)} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-sheet">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 id="modal-title" style={{ fontFamily: "'Fraunces', serif", fontSize: '22px', fontWeight: 600, color: 'var(--c-ink)', margin: 0 }}>
                New Bean Bag
              </h2>
              <button onClick={() => setShowModal(false)} aria-label="Close" style={{ background: 'var(--c-surface3)', border: '1px solid var(--c-border)', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', color: 'var(--c-ink3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <form onSubmit={handleAddBean} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label htmlFor="bean-name" style={labelStyle}>Name *</label>
                <input id="bean-name" type="text" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ethiopian Yirgacheffe" required style={inputStyle} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label htmlFor="bean-roaster" style={labelStyle}>Roaster</label>
                  <input id="bean-roaster" type="text" value={form.roaster} onChange={e => setForm(f => ({ ...f, roaster: e.target.value }))} placeholder="La Cabra" style={inputStyle} />
                </div>
                <div>
                  <label htmlFor="bean-origin" style={labelStyle}>Origin</label>
                  <input id="bean-origin" type="text" value={form.origin} onChange={e => setForm(f => ({ ...f, origin: e.target.value }))} placeholder="Ethiopia" style={inputStyle} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label htmlFor="bean-weight" style={labelStyle}>Weight (g) *</label>
                  <input id="bean-weight" type="number" inputMode="numeric" value={form.weight} onChange={e => setForm(f => ({ ...f, weight: e.target.value }))} placeholder="250" min="1" required style={inputStyle} />
                </div>
                <div>
                  <label htmlFor="bean-price" style={labelStyle}>Price (€) *</label>
                  <input id="bean-price" type="number" inputMode="decimal" step="0.01" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} placeholder="18.50" min="0.01" required style={inputStyle} />
                </div>
              </div>
              <div>
                <label htmlFor="bean-notes" style={labelStyle}>Tasting notes</label>
                <input id="bean-notes" type="text" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Blueberry, jasmine, brown sugar" style={inputStyle} />
              </div>
              {formError && (
                <p role="alert" style={{ fontSize: '13px', color: 'var(--c-err)', background: `rgba(var(--c-err-rgb),0.07)`, border: `1px solid rgba(var(--c-err-rgb),0.2)`, borderRadius: '8px', padding: '10px 12px', margin: 0 }}>
                  {formError}
                </p>
              )}
              <button type="submit" disabled={isSubmitting} style={{ background: 'var(--c-accent)', border: 'none', borderRadius: '12px', padding: '14px', color: '#FFFFFF', fontSize: '15px', fontWeight: 700, cursor: isSubmitting ? 'not-allowed' : 'pointer', fontFamily: "'Outfit', sans-serif", opacity: isSubmitting ? 0.6 : 1, marginTop: '4px' }}>
                {isSubmitting ? 'Adding…' : 'Add Bean Bag'}
              </button>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.type === 'ok' ? 'toast-success' : 'toast-error'} entering`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
