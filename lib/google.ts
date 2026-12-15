import { google } from 'googleapis';
import fs from 'node:fs/promises';
import path from 'node:path';

export const TOKEN_PATH = path.join(process.cwd(), 'data', 'google-tokens.json');
export function oauthClient() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) throw new Error('Google OAuth environment variables are missing.');
  return new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI);
}
export async function readTokens() {
  try { return JSON.parse(await fs.readFile(TOKEN_PATH, 'utf8')); } catch { return null; }
}
export async function saveTokens(tokens: unknown) {
  await fs.mkdir(path.dirname(TOKEN_PATH), { recursive: true });
  await fs.writeFile(TOKEN_PATH, JSON.stringify(tokens, null, 2), { mode: 0o600 });
}
export async function authorizedClient() {
  const client = oauthClient();
  const tokens = await readTokens();
  if (!tokens) return null;
  client.setCredentials(tokens);
  client.on('tokens', async updated => { await saveTokens({ ...tokens, ...updated }); });
  return client;
}
