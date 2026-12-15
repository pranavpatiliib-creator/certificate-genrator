
'use client';

import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';

type Participant = Record<string, string>;


import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
} from "pdf-lib";

type CertificateParticipant = Record<string, string>;

type DesignerField = {
  id: string;
  key: string;
  label: string;
  x: number; // normalized 0..1 from left
  y: number; // normalized 0..1 from top
  w: number;
  h: number;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: "left" | "center" | "right";
};

const INITIAL_FIELDS: DesignerField[] = [
  { id: "name", key: "Name", label: "Recipient name", x: 0.22, y: 0.36, w: 0.56, h: 0.09, fontSize: 30, color: "#1f3352", bold: false, italic: true, align: "center" },
  { id: "event", key: "Event", label: "Event", x: 0.22, y: 0.55, w: 0.56, h: 0.07, fontSize: 20, color: "#a67b2d", bold: true, italic: false, align: "center" },
  { id: "date", key: "Date", label: "Date", x: 0.34, y: 0.66, w: 0.32, h: 0.06, fontSize: 15, color: "#1f3352", bold: false, italic: false, align: "center" },
];

export async function createPersonalizedCertificate(
  templateFile: File,
  participant: CertificateParticipant,
  fields: DesignerField[] = INITIAL_FIELDS
): Promise<string> {
  const isPdf = templateFile.type === "application/pdf" || templateFile.name.toLowerCase().endsWith(".pdf");
  const pdf = isPdf
    ? await PDFDocument.load(await templateFile.arrayBuffer())
    : await PDFDocument.create();
  let page = isPdf ? pdf.getPages()[0] : null;
  if (!isPdf) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read image"));
      reader.onerror = () => reject(new Error("Could not read image"));
      reader.readAsDataURL(templateFile);
    });
    const image = templateFile.type === "image/png"
      ? await pdf.embedPng(dataUrl)
      : await pdf.embedJpg(dataUrl);
    page = pdf.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  if (!page) throw new Error("Could not create certificate page");
  const { width, height } = page.getSize();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italicFont = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const boldItalic = await pdf.embedFont(StandardFonts.TimesRomanBoldItalic);

  const parseColor = (hex: string) => {
    const clean = hex.replace("#", "");
    const n = parseInt(clean.length === 3 ? clean.split("").map(c => c+c).join("") : clean, 16);
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  };

  for (const field of fields) {
    const value = (participant[field.key] ?? participant[field.key.toLowerCase()] ?? field.label).trim();
    const x = field.x * width;
    const boxW = field.w * width;
    const boxH = field.h * height;
    const topY = field.y * height;
    const y = height - topY - boxH;
    const font = field.bold && field.italic ? boldItalic : field.bold ? boldFont : field.italic ? italicFont : regular;
    let size = Math.max(7, field.fontSize);
    while (font.widthOfTextAtSize(value, size) > boxW - 8 && size > 7) size -= 0.5;
    const textW = font.widthOfTextAtSize(value, size);
    const tx = field.align === "left" ? x + 4 : field.align === "right" ? x + boxW - textW - 4 : x + (boxW - textW) / 2;
    const ty = y + Math.max(2, (boxH - size) / 2);
    page.drawText(value, { x: tx, y: ty, size, font, color: parseColor(field.color) });
  }

  const output = await pdf.save();
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < output.length; i += chunkSize) binary += String.fromCharCode(...output.subarray(i, i + chunkSize));
  return `data:application/pdf;base64,${btoa(binary)}`;
}

export default function Home() {
  const [connected, setConnected] = useState(false);
  const [subject, setSubject] = useState('Your certificate');
  const [body, setBody] = useState(
    'Congratulations {Name}! Please find your certificate attached.'
  );
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [excelName, setExcelName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<{ email: string; status: string }[]>([]);
  const [designerFields, setDesignerFields] = useState<DesignerField[]>(INITIAL_FIELDS);
  const [selectedFieldId, setSelectedFieldId] = useState("name");
  const [pdfPageSize, setPdfPageSize] = useState({ width: 1000, height: 707 });
  const [zoom, setZoom] = useState(100);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const previewWrapRef = React.useRef<HTMLDivElement | null>(null);
  const dragRef = React.useRef<{ id: string; startX: number; startY: number; x: number; y: number; w: number; h: number; mode: "move" | "resize" } | null>(null);
  const selectedField = designerFields.find(f => f.id === selectedFieldId) || designerFields[0];

  useEffect(() => {
    try {
      const saved = localStorage.getItem("certify-designer-layout-v1");
      if (saved) setDesignerFields(JSON.parse(saved));
    } catch {}
  }, []);

  useEffect(() => {
    if (!file || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) return;
        if (file.type.startsWith("image/")) {
          const image = new Image();
          const objectUrl = URL.createObjectURL(file);
          image.onload = () => {
            if (cancelled || !canvasRef.current) { URL.revokeObjectURL(objectUrl); return; }
            const c = canvasRef.current;
            const scale = 1100 / image.naturalWidth;
            c.width = Math.round(image.naturalWidth * scale);
            c.height = Math.round(image.naturalHeight * scale);
            setPdfPageSize({ width: c.width, height: c.height });
            c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
            URL.revokeObjectURL(objectUrl);
          };
          image.onerror = () => { URL.revokeObjectURL(objectUrl); console.error("Image preview failed"); };
          image.src = objectUrl;
        } else {
          const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
          pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
          const bytes = await file.arrayBuffer();
          const doc = await pdfjs.getDocument({ data: bytes }).promise;
          const page = await doc.getPage(1);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: 1100 / base.width });
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          setPdfPageSize({ width: canvas.width, height: canvas.height });
          await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
        }
      } catch (e) { console.error("PDF preview render failed", e); }
    })();
    return () => { cancelled = true; };
  }, [file]);

  function saveDesignerLayout() {
    localStorage.setItem("certify-designer-layout-v1", JSON.stringify(designerFields));
    setMessage("Design layout saved in this browser.");
  }

  function addDesignerField() {
    const id = `field-${Date.now()}`;
    const next: DesignerField = { id, key: "Name", label: "New text", x: 0.28, y: 0.72, w: 0.44, h: 0.06, fontSize: 18, color: "#24344d", bold: false, italic: false, align: "center" };
    setDesignerFields(prev => [...prev, next]);
    setSelectedFieldId(id);
  }

  function updateSelected(patch: Partial<DesignerField>) {
    setDesignerFields(prev => prev.map(f => f.id === selectedFieldId ? { ...f, ...patch } : f));
  }

  function onFieldPointerDown(e: React.PointerEvent, field: DesignerField, mode: "move" | "resize") {
    e.preventDefault(); e.stopPropagation(); setSelectedFieldId(field.id);
    const rect = previewWrapRef.current?.getBoundingClientRect(); if (!rect) return;
    dragRef.current = { id: field.id, startX: e.clientX, startY: e.clientY, x: field.x, y: field.y, w: field.w, h: field.h, mode };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  function onDesignerPointerMove(e: React.PointerEvent) {
    const d = dragRef.current; const rect = previewWrapRef.current?.getBoundingClientRect();
    if (!d || !rect) return;
    const dx = (e.clientX - d.startX) / rect.width; const dy = (e.clientY - d.startY) / rect.height;
    setDesignerFields(prev => prev.map(f => {
      if (f.id !== d.id) return f;
      if (d.mode === "move") return { ...f, x: Math.max(0, Math.min(1-f.w, d.x+dx)), y: Math.max(0, Math.min(1-f.h, d.y+dy)) };
      return { ...f, w: Math.max(0.08, Math.min(0.95-d.x, d.w+dx)), h: Math.max(0.035, Math.min(0.9-d.y, d.h+dy)) };
    }));
  }
  function endDesignerDrag() { dragRef.current = null; }


  useEffect(() => {
    fetch('/api/gmail/status')
      .then((r) => r.json())
      .then((d) => setConnected(d.connected))
      .catch(() => {});
  }, []);

  function downloadTemplate() {
    const data = [
      {
        Name: 'Rahul Sharma',
        Email: 'rahul@example.com',
        Event: 'Annual Tech Fest',
        Date: '15 December 2026',
      },
      {
        Name: 'Priya Patil',
        Email: 'priya@example.com',
        Event: 'Annual Tech Fest',
        Date: '15 December 2026',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Participants');
    XLSX.writeFile(workbook, 'Certify-Participants-Template.xlsx');
  }

  async function handleExcelUpload(selected: File | null) {
    if (!selected) return;

    setMessage('');
    setResults([]);

    try {
      const buffer = await selected.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
      });

      const parsed = raw.map((row) => {
        const normalized: Participant = {};

        Object.entries(row).forEach(([key, value]) => {
          normalized[key.trim()] = String(value ?? '').trim();
        });

        return normalized;
      });

      if (!parsed.length) {
        throw new Error('The Excel sheet has no participant rows.');
      }

      const first = parsed[0];
      const keys = Object.keys(first);

      const nameKey = keys.find((k) =>
        ['name', 'full name', 'participant name'].includes(k.toLowerCase())
      );

      const emailKey = keys.find((k) =>
        ['email', 'email address', 'recipient email'].includes(k.toLowerCase())
      );

      if (!nameKey || !emailKey) {
        throw new Error(
          'Excel must contain Name and Email columns. Download our template.'
        );
      }

      const valid = parsed.filter(
        (row) =>
          row[nameKey] &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row[emailKey])
      );

      if (!valid.length) {
        throw new Error('No valid participant email addresses found.');
      }

      const normalized = valid.map((row) => ({
        ...row,
        Name: row[nameKey!],
        Email: row[emailKey!],
      }));

      setParticipants(normalized);
      setExcelName(selected.name);
      setMessage(
        `${normalized.length} valid participants imported. ${
          parsed.length - valid.length
        } invalid/empty rows skipped.`
      );
    } catch (error) {
      setParticipants([]);
      setMessage(
        error instanceof Error ? error.message : 'Excel import failed.'
      );
    }
  }

  function personalize(text: string, participant: Participant) {
    return text.replace(/\{([^}]+)\}/g, (_, key: string) => {
      const value = participant[key] ?? participant[
        Object.keys(participant).find(
          (k) => k.toLowerCase() === key.toLowerCase()
        ) ?? ''
      ];

      return value || '';
    });
  }


async function sendBulk() {
  if (!connected) {
    setMessage("Connect Gmail before sending.");
    return;
  }

  if (!participants.length) {
    setMessage("Upload a valid Excel participant sheet first.");
    return;
  }

  if (!file) {
    setMessage("Upload a certificate template in PDF, JPG, or PNG format.");
    return;
  }

  if (file.size > 20 * 1024 * 1024) {
    setMessage("Certificate template must be under 20 MB.");
    return;
  }

  setBusy(true);
  setMessage("");
  setResults([]);

  const sentResults: { email: string; status: string }[] = [];

  try {
    for (let i = 0; i < participants.length; i++) {
      const person = participants[i];
      const email = person.Email;

      setProgress(
        `Generating certificate ${i + 1}/${participants.length} for ${email}`
      );

      try {
        // Generate unique certificate for this participant
        const personalizedPdf = await createPersonalizedCertificate(
          file,
          person,
          designerFields
        );

        const safeName = (person.Name || "Participant")
          .replace(/[^a-z0-9-_]/gi, "_");

        setProgress(
          `Sending ${i + 1}/${participants.length} to ${email}`
        );

        const res = await fetch("/api/gmail/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to: email,
            subject: personalize(subject, person),
            body: personalize(body, person),
            pdfBase64: personalizedPdf,
            filename: `${safeName}-certificate.pdf`,
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Email sending failed");
        }

        sentResults.push({
          email,
          status: "Sent",
        });
      } catch (error) {
        sentResults.push({
          email,
          status:
            error instanceof Error ? error.message : "Failed",
        });
      }

      setResults([...sentResults]);
    }

    const successCount = sentResults.filter(
      (r) => r.status === "Sent"
    ).length;

    const failureCount = sentResults.length - successCount;

    setMessage(
      `Completed: ${successCount} sent, ${failureCount} failed.`
    );
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Bulk sending failed."
    );
  } finally {
    setBusy(false);
    setProgress("");
  }
}

  return (
    <main>
      <style jsx global>{`
        .designer-workspace .section-head p{margin:6px 0 0;color:#7b8493;font-size:13px}.designer-actions{display:flex;gap:8px;flex-wrap:wrap}.designer-actions button,.stage-toolbar button{border:1px solid #dfe3e9;background:#fff;border-radius:9px;padding:9px 12px;cursor:pointer}.designer-shell{display:grid;grid-template-columns:240px minmax(0,1fr);gap:16px;margin-top:18px}.designer-tools{border:1px solid #e5e7eb;border-radius:14px;padding:14px;background:#fafbfc;min-width:0}.designer-tools>strong{display:block;margin-bottom:10px}.layer{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:1px solid transparent;background:transparent;border-radius:8px;padding:9px;cursor:pointer;margin:3px 0}.layer small{margin-left:auto;color:#8a92a0}.layer.active{background:#fff;border-color:#b9c9f5;box-shadow:0 0 0 2px #eaf0ff}.field-properties{border-top:1px solid #e4e7ec;margin-top:14px;padding-top:14px;display:grid;gap:10px}.field-properties label{display:grid;gap:5px;font-size:12px;color:#6b7280}.field-properties input:not([type=checkbox]),.field-properties select{width:100%;min-width:0;border:1px solid #d7dce3;border-radius:7px;padding:7px;background:white;color:#222}.field-properties input[type=color]{height:34px;padding:2px}.field-properties input[type=range]{width:100%}.checkline{display:flex!important;align-items:center;grid-template-columns:auto 1fr}.delete-layer{border:0;background:#fff0f0;color:#b42318;border-radius:7px;padding:8px;cursor:pointer}.designer-stage{min-width:0;border:1px solid #e3e6ec;border-radius:14px;background:#f1f3f6;overflow:hidden}.stage-toolbar{display:flex;justify-content:space-between;align-items:center;background:white;border-bottom:1px solid #e5e7eb;padding:10px 14px;font-size:12px;color:#667085}.stage-toolbar>div{display:flex;align-items:center;gap:8px}.stage-toolbar button{padding:3px 9px}.stage-viewport{padding:20px;overflow:auto;max-height:700px;display:flex;justify-content:center;align-items:flex-start}.pdf-design-page{position:relative;flex:none;max-width:100%;background:white;box-shadow:0 5px 25px #10182822;touch-action:none}.pdf-background{position:absolute;inset:0;width:100%;height:100%;display:block}.design-textbox{position:absolute;display:flex;align-items:center;justify-content:center;outline:1px dashed #4b7bec;cursor:move;user-select:none;overflow:visible;line-height:1.15;white-space:nowrap;background:transparent;padding:0 3px;box-sizing:border-box}.design-textbox.chosen{outline:2px solid #2563eb;z-index:5}.textbox-label{position:absolute;top:-18px;left:0;background:#2563eb;color:white;font:10px/16px sans-serif;padding:0 5px;border-radius:3px;pointer-events:none}.sample-text{width:100%;overflow:hidden;text-overflow:clip}.resize-grip{position:absolute;right:-5px;bottom:-5px;width:11px;height:11px;background:#2563eb;border:2px solid white;border-radius:2px;padding:0;cursor:nwse-resize;touch-action:none}.designer-tip{font-size:12px;color:#7b8493;margin:0;padding:0 16px 14px}.designer-workspace .upload{margin-top:12px}@media(max-width:800px){.designer-shell{grid-template-columns:1fr}.designer-tools{order:2}.stage-viewport{padding:8px}}
      `}</style>
      <div className="top">
        <div className="brand">
          <div className="logo">C</div>
          <div>
            <h1>Certify</h1>
            <p>Local certificate studio</p>
          </div>
        </div>
        <span className={connected ? 'pill ok' : 'pill'}>
          {connected ? 'Gmail connected' : 'Gmail not connected'}
        </span>
      </div>

      <section className="hero">
        <div>
          <span className="eyebrow">CERTIFICATE WORKFLOW</span>
          <h2>
            Recognition,
            <br />
            <em>at scale.</em>
          </h2>
          <p>Import participants, attach certificates and deliver through Gmail.</p>
          <a className="connect" href="/api/auth/google/start">
            {connected ? 'Reconnect Gmail' : 'Connect Gmail with OAuth'} ↗
          </a>
        </div>
        <div className="hero-art">
          <div className="paper">
            <div className="seal">✦</div>
            <small>CERTIFICATE OF</small>
            <strong>Achievement</strong>
            <i></i>
            <span>Presented with distinction</span>
            <b>✧</b>
          </div>
        </div>
      </section>

      <section className="workspace designer-workspace">
        <div className="section-head"><div><span className="eyebrow">DESIGN STUDIO</span><h3>Place text visually</h3><p>Click a text box, drag it to position, and pull its corner to resize.</p></div><div className="designer-actions"><button type="button" onClick={addDesignerField}>＋ Add text box</button><button type="button" onClick={saveDesignerLayout}>Save design</button></div></div>
        <label className="upload">Upload certificate template (PDF, JPG, PNG) to preview and design
          <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={e => setFile(e.target.files?.[0] || null)} />
          <small>{file?.name || "Choose a PDF, JPG, or PNG. Preview and text placement run locally."}</small>
        </label>
        {file && <div className="designer-shell">
          <aside className="designer-tools">
            <strong>Text layers</strong>
            {designerFields.map(f => <button type="button" key={f.id} className={f.id===selectedFieldId?"layer active":"layer"} onClick={()=>setSelectedFieldId(f.id)}><span>▤</span>{f.label}<small>{f.key}</small></button>)}
            {selectedField && <div className="field-properties"><b>Selected text</b>
              <label>Excel column / value<select value={selectedField.key} onChange={e=>updateSelected({key:e.target.value})}><option>Name</option><option>Event</option><option>Date</option><option>Email</option></select></label>
              <label>Layer name<input value={selectedField.label} onChange={e=>updateSelected({label:e.target.value})}/></label>
              <label>Font size <input type="range" min="8" max="56" value={selectedField.fontSize} onChange={e=>updateSelected({fontSize:Number(e.target.value)})}/><small>{selectedField.fontSize}px</small></label>
              <label>Text color<input type="color" value={selectedField.color} onChange={e=>updateSelected({color:e.target.value})}/></label>
              <label>Alignment<select value={selectedField.align} onChange={e=>updateSelected({align:e.target.value as DesignerField["align"]})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
              <label className="checkline"><input type="checkbox" checked={selectedField.bold} onChange={e=>updateSelected({bold:e.target.checked})}/> Bold</label>
              <label className="checkline"><input type="checkbox" checked={selectedField.italic} onChange={e=>updateSelected({italic:e.target.checked})}/> Italic</label>
              <button type="button" className="delete-layer" onClick={()=>{setDesignerFields(p=>p.filter(f=>f.id!==selectedFieldId));setSelectedFieldId(designerFields.find(f=>f.id!==selectedFieldId)?.id||"")}}>Delete selected layer</button>
            </div>}
          </aside>
          <div className="designer-stage"><div className="stage-toolbar"><span>Page 1 · PDF canvas</span><div><button type="button" onClick={()=>setZoom(z=>Math.max(60,z-10))}>−</button><span>{zoom}%</span><button type="button" onClick={()=>setZoom(z=>Math.min(140,z+10))}>＋</button></div></div>
            <div className="stage-viewport"><div className="pdf-design-page" ref={previewWrapRef} style={{width:`${zoom}%`,aspectRatio:`${pdfPageSize.width}/${pdfPageSize.height}`}} onPointerMove={onDesignerPointerMove} onPointerUp={endDesignerDrag} onPointerCancel={endDesignerDrag}>
              <canvas ref={canvasRef} className="pdf-background" />
              {designerFields.map(f=><div key={f.id} className={`design-textbox ${f.id===selectedFieldId?"chosen":""}`} style={{left:`${f.x*100}%`,top:`${f.y*100}%`,width:`${f.w*100}%`,height:`${f.h*100}%`,fontSize:`${Math.max(8,f.fontSize*zoom/100)}px`,color:f.color,fontWeight:f.bold?700:400,fontStyle:f.italic?"italic":"normal",textAlign:f.align}} onPointerDown={e=>onFieldPointerDown(e,f,"move")}><span className="textbox-label">{f.key}</span><span className="sample-text">{(participants[0]?.[f.key] || (f.key==="Name"?"Aarav Sharma":f.key==="Event"?"Annual Tech Fest":f.key==="Date"?"15 December 2026":f.label))}</span><button type="button" className="resize-grip" aria-label="Resize text box" onPointerDown={e=>onFieldPointerDown(e,f,"resize")}/></div>)}
            </div></div><p className="designer-tip">Text layers export with transparent backgrounds, so the certificate artwork remains visible. Place text over suitable blank areas.</p>
          </div>
        </div>}
      </section>

      <section className="workspace">
        <div className="section-head">
          <div>
            <span className="eyebrow">01 / PARTICIPANTS</span>
            <h3>Import Excel sheet</h3>
          </div>
          <button onClick={downloadTemplate}>Download Excel template ↓</button>
        </div>

        <label className="upload">
          Upload participants (.xlsx, .xls, .csv)
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => handleExcelUpload(e.target.files?.[0] || null)}
          />
          <small>
            {excelName || 'Required columns: Name and Email. Additional columns can personalize your message.'}
          </small>
        </label>

        {participants.length > 0 && (
          <>
            <p>{participants.length} participants loaded</p>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Event</th>
                  </tr>
                </thead>
                <tbody>
                  {participants.slice(0, 8).map((p, i) => (
                    <tr key={`${p.Email}-${i}`}>
                      <td>{i + 1}</td>
                      <td>{p.Name}</td>
                      <td>{p.Email}</td>
                      <td>{p.Event || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {participants.length > 8 && (
                <small>Showing first 8 of {participants.length} participants.</small>
              )}
            </div>
          </>
        )}
      </section>

      <section className="workspace">
        <div className="section-head">
          <div>
            <span className="eyebrow">02 / DELIVERY</span>
            <h3>Email & certificate</h3>
          </div>
        </div>

        <div className="form">
          <label className="wide">
            Email subject
            <input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>

          <label className="wide">
            Message
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <small>
              Personalization supported: {'{Name}'}, {'{Email}'}, {'{Event}'},
              {'{Date}'}, and any matching Excel column.
            </small>
          </label>


          <div className="wide actions">
            <button onClick={sendBulk} disabled={!connected || !participants.length || busy}>
              {busy ? 'Sending…' : `Send to ${participants.length} participants →`}
            </button>
            <span>
              Sends one email per participant using Gmail API.
            </span>
          </div>

          {progress && <p className="wide notice">{progress}</p>}
          {message && <p className="wide notice">{message}</p>}
        </div>

        {results.length > 0 && (
          <>
            <h3>Delivery results</h3>
            <table>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={`${r.email}-${i}`}>
                    <td>{r.email}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <footer>
        <span>Certify · local-first</span>
        <span>Your files stay on this machine unless you send them.</span>
      </footer>
    </main>
  );
}
