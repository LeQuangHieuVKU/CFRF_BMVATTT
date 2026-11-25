/**
 * Intentionally writes a readable client-side cookie ONLY for controlled
 * Double Submit Cookie fixation experiments in the local Protection Lab.
 */
export function setResearchLabCookie(cookieName: string, value: string): void {
  globalThis.document.cookie = `${cookieName}=${value}; Path=/; SameSite=Lax`;
}
