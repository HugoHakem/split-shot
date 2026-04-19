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
            color: star <= display ? '#E09020' : '#2D1B0A', fontSize: '16px', lineHeight: 1,
          }}
          tabIndex={interactive ? 0 : -1}
        >
          ★
        </button>
      ))}
    </div>
  )
}

function BeanCard({ bean, userId, onVote, onToggleActive }: {
  bean: BeanWithStats
  userId: string | null
  onVote: (beanId: string, rating: number) => Promise<void>
  onToggleActive?: (beanId: string, active: boolean) => void
}) {
  const priceEur = (bean.price_cents / 100).toFixed(2)
  const pricePerGram = bean.weight_grams > 0
    ? ((bean.price_cents / bean.weight_grams) / 100).toFixed(3)
    : '—'

  return (
    <div style={{
      background: '#160E08',
      border: bean.is_active ? '1px solid #2D1B0A' : '1px solid #1E1208',
      borderRadius: '14px',
      padding: '16px',
      opacity: bean.is_active ? 1 : 0.5,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ fontFamily: "'Fraunces', serif", fontSize: '17px', fontWeight: 600, color: '#F0DCC8', margin: 0, lineHeight: 1.3 }}>
            {bean.name}
          </h3>
          {(bean.roaster || bean.origin) && (
            <p style={{ fontSize: '12px', color: '#7A5A3A', margin: '3px 0 0', lineHeight: 1.4 }}>
              {[bean.roaster, bean.origin].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: '12px' }}>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '15px', fontWeight: 500, color: '#C47820' }}>
            €{priceEur}
          </div>
          <div style={{ fontSize: '11px', color: '#5A3A20', marginTop: '2px' }}>
            {bean.weight_grams}g · €{pricePerGram}/g
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <StarRating value={Math.round(bean.avg_rating)} interactive={false} />
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '12px', color: '#7A5A3A' }}>
              {bean.avg_rating > 0 ? bean.avg_rating.toFixed(1) : '—'}
              {bean.vote_count > 0 && (
                <span style={{ color: '#5A3A20' }}> ({bean.vote_count})</span>
              )}
            </span>
          </div>
          {userId && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: '#5A3A20' }}>Your vote:</span>
              <StarRating
                value={bean.user_vote ?? 0}
                interactive={true}
                onRate={r => onVote(bean.id, r)}
              />
            </div>
          )}
        </div>

        {bean.is_active ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(90,158,90,0.12)', border: '1px solid rgba(90,158,90,0.25)', borderRadius: '100px', padding: '4px 10px' }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#5A9E5A' }} />
            <span style={{ fontSize: '11px', fontWeight: 500, color: '#5A9E5A' }}>Active</span>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'rgba(66,38,16,0.3)', border: '1px solid #422610', borderRadius: '100px', padding: '4px 10px' }}>
            <span style={{ fontSize: '11px', color: '#5A3A20' }}>Finished</span>
          </div>
        )}
      </div>

      {bean.notes && (
        <p style={{ fontSize: '12px', color: '#5A3A20', marginTop: '10px', fontStyle: 'italic', lineHeight: 1.5, borderTop: '1px solid #2D1B0A', paddingTop: '10px' }}>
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

  // Add bean form state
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
      setBeans(prev => [{ ...bean, avg_rating: 0, vote_count: 0, user_vote: null }, ...prev])
      setForm({ name: '', roaster: '', origin: '', weight: '', price: '', notes: '' })
      setShowModal(false)
      showToast('Bean bag added!', 'ok')
    } catch { setFormError('Network error') }
    finally { setIsSubmitting(false) }
  }

  const displayed = filter === 'active' ? beans.filter(b => b.is_active) : beans

  const inputStyle: React.CSSProperties = {
    width: '100%', background: '#160E08', border: '1px solid #422610', borderRadius: '10px',
    padding: '12px 14px', color: '#F0DCC8', fontSize: '15px', outline: 'none',
    fontFamily: "'Outfit', sans-serif",
  }
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: '12px', fontWeight: 600, color: '#7A5A3A',
    letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '6px',
  }

  return (
    <div style={{ padding: '0 20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '28px', fontWeight: 600, color: '#F0DCC8', margin: 0 }}>
          Bean Library
        </h1>
        {userId && (
          <button
            onClick={() => setShowModal(true)}
            aria-label="Add new bean bag"
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', background: '#C47820',
              border: 'none', borderRadius: '100px', padding: '9px 16px',
              color: '#0A0705', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
              fontFamily: "'Outfit', sans-serif",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Add Bag
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        {(['active', 'all'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{
            padding: '7px 16px', borderRadius: '100px', border: 'none', cursor: 'pointer',
            fontFamily: "'Outfit', sans-serif", fontSize: '13px', fontWeight: 500,
            background: filter === f ? '#C47820' : '#160E08',
            color: filter === f ? '#0A0705' : '#7A5A3A',
            transition: 'all 120ms',
          }}>
            {f === 'active' ? 'Active' : 'All bags'}
          </button>
        ))}
      </div>

      {/* Bean cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {displayed.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px 0', color: '#5A3A20' }}>
            <p style={{ fontSize: '15px' }}>No beans found.</p>
            {userId && <p style={{ fontSize: '13px', marginTop: '6px' }}>Add the first bag above!</p>}
          </div>
        )}
        {displayed.map((bean, i) => (
          <div key={bean.id} className="animate-fade-up" style={{ animationDelay: `${i * 0.05}s` }}>
            <BeanCard
              bean={bean}
              userId={userId}
              onVote={handleVote}
              onToggleActive={(id, active) => setBeans(prev => prev.map(b => b.id === id ? { ...b, is_active: active } : b))}
            />
          </div>
        ))}
      </div>

      {/* Add Bean Modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setShowModal(false)} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-sheet">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 id="modal-title" style={{ fontFamily: "'Fraunces', serif", fontSize: '22px', fontWeight: 600, color: '#F0DCC8', margin: 0 }}>
                New Bean Bag
              </h2>
              <button onClick={() => setShowModal(false)} aria-label="Close" style={{ background: '#2D1B0A', border: '1px solid #422610', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', color: '#B89070', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
                <p role="alert" style={{ fontSize: '13px', color: '#E07070', background: 'rgba(200,64,64,0.1)', border: '1px solid rgba(200,64,64,0.25)', borderRadius: '8px', padding: '10px 12px', margin: 0 }}>
                  {formError}
                </p>
              )}
              <button type="submit" disabled={isSubmitting} style={{
                background: '#C47820', border: 'none', borderRadius: '12px', padding: '14px',
                color: '#0A0705', fontSize: '15px', fontWeight: 700, cursor: isSubmitting ? 'not-allowed' : 'pointer',
                fontFamily: "'Outfit', sans-serif", opacity: isSubmitting ? 0.6 : 1, marginTop: '4px',
              }}>
                {isSubmitting ? 'Adding…' : 'Add Bean Bag'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`toast ${toast.type === 'ok' ? 'toast-success' : 'toast-error'} entering`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
