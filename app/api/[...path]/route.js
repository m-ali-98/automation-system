import { dispatch } from '../../../server/app.js';

// All API traffic is handled by the server dispatcher. Responses are never cached.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) { return dispatch(request); }
export async function POST(request) { return dispatch(request); }
export async function PUT(request) { return dispatch(request); }
export async function PATCH(request) { return dispatch(request); }
export async function DELETE(request) { return dispatch(request); }
