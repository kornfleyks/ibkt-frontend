// A one-page PDF record of a signed Rescue Partner Agreement: who signed, when,
// which version, the fingerprint of the agreement file, and the text of every
// point agreed. It is sent with the full agreement PDF in the signed-copy email.
// Written by hand (no library): standard Helvetica, Latin-1 text only, so any
// other character is shown as "?".

const PAGE = { width: 595, height: 842, margin: 56 };
const MAX_LINES = 48;

const latin1 = (text) => String(text ?? "").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
const escapePdf = (text) => latin1(text).replace(/[\\()]/g, (c) => `\\${c}`);

// Words wrapped to at most `width` characters per line.
function wrap(text, width) {
  const lines = [];
  let line = "";

  for (const word of latin1(text).split(/\s+/).filter(Boolean)) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }

  if (line) lines.push(line);

  return lines;
}

// rows: [{ text, size, bold }] drawn from the top; a blank row has no text.
function content(rows) {
  const parts = ["BT"];
  let y = PAGE.height - PAGE.margin;

  for (const row of rows) {
    y -= row.size * 1.5;

    if (row.text) parts.push(`/${row.bold ? "F2" : "F1"} ${row.size} Tf 1 0 0 1 ${PAGE.margin} ${y.toFixed(1)} Tm (${escapePdf(row.text)}) Tj`);
  }

  parts.push("ET");

  return parts.join("\n");
}

// { name, signedAt (Date), version, fileHash (or null), points: [{ text }] } -> Buffer
export function signedAgreementPdf({ name, signedAt, version, fileHash, points }) {
  const date = new Date(signedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const rows = [
    { text: "Itty Bitty Kitty Tails", size: 11, bold: true },
    { text: "Rescue Partner Agreement: signed copy", size: 18, bold: true },
    { size: 8 },
    { text: `Signed by: ${name}`, size: 11 },
    { text: `Signed on: ${date}`, size: 11 },
    { text: `Agreement version: ${version}`, size: 11 },
    ...(fileHash ? [{ text: `Agreement file fingerprint (SHA-256): ${fileHash.slice(0, 32)}`, size: 9 }, { text: fileHash.slice(32), size: 9 }] : []),
    { size: 8 },
    { text: "Points agreed", size: 13, bold: true },
  ];

  for (const point of points) {
    const lines = wrap(point.text, 92);

    lines.forEach((line, index) => rows.push({ text: index === 0 ? `- ${line}` : `  ${line}`, size: 10 }));
  }

  rows.length = Math.min(rows.length, MAX_LINES);

  const stream = content(rows);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];

  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xref = Buffer.byteLength(pdf, "latin1");

  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
