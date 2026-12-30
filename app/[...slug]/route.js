import { serveIndex } from '../../server/spa.js';

// SPA fallback for any non-API path. /api/* is handled by app/api/[...path].
export const dynamic = 'force-dynamic';

export async function GET() { return serveIndex(); }
