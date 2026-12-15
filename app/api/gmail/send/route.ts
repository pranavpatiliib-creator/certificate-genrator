import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { authorizedClient } from '@/lib/google';
export const runtime = 'nodejs';
function b64url(s: string) { return Buffer.from(s, 'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
export async function POST(req: NextRequest) {
  try {
    const auth = await authorizedClient();
    if (!auth) return NextResponse.json({ error: 'Gmail is not connected. Connect Google first.' }, { status: 401 });
    const data = await req.json();
    const to = String(data.to || '').trim();
    const subject = String(data.subject || 'Your certificate');
    const body = String(data.body || 'Please find your certificate attached.');
    if (!/^\S+@\S+\.\S+$/.test(to)) return NextResponse.json({ error: 'Enter a valid recipient email.' }, { status: 400 });
    const pdfBase64 = typeof data.pdfBase64 === 'string' ? data.pdfBase64.replace(/^data:application\/pdf;base64,/, '') : '';
    const filename = String(data.filename || 'certificate.pdf').replace(/[\r\n"\\]/g, '_');
    const boundary = 'certify_' + crypto.randomUUID().replace(/-/g, '');
    const headers = [`To: ${to}`, `Subject: ${subject.replace(/[\r\n]/g, ' ')}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${boundary}"`];
    let mime = headers.join('\r\n') + '\r\n\r\n';
    mime += `--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 7bit\r\n\r\n${body}\r\n`;
    if (pdfBase64) mime += `--${boundary}\r\nContent-Type: application/pdf; name="${filename}"\r\nContent-Disposition: attachment; filename="${filename}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${pdfBase64}\r\n`;
    mime += `--${boundary}--`;
    const gmail = google.gmail({ version: 'v1', auth });
    const sent = await gmail.users.messages.send({ userId: 'me', requestBody: { raw: b64url(mime) } });
    return NextResponse.json({ ok: true, id: sent.data.id, threadId: sent.data.threadId });
  } catch (e: any) {
    console.error('Gmail send failed', e);
    return NextResponse.json({ error: e?.message || 'Unable to send through Gmail.' }, { status: 500 });
  }
}
