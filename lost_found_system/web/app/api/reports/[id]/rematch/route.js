import { route, ok, intParam, HttpError } from '@/lib/api';
import { ai } from '@/lib/ai';

// POST /api/reports/:id/rematch -> re-embed and re-run hybrid matching
export const POST = route(async (req, { params }) => {
  const id = intParam(params.id);
  try {
    const r = await ai(`/reports/${id}/index`, { method: 'POST' });
    return ok({ stored: r.stored, candidates: r.candidates.length });
  } catch (e) {
    throw new HttpError(503, 'AI service unavailable: ' + e.message);
  }
});
