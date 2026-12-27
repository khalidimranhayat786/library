const fallbackKey = "mcs_library_embedded_session";
let memoryToken = "";

export function saveFallbackSession(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  memoryToken = token;
  try { window.sessionStorage.setItem(fallbackKey, token); } catch { /* An embedded browser may block storage. */ }
  return true;
}

export function clearFallbackSession(expectedToken?: string) {
  if (expectedToken && fallbackSession() !== expectedToken) return;
  memoryToken = "";
  try { window.sessionStorage.removeItem(fallbackKey); } catch { /* Storage may be unavailable. */ }
}

function fallbackSession() {
  if (memoryToken) return memoryToken;
  try {
    const stored = window.sessionStorage.getItem(fallbackKey) || "";
    return /^[a-f0-9]{64}$/.test(stored) ? stored : "";
  } catch { return ""; }
}

/** Use a bearer token only if the embedded browser has rejected our cookie. */
export function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = fallbackSession();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers, credentials: init.credentials || "same-origin" });
}
