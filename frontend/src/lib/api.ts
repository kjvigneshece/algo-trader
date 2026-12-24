const RENDER_URL = (import.meta.env.VITE_API_URL as string | undefined) || ''
const STORAGE_KEY = 'algo_custom_api_url'

/** Returns the active backend URL — custom (Cloudflare tunnel / local) if set, else Render. */
export function getApi(): string {
  const custom = localStorage.getItem(STORAGE_KEY)?.trim().replace(/\/$/, '')
  return custom || RENDER_URL
}

export function setCustomApi(url: string) {
  const cleaned = url.trim().replace(/\/$/, '')
  if (cleaned) {
    localStorage.setItem(STORAGE_KEY, cleaned)
  } else {
    localStorage.removeItem(STORAGE_KEY)
  }
  window.dispatchEvent(new Event('api-url-changed'))
}

export function getCustomApi(): string {
  return localStorage.getItem(STORAGE_KEY) || ''
}

export function getRenderUrl(): string {
  return RENDER_URL
}
