import { useState, useCallback, useRef } from 'react'
import type { LogWithProfile } from '../types'

interface Props {
  userId: string | null
  initialCount: number
  initialLogs: LogWithProfile[]
  userName: string | null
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

export default function CoffeeLogButton({ userId, initialCount, initialLogs, userName }: Props) {
  const [count, setCount] = useState(initialCount)
  const [logs, setLogs] = useState(initialLogs)
  const [isLogging, setIsLogging] = useState(false)
  const [showRipple, setShowRipple] = useState(false)
  const [btnSuccess, setBtnSuccess] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function showToast(msg: string, type: 'ok' | 'err') {
    setToast({ msg, type })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }

  const handleLog = useCallback(async () => {
    if (!userId || isLogging) return
    setIsLogging(true)
    setShowRipple(true)
    setTimeout(() => setShowRipple(false), 600)

    try {
      const res = await fetch('/api/coffee/log', { method: 'POST' })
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
      showToast('Coffee logged ☕', 'ok')
    } catch {
      showToast('Network error', 'err')
    } finally {
      setIsLogging(false)
    }
  }, [userId, isLogging])

  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 20px' }}>
      {/* Greeting */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }} className="animate-fade-up">
        <p style={{ fontFamily: "'Outfit', sans-serif", fontSize: '13px', color: '#7A5A3A', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '4px' }}>
          {today}
        </p>
        <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: '26px', fontWeight: 600, color: '#F0DCC8', lineHeight: 1.2, margin: 0 }}>
          {getGreeting()}{userName ? `, ${userName.split(' ')[0]}` : ''}
        </h1>
      </div>

      {/* Big coffee button */}
      <div style={{ position: 'relative', marginBottom: '20px', animationDelay: '0.1s' }} className="animate-scale-in">
        {!userId && (
          <div style={{
            position: 'absolute', inset: 0, borderRadius: '50%', zIndex: 2,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(10,7,5,0.7)', backdropFilter: 'blur(2px)',
          }}>
            <a href="/auth/signin" style={{
              fontSize: '12px', fontWeight: 600, color: '#C47820',
              textDecoration: 'none', letterSpacing: '0.05em', textTransform: 'uppercase',
            }}>Sign in to log</a>
          </div>
        )}
        <button
          className={`coffee-btn ${btnSuccess ? 'success' : ''}`}
          onClick={handleLog}
          disabled={!userId || isLogging}
          aria-label="Log a coffee"
          style={{ opacity: !userId ? 0.5 : 1 }}
        >
          {showRipple && <div className="ripple-el" />}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#C47820" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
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
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '48px', fontWeight: 500, color: '#C47820', lineHeight: 1 }}>
            {count}
          </span>
          <span style={{ fontFamily: "'Outfit', sans-serif", fontSize: '16px', color: '#7A5A3A' }}>
            {count === 1 ? 'cup' : 'cups'} today
          </span>
        </div>
        {userId && (
          <p style={{ fontSize: '12px', color: '#5A3A20', marginTop: '6px', fontFamily: "'Outfit', sans-serif" }}>
            Tap to log another
          </p>
        )}
      </div>

      {/* Activity feed */}
      {logs.length > 0 && (
        <div style={{ width: '100%', maxWidth: '420px' }}>
          <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '11px', fontWeight: 600, color: '#5A3A20', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '12px' }}>
            Today's activity
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {logs.map((log, i) => {
              const p = log.profiles
              const name = p?.username ?? 'Someone'
              const isMe = log.user_id === userId
              return (
                <div
                  key={log.id}
                  className="animate-fade-up"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '10px 12px', borderRadius: '10px',
                    background: isMe ? 'rgba(196,120,32,0.07)' : '#160E08',
                    border: isMe ? '1px solid rgba(196,120,32,0.2)' : '1px solid #2D1B0A',
                    animationDelay: `${i * 0.05}s`,
                  }}
                >
                  {p?.avatar_url ? (
                    <img src={p.avatar_url} alt={name} width={28} height={28}
                      style={{ borderRadius: '50%', border: '1.5px solid #422610', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#2D1B0A', border: '1.5px solid #422610', flexShrink: 0 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: '14px', fontWeight: 500, color: isMe ? '#C47820' : '#B89070' }}>
                      {isMe ? 'You' : name}
                    </span>
                    <span style={{ fontSize: '13px', color: '#5A3A20' }}> had a coffee</span>
                  </div>
                  <time style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#5A3A20', flexShrink: 0 }}>
                    {timeAgo(log.logged_at)}
                  </time>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {logs.length === 0 && userId && (
        <div style={{ textAlign: 'center', padding: '32px 0', color: '#5A3A20' }}>
          <p style={{ fontSize: '14px' }}>No coffees logged today yet.</p>
          <p style={{ fontSize: '13px', marginTop: '4px' }}>Be the first! ↑</p>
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
