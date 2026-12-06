/**
 * The demo's access code, remembered in this browser so it's typed only once.
 * localStorage can be missing or throw (private mode, blocked storage), so every access is guarded.
 */
const KEY = 'paperpilot.accessCode'
let memory = '' // fallback when localStorage is unavailable

export function getAccessCode(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function setAccessCode(code: string): void {
  try {
    if (code) localStorage.setItem(KEY, code)
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: the code then lasts until the page is closed (see memory below)
  }
  memory = code
}


/** Headers to send when adding or changing papers. */
export function accessHeaders(): Record<string, string> {
  const code = getAccessCode() || memory
  return code ? { 'X-Access-Code': code } : {}
}
