import { useEffect, useState } from 'react'

// Minimal shell (T-01). Feature widgets land in T-03..T-09.
// Clock (T-03), Top-3 (T-02/T-08) are placeholders until their tasks ship.

function ClockPlaceholder() {
  const [now, setNow] = useState(() => new Date())
  // placeholder tick — real clock service lands in T-03 with visibilitychange resync
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <section style={{ background: 'var(--bg-surface)', padding: 24, borderRadius: 14, border: '1px solid var(--border-subtle)' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: '0.875rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Live Clock</h2>
      <div className="clock-display" style={{ fontSize: '3rem', fontVariantNumeric: 'tabular-nums', margin: 0 }}>
        {now.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </div>
      <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        {now.toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
      </div>
    </section>
  )
}

function Top3Placeholder() {
  return (
    <section style={{ background: 'var(--bg-surface)', padding: 24, borderRadius: 14, border: '1px solid var(--border-subtle)' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: '0.875rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Daily Top-3</h2>
      <p style={{ margin: 0, color: 'var(--text-muted)' }}>No tasks yet. Add your top 3 (T-02/T-08).</p>
    </section>
  )
}

export default function App() {
  return (
    <main style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Personalized Accountability Partner</h1>
        <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.875rem' }}>Local-first PWA — scaffold baseline (T-01)</p>
      </header>
      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <ClockPlaceholder />
        <Top3Placeholder />
      </div>
    </main>
  )
}
