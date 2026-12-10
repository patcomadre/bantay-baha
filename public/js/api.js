// Browser-side client for our own REST API. The browser never calls Open-Meteo directly.
const TOKEN_KEY = 'bantaybaha.token';
const USER_KEY = 'bantaybaha.user';

// The login lives in sessionStorage (cleared when the browser closes) unless the user ticks
// "Remember me", which keeps it in localStorage until the token expires (12 hours) or they log out.
const stores = () => {
  const list = [];
  try { list.push(sessionStorage, localStorage); } catch { /* storage blocked */ }
  return list;
};
const read = (key) => stores().map((s) => s.getItem(key)).find(Boolean) ?? null;

export const session = {
  get token() { return read(TOKEN_KEY); },
  get user() { try { return JSON.parse(read(USER_KEY) ?? 'null'); } catch { return null; } },
  // remember: true = localStorage, false = sessionStorage, undefined = keep where it is now.
  save(token, user, remember) {
    try {
      const keep = remember ?? Boolean(localStorage.getItem(TOKEN_KEY));
      this.clear();
      const store = keep ? localStorage : sessionStorage;
      store.setItem(TOKEN_KEY, token);
      store.setItem(USER_KEY, JSON.stringify(user));
    } catch { /* storage blocked */ }
  },
  clear() {
    stores().forEach((s) => { s.removeItem(TOKEN_KEY); s.removeItem(USER_KEY); });
  }
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection.');
  }
  if (res.status === 401 && session.token) {
    session.clear();
    location.href = '/login?expired=1';
    throw new ApiError(401, 'Your session expired. Please log in again.');
  }
  if (raw && res.ok) return res;
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (HTTP ${res.status})`);
  return data;
}
