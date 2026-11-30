// Client for the internal AI / vector service (Python + ChromaDB).
import { env } from './env';

export async function ai(path, { method = 'GET', timeoutMs = 60000 } = {}) {
  const res = await fetch(env('AI_SERVICE_URL', 'http://127.0.0.1:5001') + path, {
    method,
    headers: { 'X-API-Key': env('AI_SERVICE_KEY') },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `AI service error ${res.status}`);
  return data;
}

// Same call but never throws: the website keeps working if the AI service is down.
export async function aiSafe(path, opts) {
  try {
    return { ok: true, data: await ai(path, opts) };
  } catch (e) {
    return { ok: false, error: 'AI service unavailable: ' + e.message };
  }
}
