import type { IncomingMessage } from 'node:http';
import { savedResources, type SavedCollection } from '../../../lib/library/saved-resources';
import { BodyError, readClinicalJson } from '../clinical/body';
export async function resourceRoute(request: IncomingMessage, collection: SavedCollection, userId: string, signal: AbortSignal): Promise<Response> {
  try {
    signal.throwIfAborted();
    const body = request.method === 'GET' ? undefined : await readClinicalJson(request, signal, 32 * 1024);
    signal.throwIfAborted();
    return await savedResources(collection, request.method!, body, userId, signal);
  } catch (error) {
    signal.throwIfAborted();
    return Response.json({ error: { code: error instanceof BodyError ? error.code : 'invalid_request', message: 'Request unavailable.' } }, { status: error instanceof BodyError ? error.status : 400 });
  }
}
