import { useState, useCallback, useRef } from 'react'
import type { LogWithProfile } from '../types'

interface ActiveBean {
  id: string
  name: string
  roaster: string | null
  cups_logged: number
  cups_possible: number
}

interface Props {
  userId: string | null
  initialCount: number
  initialLogs: LogWithProfile[]
  userName: string | null
  activeBeans: ActiveBean[]
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 10) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function BeanPickerSheet({ beans, onSelect, onClose }: {
  beans: ActiveBean[]
  onSelect: (beanId: string | null) => void
  onClose: () => void
}) {
  return (
    <div
      className="modal-backdrop"
      onClick={e => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Select bean bag"
    >
      <div className="modal-sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: '20px', fontWeight: 600, color: 'var(--c-ink)', margin: 0 }}>
            Which beans?
          </h2>
          <button onClick={onClose} aria-label="Close" style={{ background: 'var(--c-surface3)', border: '1px solid var(--c-border)', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', color: 'var(--c-ink3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
          {beans.map(bean => {
            const remaining = Math.max(0, bean.cups_possible - bean.cups_logged)
            const pct = bean.cups_possible > 0 ? (bean.cups_logged / bean.cups_possible) * 100 : 0
            const isLow = pct >= 80
            return (
              <button
                key={bean.id}
                onClick={() => onSelect(bean.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  background: 'var(--c-surface)', border: '1px solid var(--c-border)',
                  borderRadius: '12px', padding: '12px 14px',
                  cursor: 'pointer', textAlign: 'left', width: '100%',
                  transition: 'border-color 120ms',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--c-ink)', fontFamily: "'Fraunces', serif" }}>
                      {bean.name}
                    </span>
                    {isLow && (
                      <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--c-accent)', background: `rgba(var(--c-accent-rgb),0.1)`, border: `1px solid rgba(var(--c-accent-rgb),0.25)`, borderRadius: '100px', padding: '1px 7px', flexShrink: 0 }}>
                        LOW
                      </span>
                    )}
                  </div>
                  {bean.roaster && (
                    <div style={{ fontSize: '12px', color: 'var(--c-ink3)', marginBottom: '6px' }}>{bean.roaster}</div>
                  )}
                  <div style={{ background: 'var(--c-surface3)', borderRadius: '100px', height: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: isLow ? 'var(--c-accent)' : 'var(--c-borderlt)', borderRadius: '100px', transition: 'width 0.4s ease' }} />
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '16px', fontWeight: 500, color: 'var(--c-accent)' }}>
                    ~{remaining}
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--c-ink4)' }}>cups left</div>
                </div>
              </button>
            )
          })}
        </div>

        <button
          onClick={() => onSelect(null)}
          style={{ width: '100%', background: 'none', border: `1px dashed var(--c-border)`, borderRadius: '10px', padding: '12px', color: 'var(--c-ink4)', fontSize: '13px', cursor: 'pointer', fontFamily: "'Outfit', sans-serif" }}
        >
          Skip — log without a bag
        </button>
      </div>
    </div>
  )
}

export default function CoffeeLogButton({ userId, initialCount, initialLogs, userName, activeBeans }: Props) {
  const [count, setCount] = useState(initialCount)
  const [logs, setLogs] = useState(initialLogs)
  const [isLogging, setIsLogging] = useState(false)
  const [showRipple, setShowRipple] = useState(false)
  const [btnSuccess, setBtnSuccess] = useState(false)
  const [showPicker, setShowPicker] = useState(false)
  const [isUndoing, setIsUndoing] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function showToast(msg: string, type: 'ok' | 'err') {
    setToast({ msg, type })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }

  const doLog = useCallback(async (beanId: string | null) => {
    setShowPicker(false)
    setIsLogging(true)
    setShowRipple(true)
    setTimeout(() => setShowRipple(false), 600)

    try {
      const res = await fetch('/api/coffee/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bean_bag_id: beanId }),
      })
      if (!res.ok) {
        const { error } = await res.json()
        showToast(error ?? 'Failed to log', 'err')
        return
      }
      const { log } = await res.json()
      setCount(c => c + 1)
      setBtnSuccess(true)
      setTimeout(() => setBtnSuccess(false), 700)
      setLogs(prev => [log, ...prev].slice(0, 20))
      showToast('Coffee logged', 'ok')
    } catch {
      showToast('Network error', 'err')
    } finally {
      setIsLogging(false)
    }
  }, [])

  const handleButtonPress = useCallback(() => {
    if (!userId || isLogging || activeBeans.length === 0) return
    if (activeBeans.length === 1) {
      doLog(activeBeans[0].id)
    } else {
      setShowPicker(true)
    }
  }, [userId, isLogging, activeBeans, doLog])

  const undoLastCoffee = useCallback(async () => {
    if (!userId || isUndoing || count <= 0) return
    setIsUndoing(true)
    try {
      const res = await fetch('/api/coffee/undo', { method: 'POST' })
      if (!res.ok) {
        const { error } = await res.json()
        showToast(error ?? 'Failed to undo', 'err')
        return
      }
      const { log } = await res.json()
      if (log?.id) setLogs(prev => prev.filter(item => item.id !== log.id))
      setCount(c => Math.max(0, c - 1))
      showToast('Last coffee undone', 'ok')
    } catch {
      showToast('Network error', 'err')
    } finally {
      setIsUndoing(false)
    }
  }, [userId, isUndoing, count])

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 20px' }}>
      {/* Greeting */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }} className="animate-fade-up">
        <p style={{ fontFamily: "'Outfit', sans-serif", fontSize: '13px', color: 'var(--c-ink3)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '4px' }}>
          {today}
        </p>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '26px', fontWeight: 600, color: 'var(--c-ink)', lineHeight: 1.2, margin: 0 }}>
          {getGreeting()}{userName ? `, ${userName.split(' ')[0]}` : ''}
        </h1>
      </div>

      {/* Big coffee button */}
      <div style={{ position: 'relative', marginBottom: '20px', animationDelay: '0.1s' }} className="animate-scale-in">
        {!userId && (
          <div style={{
            position: 'absolute', inset: 0, borderRadius: '50%', zIndex: 2,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(var(--c-ink-rgb),0.4)', backdropFilter: 'blur(2px)',
          }}>
            <a href="/auth/signin" style={{
              fontSize: '12px', fontWeight: 600, color: 'var(--c-accent)',
              textDecoration: 'none', letterSpacing: '0.05em', textTransform: 'uppercase',
            }}>Sign in to log</a>
          </div>
        )}
        <button
          className={`coffee-btn ${btnSuccess ? 'success' : ''}`}
          onClick={handleButtonPress}
          disabled={!userId || isLogging || activeBeans.length === 0}
          aria-label="Log a coffee"
          style={{ opacity: !userId || activeBeans.length === 0 ? 0.5 : 1 }}
        >
          {showRipple && <div className="ripple-el" />}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="var(--c-accent)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 8h1a4 4 0 0 1 0 8h-1"/>
              <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8z"/>
              <line x1="6" y1="2" x2="6" y2="4"/>
              <line x1="10" y1="2" x2="10" y2="4"/>
              <line x1="14" y1="2" x2="14" y2="4"/>
            </svg>
          </div>
        </button>
      </div>

      {/* Cup counter */}
      <div style={{ textAlign: 'center', marginBottom: '36px', animationDelay: '0.15s' }} className="animate-fade-up">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', justifyContent: 'center' }}>
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '48px', fontWeight: 500, color: 'var(--c-accent)', lineHeight: 1 }}>
            {count}
          </span>
          <span style={{ fontFamily: "'Outfit', sans-serif", fontSize: '16px', color: 'var(--c-ink3)' }}>
            {count === 1 ? 'cup' : 'cups'} today
          </span>
        </div>
        {userId && (
          <p style={{ fontSize: '12px', color: 'var(--c-ink4)', marginTop: '6px', fontFamily: "'Outfit', sans-serif" }}>
            {activeBeans.length === 0
              ? 'No active bags — add beans first'
              : activeBeans.length > 1
                ? 'Tap to choose beans & log'
                : 'Tap to log another'}
          </p>
        )}
        {userId && count > 0 && (
          <button
            onClick={undoLastCoffee}
            disabled={isUndoing}
            style={{ marginTop: '10px', background: 'var(--c-surface2)', border: '1px solid var(--c-border)', borderRadius: '100px', padding: '7px 14px', color: 'var(--c-ink3)', fontSize: '12px', fontWeight: 600, cursor: isUndoing ? 'not-allowed' : 'pointer', fontFamily: "'Outfit', sans-serif", opacity: isUndoing ? 0.6 : 1 }}
          >
            {isUndoing ? 'Undoing…' : 'Undo last'}
          </button>
        )}
      </div>

      {/* Activity feed */}
      {logs.length > 0 && (
        <div style={{ width: '100%', maxWidth: '420px' }}>
          <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '11px', fontWeight: 600, color: 'var(--c-ink4)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '12px' }}>
            Today's activity
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {logs.map((log, i) => {
              const p = log.profiles
              const name = p?.full_name ?? p?.username ?? 'Someone'
              const isMe = log.user_id === userId
              return (
                <div
                  key={log.id}
                  className="animate-fade-up"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '10px 12px', borderRadius: '10px',
                    background: isMe ? `rgba(var(--c-accent-rgb),0.07)` : 'var(--c-surface)',
                    border: isMe ? `1px solid rgba(var(--c-accent-rgb),0.2)` : '1px solid var(--c-border)',
                    animationDelay: `${i * 0.05}s`,
                  }}
                >
                  {p?.avatar_url ? (
                    <img src={p.avatar_url} alt={name} width={28} height={28}
                      style={{ borderRadius: '50%', border: '1.5px solid var(--c-border)', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--c-surface3)', border: '1.5px solid var(--c-border)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--c-accent)', fontFamily: "'IBM Plex Mono', monospace", textTransform: 'uppercase' }}>
                        {name.slice(0, 2)}
                      </span>
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: '14px', fontWeight: 500, color: isMe ? 'var(--c-accent)' : 'var(--c-ink2)' }}>
                      {isMe ? 'You' : name}
                    </span>
                    <span style={{ fontSize: '13px', color: 'var(--c-ink4)' }}> had a coffee</span>
                  </div>
                  <time style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: 'var(--c-ink4)', flexShrink: 0 }}>
                    {timeAgo(log.logged_at)}
                  </time>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {logs.length === 0 && userId && (
        <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--c-ink4)' }}>
          <p style={{ fontSize: '14px' }}>No coffees logged today yet.</p>
          <p style={{ fontSize: '13px', marginTop: '4px' }}>Be the first! ↑</p>
        </div>
      )}

      {showPicker && (
        <BeanPickerSheet
          beans={activeBeans}
          onSelect={doLog}
          onClose={() => setShowPicker(false)}
        />
      )}

      {toast && (
        <div className={`toast ${toast.type === 'ok' ? 'toast-success' : 'toast-error'} entering`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
