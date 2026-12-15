import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { oauthClient } from '@/lib/google';
export const runtime = 'nodejs';
export async function GET() {
  const state = randomBytes(24).toString('hex');
  const url = oauthClient().generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: ['https://www.googleapis.com/auth/gmail.send'], state });
  const response = NextResponse.redirect(url);
  response.cookies.set('certify_oauth_state', state, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 600, path: '/' });
  return response;
}
