# Certify — Certificate Generator

Certify is a local-first certificate creation tool built with Next.js. It is designed to help users create personalized certificates from templates, arrange text fields visually, import participant data, export certificates as PDFs, and send certificates in bulk through Gmail.

> **Project status:** Features and setup details below reflect the current implementation direction. Verify environment variables and any unfinished integrations before deploying or distributing a production build.

## Features

- **Visual certificate designer**
  - Add, position, resize, and configure text fields on a certificate.
  - Preview layout and typography while designing.
- **Certificate templates**
  - Use PDF, JPG, and PNG template backgrounds (subject to the supported import/rendering path).
- **Participant import**
  - Import participant details from Excel-compatible spreadsheets.
  - Use imported data to personalize certificate text.
- **PDF generation**
  - Generate personalized PDF certificates using `pdf-lib`.
  - Embed supported custom fonts using `@pdf-lib/fontkit`.
- **Typography**
  - Built-in PDF Standard Fonts.
  - Upload custom TTF/OTF fonts for preview and PDF embedding.
  - Font embedding depends on the font file format and licensing.
- **Bulk email**
  - Gmail integration for sending certificates as PDF attachments.
  - Requires OAuth authorization and internet access.
- **Local-first workflow**
  - Designed to run on your own machine; certificate generation can be performed locally.
  - Gmail sending and any online font-loading features require connectivity.

## Tech Stack

- Next.js
- React
- TypeScript
- `pdf-lib`
- `@pdf-lib/fontkit`
- Gmail API / OAuth (for email functionality)
- Excel-compatible participant import

## Requirements

Install the following before running the project:

- Node.js (use a current LTS release compatible with your Next.js version)
- npm
- A Gmail account and Google Cloud OAuth configuration if using email sending

## Getting Started

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd certify
```

Replace `<your-repository-url>` with the URL of your Git repository.

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env.local` file in the project root if your Gmail integration requires server-side OAuth credentials.

Example placeholder:

```env
GOOGLE_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
```

Use the exact variable names expected by your authentication routes. Do not commit `.env.local`, OAuth secrets, access tokens, or refresh tokens.

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 5. Create a production build

```bash
npm run build
npm run start
```

Use the scripts declared in `package.json`; names may differ if the project has customized scripts.

## Typical Workflow

1. Open Certify in the browser.
2. Choose or upload a certificate background/template.
3. Add text fields such as participant name, event title, date, and signatory.
4. Configure font, size, alignment, and placement.
5. Import participant data from a spreadsheet.
6. Map spreadsheet columns to certificate fields.
7. Preview the personalized certificate.
8. Generate and download PDFs.
9. Optionally connect Gmail and send certificates to participant email addresses.

## Custom Fonts

Certify supports custom font uploads in TTF/OTF formats in the designer.

- Confirm that the font is permitted for embedding and redistribution.
- Some fonts may not embed or render correctly due to format, glyph coverage, or licensing restrictions.
- A font that appears in browser preview is not automatically embedded in a PDF; the PDF generation path must embed its actual font bytes.
- Large font files should be stored carefully. Avoid putting large binary font payloads in `localStorage`; IndexedDB or a local file-backed approach is more appropriate for durable font storage.

## Gmail Integration and Security

Bulk email uses Google authorization and Gmail API access.

- Configure OAuth consent and authorized redirect URIs in Google Cloud.
- Request only the scopes needed by the application.
- Keep client secrets and refresh tokens on the server side.
- Do not expose OAuth secrets in client-side code or commit them to Git.
- For desktop packaging, use a suitable loopback/desktop OAuth flow and secure OS credential storage rather than shipping a client secret as a trusted secret.
- Gmail sending requires an internet connection.
- OAuth test-mode refresh tokens may expire according to Google's testing-mode policies.

## Desktop Packaging

Certify can be packaged for desktop using Electron, but packaging requires additional integration work beyond running the web app.

A production desktop build should:

- Start the Next.js server locally and wait for it to become ready before opening the Electron window.
- Include the correct standalone server and static assets.
- Restrict Electron renderer privileges (`contextIsolation`, disabled `nodeIntegration`, and a controlled preload bridge).
- Validate local API origins and avoid exposing arbitrary local-file access.
- Handle shutdown and server cleanup.
- Use an appropriate OAuth flow for desktop applications.

## Project Structure

A typical Next.js layout may look like this:

```text
certify/
├── app/                  # Next.js routes and pages
├── components/            # Designer and UI components
├── lib/                   # PDF, font, import, and Gmail helpers
├── public/                 # Static assets
├── .env.local              # Local secrets (never commit)
├── package.json
└── README.md
```

Your actual repository may use a different structure; adjust this overview to match it.

## Troubleshooting

### Custom font is not visible in the PDF

- Verify that the uploaded font is TTF or OTF and is supported by fontkit.
- Ensure the PDF export code embeds the font bytes using `pdf-lib`.
- Check that the selected field is configured to use the custom font.
- Check font glyph coverage for the text being rendered.

### Gmail authorization fails

- Confirm the redirect URI exactly matches Google Cloud configuration.
- Verify OAuth consent screen status and requested scopes.
- Check that credentials are read only by server-side routes.
- Inspect server logs for the OAuth callback error.

### Spreadsheet import does not map fields correctly

- Check column headers and the mapping configuration.
- Confirm that participant names and email addresses are present and formatted consistently.
- Test with a small sample workbook first.

### Build fails

```bash
npm install
npm run build
```

Review the first TypeScript or Next.js error in the output. Confirm the Node.js version matches the requirements of the installed Next.js version.

## Privacy

Certificate data and templates may contain personal information. Keep source spreadsheets, generated certificates, OAuth tokens, and local storage protected. Do not upload participant information to third-party services unless the workflow and consent requirements permit it.

## Roadmap Ideas

- IndexedDB-backed font and project storage.
- More template/layout presets.
- Font catalog with downloadable families and license metadata.
- CSV/XLSX column mapping improvements.
- Batch export progress and retry support.
- Desktop installer and automatic update workflow.
- Automated tests for PDF generation, import mapping, and email delivery.

## Contributing

Contributions, bug reports, and feature suggestions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes.
4. Test the designer, PDF export, and relevant integration.
5. Submit a pull request with a clear description.

## License

Add the license you intend to use before publishing or distributing Certify. If the project is not yet licensed, all rights remain reserved by the copyright holder by default. Also review the licenses of bundled fonts and dependencies.

---

**Certify** — create, personalize, export, and deliver certificates with a streamlined workflow.
