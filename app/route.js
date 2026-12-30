import { serveIndex } from '../server/spa.js';

export const dynamic = 'force-dynamic';

export async function GET() { return serveIndex(); }
