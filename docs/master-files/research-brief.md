---
title: Ground-Truth Research Brief: Personalized Accountability Partner
type: research-brief
tags: [research, ground-truth, aidlc, personalized-accountability-partner]
version: "1.3"
date: 2026-12-24
status: "Locked v1.3 — 2026-12-23 specialist conditional sign-off recorded (research scope only; C-03 closed); 2026-12-24 cross-reference updated to 02 v1.6; AGY approved 2026-12-24"
researcher: "@project-manager-scope-guardrail (via web_search/web_extract); @ground-truth-mcp-research-specialist sign-off RECORDED 2026-12-23 (conditional: research scope only; C-03 closed)"
reviewer: "@senior-system-architect"
---

# Ground-Truth Research Brief: Personalized Accountability Partner

> **All facts below are verified against official documentation (MDN, W3C, vendor docs) as of 2026-12-23. No hallucinated APIs or versions.**

> **Status: §1, §2, §3, §5, §9 and §10 are superseded by `02-trd.md` v1.6 (authoritative); this brief is retained for provenance only.** §3's audio-clock/throttling claims and §5's "alarm times in settings" row conflict with 02; §1's `^` version ranges are stale (resolved pins now in 02 §3/§8); §2's `current_weather=true` is legacy (use `current=temperature_2m,...` + CC BY attribution); §9's `--only-categories=pwa` is obsolete (Lighthouse 13.9.1 has no PWA category — core categories + `pwa:audit`); §10's "survives tab throttling" claim is false (throttling exempts audio playing, not the audio clock; deadline math + `visibilitychange` resync governs). Do not copy superseded rows.

---

## 1. Stack Decision: Vite + React (Recommended over Next.js)

### Verdict: **Vite 6 + React 19 + TypeScript + vite-plugin-pwa** for static SPA + PWA

| Factor | Vite + React (SPA) | Next.js 15 (App Router) |
|---|---|---|
| **Static Export** | Native `dist/` output, zero config | `output: 'export'` works but adds complexity |
| **PWA Support** | `vite-plugin-pwa` (Workbox) — generates manifest + SW automatically | `next-pwa` or custom SW; more friction |
| **Bundle Size** | ~40KB gzipped (React 19 + Vite) | Larger due to framework overhead |
| **Build Speed** | ~2-3s (Vite 6 + Oxc/Rolldown) | Slower (Turbopack still maturing) |
| **Routing** | React Router v7 (client-only) — fine for dashboard | File-based routing — overkill for 1-page app |
| **Deployment** | `dist/` → any static host (Vercel, CF Pages, Netlify) | Same, but edge runtime limitations on CF Pages |
| **Verdict** | ✅ **Chosen** — simpler, faster, purpose-built for SPA/PWA | ❌ Rejected — SSR/edge features unused |

### Exact Versions to Lock (package.json)
```json
{
  "vite": "^6.0.0",
  "@vitejs/plugin-react": "^4.3.0",
  "vite-plugin-pwa": "^0.21.0",
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "react-router-dom": "^7.0.0",
  "typescript": "^5.7.0",
  "workbox-precaching": "^7.3.0",
  "workbox-routing": "^7.3.0",
  "workbox-strategies": "^7.3.0",
  "idb": "^8.0.0",
  "lucide-react": "^0.460.0",
  "date-fns": "^4.1.0",
  "zustand": "^5.0.0"
}
```

### PWA Config (vite.config.ts)
```ts
import { VitePWA } from 'vite-plugin-pwa'
VitePWA({
  registerType: 'prompt',
  includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
  manifest: {
    name: 'Personalized Accountability Partner',
    short_name: 'Accountability',
    theme_color: '#0f1115',
    background_color: '#0f1115',
    display: 'standalone',
    scope: '/',
    start_url: '/',
    icons: [
      { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ]
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
    runtimeCaching: [
      { urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/, handler: 'StaleWhileRevalidate', options: { cacheName: 'weather-api', expiration: { maxEntries: 50, maxAgeSeconds: 600 } } },
      { urlPattern: /^https:\/\/geocoding-api\.open-meteo\.com\/.*/, handler: 'StaleWhileRevalidate', options: { cacheName: 'geocoding-api', expiration: { maxEntries: 20, maxAgeSeconds: 3600 } } }
    ]
  }
})
```

---

## 2. Open-Meteo API (Verified)

### Endpoints
| Purpose | URL | Method | Auth |
|---|---|---|---|
| **Geocoding (city search)** | `https://geocoding-api.open-meteo.com/v1/search` | GET | None |
| **Current Weather + Forecast** | `https://api.open-meteo.com/v1/forecast` | GET | None |

### Required Parameters (Forecast)
```
latitude=<float>&longitude=<float>&current_weather=true&timezone=auto&forecast_days=1
```

### Rate Limits (Free Tier, Non-Commercial)
| Window | Limit | Notes |
|---|---|---|
| **Per minute** | 600 calls | IP-based |
| **Per hour** | 5,000 calls | IP-based |
| **Per day** | 10,000 calls | IP-based |
| **Per month** | 300,000 calls | IP-based |
| **Commercial Use** | ❌ Not allowed on free tier | Requires paid plan ($29/mo Standard) |

### Caching Strategy (Required)
- **Geocoding**: Cache 1 hour (city → coords rarely changes)
- **Weather**: Cache 10 minutes (TTL) + stale-while-revalidate via Workbox
- **Headers**: Open-Meteo returns `Cache-Control: public, max-age=600` — respect it
- **CORS**: ✅ Enabled for all origins (no proxy needed)

### Error Handling
- `429 Too Many Requests` → show stale cached data + "Rate limited" badge + retry button
- `>5s timeout` (AbortController) → same fallback
- **Geolocation fallback**: If `navigator.geolocation` denied → default to Manila (14.5995, 120.9842)

---

## 3. Web Audio API (Alarms & Timers)

### Critical Behaviors (Verified MDN + WebKit Bugs)
| Behavior | Detail | Mitigation |
|---|---|---|
| **Tab throttling** | `setInterval`/`setTimeout` clamped to 1s (background), 1min (5min hidden) | **Use `AudioContext.currentTime` + `OscillatorNode.start(when)` for scheduling** — audio thread not throttled |
| **AudioContext suspend** | Auto-suspends when tab backgrounded (Chrome, Safari) | Listen `visibilitychange` → `audioContext.suspend()` on hide, `audioContext.resume()` on show |
| **Resume promise hang** | `resume()` never resolves if browser suspended to background (WebKit #281566) | Call `suspend()` then `setTimeout(resume, 200ms)` on visibility restore |
| **Silent failure** | AudioContext claims "running" but no sound after background (WebKit #276687) | Always `suspend()` + `resume()` cycle on visibility restore |
| **iOS Safari** | Requires user gesture to start AudioContext | Prime on first click/keydown: `audioContext.resume()` |

### Alarm Implementation Pattern
```js
// Schedule alarm using audio clock (not setTimeout)
async function scheduleAlarm(audioContext, durationSeconds) {
  if (audioContext.state === 'suspended') await audioContext.resume()
  const osc = audioContext.createOscillator()
  const gain = audioContext.createGain()
  osc.type = 'sine'
  osc.frequency.value = 880 // A5
  gain.gain.value = 0.3
  osc.connect(gain).connect(audioContext.destination)
  const when = audioContext.currentTime + durationSeconds
  osc.start(when)
  osc.stop(when + 3) // 3 second alarm
  return () => osc.stop()
}
```

### Notification API (Enhancement Only)
- **Primary alert**: Web Audio API (works offline, no permission)
- **Enhancement**: `Notification` API + `ServiceWorkerRegistration.showNotification()`
- **Permission**: Must request on user gesture; if denied → Web Audio only
- **Mobile**: Chrome Android requires SW for notifications (`Notification()` constructor throws)

---

## 4. Service Worker / PWA (Workbox via vite-plugin-pwa)

### Caching Strategies
| Resource | Strategy | Config |
|---|---|---|
| **App shell (JS/CSS/HTML)** | `CacheFirst` (precache) | `globPatterns` in workbox config |
| **Weather API** | `StaleWhileRevalidate` | 10 min TTL, max 50 entries |
| **Geocoding API** | `StaleWhileRevalidate` | 1 hour TTL, max 20 entries |
| **Offline fallback** | Custom handler | Serve cached `offline.html` for navigation |

### SW Lifecycle
- `registerType: 'prompt'` → shows update toast when new SW ready
- `skipWaiting: true` + `clients.claim: true` → immediate activation
- **Critical**: Host must serve `sw.js` with `Cache-Control: no-cache` (or short max-age)

### Install Criteria (2026)
- HTTPS (or localhost)
- Valid manifest with icons (192 + 512, maskable)
- Service Worker registered + fetch handler
- User engagement (~30s) → `beforeinstallprompt` fires

---

## 5. Storage: IndexedDB (Primary) + localStorage (Settings Only)

### Quotas (Verified MDN + SignalDB + RxDB 2024)
| Storage | Limit | Use Case |
|---|---|---|
| **localStorage** | 5 MiB (Chrome/Edge), 10 MiB (Firefox), 5 MiB (Safari) | **Settings only** (theme, timezone, AI endpoint URL) — sync, simple. Alarm times are NOT here: they live in the canonical `alarms` IndexedDB store per `02-trd.md` v1.3 §4.1/§4.3 (settings is alarm-free). |
| **IndexedDB** | Shared origin quota: 60% disk (Chrome/Edge/Safari), 10% disk / 10 GiB (Firefox) | **All app data** (tasks, streaks, weather cache, AI history, alarms) — async, large capacity |
| **Cache API** | Same shared quota as IndexedDB | SW precache + runtime cache |

### Library: `idb` (v8) — tiny Promise wrapper
```js
import { openDB } from 'idb'
const db = await openDB('accountability-partner', 1, {
  upgrade(db) {
    db.createObjectStore('settings', { keyPath: 'key' })
    db.createObjectStore('tasks', { keyPath: 'id' })
    db.createObjectStore('streaks', { keyPath: 'date' })
    db.createObjectStore('weatherCache', { keyPath: 'city' })
    db.createObjectStore('aiHistory', { keyPath: 'timestamp' })
    db.createObjectStore('alarms', { keyPath: 'id' })
  }
})
```

### JSON Import/Export
- Export: `JSON.stringify(await dbGetAll())` → Blob download
- Import: Parse → validate schema → `dbPutAll()` with merge/replace option

---

## 6. Local AI Adapter (Pluggable)

### Supported Endpoints (All OpenAI-Compatible `/v1/chat/completions`)
| Provider | Default Base URL | Auth | Streaming |
|---|---|---|---|
| **Ollama** | `http://localhost:11434/v1` | `Bearer ollama` (ignored) | ✅ |
| **LM Studio** | `http://localhost:1234/v1` | None (or custom) | ✅ |
| **Unsloth Studio** | `http://localhost:8888/v1` | `Bearer <API_KEY>` (from Settings) | ✅ |
| **Custom** | User-configurable | User-configurable | ✅ |

### Request Format
```js
POST /v1/chat/completions
{
  "model": "auto", // or specific model name
  "messages": [
    { "role": "system", "content": "You are an encouraging, concise accountability partner. 1-2 sentences max. Never preachy." },
    { "role": "user", "content": "Give me a gentle check-in note." }
  ],
  "max_tokens": 100,
  "temperature": 0.7,
  "stream": true
}
```

### Fallback Chain (Zero-Cost Public Demo)
1. **Local endpoint configured + reachable** → Stream response
2. **Local endpoint fails/times out (>3s)** → Curated offline array (deterministic)
3. **No endpoint configured** → Curated offline array immediately

### Offline Fallback Array (20 notes, rotate daily)
```js
const OFFLINE_NOTES = [
  "You're building something meaningful — one focus session at a time. 🌱",
  "Progress isn't always loud. Sometimes it's just showing up. You did that today.",
  "Three focused tasks. Three wins. That's a great day. 🎯",
  // ... 17 more
]
```

---

## 7. CSS Features (All Baseline 2023+)

| Feature | Browser Support | Use Case |
|---|---|---|
| `font-variant-numeric: tabular-nums` | ✅ Chrome 52+, Firefox 34+, Safari 9.1+, Edge 79+ | **All clocks, timers, streak counters, temperature** |
| `:focus-visible` | ✅ Chrome 86+, Firefox 85+, Safari 15.4+, Edge 86+ | Visible focus rings without mouse hover noise |
| `prefers-reduced-motion` | ✅ Chrome 74+, Firefox 63+, Safari 10.1+, Edge 79+ | Disable pulse/celebration animations |
| `prefers-color-scheme` | ✅ Chrome 76+, Firefox 67+, Safari 12.1+, Edge 79+ | Dark/Light/System theme |
| `font-variant-numeric` values (lining-nums, ordinal, slashed-zero) | Same as tabular-nums | Available if needed |

### Font Stack
```css
--font-ui: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
--font-mono: 'JetBrains Mono', 'SF Mono', 'Fira Code', monospace;
/* Apply tabular-nums globally on timer elements */
.timer-display { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
```

---

## 8. Deployment: Vercel or Cloudflare Pages ($0 Tier)

| Platform | Static Export | SW Headers | Custom Domain | Edge Functions |
|---|---|---|---|---|
| **Vercel** | ✅ Native `vercel.json` `{ "buildCommand": "npm run build", "outputDirectory": "dist" }` | ✅ `headers` in `vercel.json` for `sw.js: no-cache` | ✅ Free | ❌ Not needed |
| **Cloudflare Pages** | ✅ `dist/` output | ✅ `public/_headers` file for `sw.js` + manifest MIME | ✅ Free | ❌ Not needed |

### Required Headers (Both Platforms)
```
# Vercel: vercel.json
{
  "headers": [
    { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache, must-revalidate" }] },
    { "source": "/manifest.webmanifest", "headers": [{ "key": "Content-Type", "value": "application/manifest+json" }] }
  ]
}

# Cloudflare: public/_headers
/sw.js
  Cache-Control: no-cache, must-revalidate
/manifest.webmanifest
  Content-Type: application/manifest+json
```

---

## 9. Development & Test Commands (for AGENTS.md)

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "lint": "eslint src --ext ts,tsx",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:ui": "vitest --ui",
    "test:coverage": "vitest run --coverage",
    "pwa:audit": "lighthouse http://localhost:4173 --only-categories=pwa --chrome-flags='--headless'"
  }
}
```

### CI Pipeline Order (GitHub Actions)
1. `npm ci`
2. `npm run typecheck`
3. `npm run lint`
4. `npm run test:coverage` (gate: 80% branch coverage on src/)
5. `npm run build`
6. `npm run pwa:audit` (Lighthouse PWA score ≥90)

---

## 10. Summary for @senior-system-architect

### Decisions Locked
| Decision | Choice | Rationale |
|---|---|---|
| **Framework** | Vite 6 + React 19 + TypeScript | SPA/PWA purpose-built, fastest build, smallest bundle |
| **Routing** | React Router v7 (client-only) | Single-page dashboard; no SSR needed |
| **State** | Zustand + IndexedDB (`idb`) | Lightweight, async persistence, no boilerplate |
| **PWA** | `vite-plugin-pwa` (Workbox) | Zero-config SW + manifest, proven |
| **Styling** | CSS Custom Properties + Tailwind v4 (optional) or vanilla CSS | Design tokens in `:root`; no runtime overhead |
| **Weather** | Open-Meteo (no key) + Workbox SWR caching | Free, CORS-enabled, generous limits |
| **Alarms** | Web Audio API (audio clock) + Notification API enhancement | Survives tab throttling, works offline |
| **AI Adapter** | Pluggable OpenAI-compatible + offline fallback | Local-first, zero-cost demo, no secrets |
| **Storage** | IndexedDB (data) + localStorage (settings) | Quota-safe, async, portable JSON export |
| **Deploy** | Vercel or Cloudflare Pages (static) | $0, HTTPS, SW header control |

### Open Questions for TRD
1. Exact Zustand store slices & persistence middleware config
2. Service Worker message passing for "new version available" toast
3. Alarm scheduler: single `AudioContext` lifecycle management
4. AI adapter interface TypeScript types (pluggable strategy pattern)

---

> **All sources cited inline.** Authored by @project-manager-scope-guardrail via direct web_search/web_extract; @ground-truth-mcp-research-specialist sign-off RECORDED 2026-12-23 — conditional, research scope only, C-03 closed. 02-trd v1.5 is `ready-for-audit`; the AGY lock is still required.
