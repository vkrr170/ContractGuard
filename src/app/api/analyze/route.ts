// This old route is superseded by /api/public/x402/analyze
// Kept as a redirect stub
import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ error: 'Use /api/public/x402/analyze instead' }, { status: 308 });
}
