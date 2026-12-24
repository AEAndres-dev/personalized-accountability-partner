const DEFAULT_FLOORS = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 90 }

export function evaluateLighthouse(lhr, floors = DEFAULT_FLOORS) {
  const categories = lhr?.categories ?? {}
  const missing = Object.keys(floors).filter((key) => !categories[key])
  const scores = {}
  const failures = []

  for (const [key, floor] of Object.entries(floors)) {
    const score = Math.round((categories[key]?.score ?? 0) * 100)
    scores[key] = score
    if (score < floor) failures.push(`${key} ${score} < ${floor}`)
  }

  return {
    ok: missing.length === 0 && failures.length === 0,
    missing,
    failures,
    scores
  }
}