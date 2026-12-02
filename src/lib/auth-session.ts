const STORAGE_KEY = "keen-ai-session";

export function getAuthToken(): string | null {
  try { return window.localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

export function setAuthToken(token: string): void {
  try { window.localStorage.setItem(STORAGE_KEY, token); } catch {
    throw new Error("Could not save your sign-in session. Check browser storage settings.");
  }
}

export function clearAuthToken(): void {
  try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
}
