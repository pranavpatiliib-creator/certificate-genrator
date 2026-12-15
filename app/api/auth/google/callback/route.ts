import { NextRequest, NextResponse } from 'next/server';
import { oauthClient, saveTokens } from '@/lib/google';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const expected = req.cookies.get('certify_oauth_state')?.value;
  if (!code || !state || !expected || state !== expected) return NextResponse.redirect(new URL('/?gmail=oauth_error', req.url));
  try {
    const { tokens } = await oauthClient().getToken(code);
    await saveTokens(tokens);
    const res = NextResponse.redirect(new URL('/?gmail=connected', req.url));
    res.cookies.delete('certify_oauth_state');
    return res;
  } catch (e) {
    console.error('OAuth token exchange failed', e);
    return NextResponse.redirect(new URL('/?gmail=oauth_error', req.url));
  }
}
