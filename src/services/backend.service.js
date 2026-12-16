import { getSessionToken } from '../core/db.js';

const BACKEND_URL = import.meta.env?.VITE_BACKEND_URL || '';

export function backendFetch(path, { headers, body, signal } = {}) {
  const token = getSessionToken();
  return fetch(`${BACKEND_URL}${path}`, {
    method: 'POST',
    headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body,
    signal: signal || AbortSignal.timeout(45_000),
  });
}
