// Persists all user configuration in localStorage.
// Keys are stable — changing them would lose saved data.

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
} as const

export type SettingKey = keyof typeof K

export function get(key: SettingKey): string {
  return localStorage.getItem(K[key]) ?? ''
}

export function set(key: SettingKey, value: string) {
  if (value.trim()) localStorage.setItem(K[key], value.trim())
  else localStorage.removeItem(K[key])
  window.dispatchEvent(new CustomEvent('settings-changed', { detail: { key } }))
}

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
