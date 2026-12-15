# Certify — local Next.js starter (Gmail API, no SMTP)

## Requirements
- Node.js 20.9+ (recommended Node 22 LTS)
- A Google account

## Run locally
```powershell
npm install
Copy-Item .env.example .env.local
```
Edit `.env.local` with OAuth credentials from Google Cloud Console, then:
```powershell
npm run dev
```
Open http://localhost:3000.

## Google OAuth setup
1. In https://console.cloud.google.com create a project.
2. APIs & Services → Library → enable **Gmail API**.
3. Configure OAuth consent screen. For a personal/testing app, set User type to External and add your Gmail address as a Test user (if app remains in Testing).
4. APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application.
5. Authorized redirect URI must exactly equal `http://localhost:3000/api/auth/google/callback`.
6. Copy client ID and secret into `.env.local`.
7. Use the Connect Gmail button and grant the `gmail.send` scope.

## Local data and security
- OAuth tokens are saved in `data/google-tokens.json`, excluded by `.gitignore`.
- Do not commit `.env.local` or `data/`.
- This starter is intended for one trusted user on localhost. Before multi-user or public deployment, add encrypted token storage, authenticated sessions, CSRF protections, rate limiting, per-user authorization and secure secret management. The current token JSON is local and filesystem-protected but not encrypted.
- Gmail API is used directly; there is no SMTP configuration.

## Current starter scope
- OAuth connect flow with state cookie
- Gmail API send endpoint, optional PDF attachment
- Local UI for sending one PDF
- Next step: participant XLSX import, template coordinate editor, individualized PDF rendering, and controlled bulk queue.
"# certificate-genrator" 
