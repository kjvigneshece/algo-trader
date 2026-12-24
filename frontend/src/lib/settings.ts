// Persists all user configuration.
// Source of truth: backend /api/settings (available on any device).
// localStorage used as a fast cache so values are available immediately on load.

import { getApi } from './api'

const K = {
  BACKEND_URL:        'cfg_backend_url',
  ANGEL_API_KEY:      'cfg_angel_api_key',
  ANGEL_CLIENT_ID:    'cfg_angel_client_id',
  ANGEL_PASSWORD:     'cfg_angel_password',
  ANGEL_TOTP_SECRET:  'cfg_angel_totp_secret',
  ZERODHA_API_KEY:    'cfg_zerodha_api_key',
  ZERODHA_API_SECRET: 'cfg_zerodha_api_secret',
  DEFAULT_SYMBOL:     'cfg_default_symbol',
  DEFAULT_QTY:        'cfg_default_qty',
  DEFAULT_INTERVAL:   'cfg_default_interval',
  DEFAULT_CONFIDENCE: 'cfg_default_confidence',
  GROQ_API_KEY:       'cfg_groq_api_key',
} as const

export type SettingKey = keyof typeof K

// --- localStorage cache (fast, works offline) ---

export function get(key: SettingKey): string {
  return localStorage.getItem(K[key]) ?? ''
}

function setLocal(key: SettingKey, value: string) {
  if (value.trim()) localStorage.setItem(K[key], value.trim())
  else localStorage.removeItem(K[key])
}

// --- Backend sync ---

export async function loadFromServer(): Promise<void> {
  try {
    const r = await fetch(`${getApi()}/api/settings`)
    if (!r.ok) return
    const data: Record<string, string> = await r.json()
    for (const [rawKey, value] of Object.entries(data)) {
      // Never overwrite the backend URL from server — it's device-specific
      if (rawKey === 'cfg_backend_url') continue
      if (value) localStorage.setItem(rawKey, value)
    }
    window.dispatchEvent(new CustomEvent('settings-loaded'))
  } catch { /* backend unreachable, use cache */ }
}

export async function saveToServer(updates: Partial<Record<SettingKey, string>>): Promise<void> {
  const payload: Record<string, string> = {}
  for (const [k, v] of Object.entries(updates) as [SettingKey, string][]) {
    setLocal(k, v)
    payload[K[k]] = v ?? ''
  }
  window.dispatchEvent(new CustomEvent('settings-changed'))
  try {
    const r = await fetch(`${getApi()}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: payload }),
    })
    if (r.ok) {
      const data: Record<string, string> = await r.json()
      for (const [rawKey, value] of Object.entries(data)) {
        if (value) localStorage.setItem(rawKey, value)
        else localStorage.removeItem(rawKey)
      }
    }
  } catch { /* saved locally, will sync next time backend is reachable */ }
}

// legacy single-key set kept for compatibility
export function set(key: SettingKey, value: string) {
  setLocal(key, value)
  window.dispatchEvent(new CustomEvent('settings-changed', { detail: { key } }))
}

// --- Convenience helpers ---

export function getAngelOneCreds() {
  return {
    api_key:     get('ANGEL_API_KEY'),
    client_id:   get('ANGEL_CLIENT_ID'),
    password:    get('ANGEL_PASSWORD'),
    totp_secret: get('ANGEL_TOTP_SECRET'),
  }
}

export function hasAngelOneCreds(): boolean {
  const c = getAngelOneCreds()
  return !!(c.api_key && c.client_id && c.password && c.totp_secret)
}

export function getZerodhaCreds() {
  return {
    api_key:    get('ZERODHA_API_KEY'),
    api_secret: get('ZERODHA_API_SECRET'),
  }
}
