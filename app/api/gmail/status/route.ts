import { NextResponse } from 'next/server';
import { readTokens } from '@/lib/google';
export const runtime = 'nodejs';
export async function GET() { return NextResponse.json({ connected: Boolean(await readTokens()) }); }
