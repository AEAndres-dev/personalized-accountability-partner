// src/types/index.ts — SINGLE SOURCE OF TRUTH

// ============================================
// SETTINGS
// ============================================
export interface AppSettings {
  // Timezone
  timezone: string;                    // IANA tz, e.g., "Asia/Manila" (default)
  useSystemTimezone: boolean;          // true = auto-detect via Intl
  
  // Theme
  theme: 'dark' | 'light' | 'system';  // default: 'dark'
  
  // Time-In / Time-Out Alarms
    // Canonical in the `alarms` store (§4.3): enabled/time/soundEnabled/volume/snoozeUntil/nextFireTimestamp.
    // v1 settings fields (timeInEnabled/timeInTime/timeOutEnabled/timeOutTime/alarmSoundEnabled/alarmVolume)
    // are migrated into `alarms` on first load and must not be read as live settings.
  
  // Pomodoro
  pomodoroFocusMinutes: number;        // default: 25
  pomodoroShortBreakMinutes: number;   // default: 5
  pomodoroLongBreakMinutes: number;    // default: 15
  pomodoroAutoStartBreaks: boolean;    // default: true
  pomodoroAutoStartFocus: boolean;     // default: false
  
  // Weather
  weatherCity: string;                 // default: "Manila"
  weatherLatitude?: number;            // set if geolocation used
  weatherLongitude?: number;
  weatherUseGeolocation: boolean;      // default: false
  weatherUnit: 'celsius' | 'fahrenheit'; // default: 'celsius'
  
  // AI Companion
  aiEndpoint: string;                  // e.g., "http://localhost:11434/v1" or ""
  aiApiKey?: string;                   // optional, for Unsloth Studio; never in automatic backups; US-09 export redacts by default, explicit opt-in only
  aiModel?: string;                    // optional, e.g., "gpt-oss:20b"
  aiEnabled: boolean;                  // default: true
  aiCheckinIntervalMinutes: number;    // default: 60 (0 = disabled)
  
  // Metadata
  version: number;                     // schema version for migration
  updatedAt: string;                   // ISO-8601
}

export function createDefaultSettings(): AppSettings {
  return {
    timezone: 'Asia/Manila',
    useSystemTimezone: true,
    theme: 'dark',
    pomodoroFocusMinutes: 25,
    pomodoroShortBreakMinutes: 5,
    pomodoroLongBreakMinutes: 15,
    pomodoroAutoStartBreaks: true,
    pomodoroAutoStartFocus: false,
    weatherCity: 'Manila',
    weatherUseGeolocation: false,
    weatherUnit: 'celsius',
    aiEndpoint: '',
    aiEnabled: true,
    aiCheckinIntervalMinutes: 60,
        version: 2,
        updatedAt: new Date().toISOString()
  }
}

// ============================================
// TASKS (Daily Top-3)
// ============================================
export interface Task {
  id: string;                          // UUID v4
  text: string;                        // max 200 chars
  completed: boolean;                  // default: false
  createdAt: string;                   // ISO-8601
  completedAt?: string;                // ISO-8601, set when completed=true
  order: number;                       // 0, 1, 2 for drag-reorder
}

export const MAX_TASKS = 3;

// ============================================
// STREAKS
// ============================================
export interface StreakRecord {
  date: string;                        // YYYY-MM-DD (local date)
  completedTaskCount: number;          // 0-3
}

export interface StreakState {
  currentStreak: number;               // consecutive days with >=1 task completed
  longestStreak: number;               // all-time max
  lastCompletionDate?: string;         // YYYY-MM-DD
  totalCompletions: number;            // lifetime
}

// ============================================
// WEATHER
// ============================================
export interface WeatherCacheEntry {
  city: string;                        // normalized key
  latitude: number;
  longitude: number;
  temperature: number;                 // current temp
  feelsLike: number;
  weatherCode: number;                 // WMO code
  weatherDescription: string;          // human-readable
  windSpeed: number;
  humidity: number;
  fetchedAt: string;                   // ISO-8601 (cache timestamp)
  expiresAt: string;                   // ISO-8601 (fetchedAt + 10 min)
}

// ============================================
// AI COMPANION
// ============================================
export interface AIHistoryEntry {
  timestamp: string;                   // ISO-8601
  source: 'local' | 'offline';         // where note came from
  note: string;                        // the encouragement note
  trigger: 'manual' | 'scheduled' | 'event'; // what prompted it
}

export interface AIAdapterRequest {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  temperature: number;
  stream: boolean;
}

export interface AIAdapterResponse {
  content: string;
  source: 'local' | 'offline';
}

// ============================================
// ALARMS (Time-In / Time-Out)
// ============================================
export interface AlarmSchedule {
  id: string;                          // 'time-in' | 'time-out'
  enabled: boolean;
  time: string;                        // "HH:mm" 24h in user's timezone
  nextFireTimestamp?: number;          // epoch ms (calculated); null when idle/disarmed
  lastFiredAt?: number;                 // epoch ms of last fired episode; duplicate guard
  soundEnabled: boolean;
  volume: number;
  snoozeUntil?: number;                // epoch ms; set on "Snooze 5m"; cleared on dismiss/new fire
}

// ============================================
// POMODORO STATE
// ============================================
export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak' | 'idle';

export interface PomodoroState {
  id: 'current';                       // IndexedDB keyPath 'id'; single running-timer record
  phase: PomodoroPhase;
  remainingMs: number;                 // milliseconds left in current phase (derived from endsAt while running)
  totalMs: number;                     // total duration of current phase
  completedFocusCycles: number;        // 0-3 (resets after long break)
  isRunning: boolean;
  isPaused: boolean;
  endsAt?: number;                     // epoch ms while running; authoritative for reload/resume
  lastTickAt?: number;                 // epoch ms on pause/visibility; audit + fallback derivation
  // performance.now() is used only for in-frame UI drift, never for persistence or firing.
}
