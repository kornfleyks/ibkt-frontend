// A small multi-page PDF writer for the adoption contract, written by hand (no library), like
// server/mail/signedAgreementPdf.js but with page breaks. Standard Helvetica, Latin-1 text only. A character outside
// Latin-1 loses its accent where it can ("Lukasz" for the Polish l with a stroke) and is shown as "?" otherwise.
//
// Blocks: { type: "title" | "h2" | "h3" | "p" | "kv" | "table" | "sig" | "gap" ... } (see `layout`). Every page of a draft
// carries a large grey "DRAFT" behind the text, and every page a footer with its number.

const PAGE = { width: 595, height: 842, left: 56, right: 56, top: 60, bottom: 64 };
const TEXT_WIDTH = PAGE.width - PAGE.left - PAGE.right;

// Helvetica character widths (1000 units per em) for codes 32 to 126. Other Latin-1 characters use 556.
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500,
  667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278,
  556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const REPLACEMENTS = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", " ": " ", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "Œ": "OE", "œ": "oe", "ı": "i" };
const inLatin1 = (code) => (code >= 0x20 && code <= 0x7e) || (code >= 0xa1 && code <= 0xff);

export function latin1(text) {
  let out = "";

  for (const ch of String(text ?? "")) {
    const code = ch.codePointAt(0);

    if (REPLACEMENTS[ch]) out += REPLACEMENTS[ch];
    else if (inLatin1(code)) out += ch;
    else if (ch === "\n" || ch === "\t" || ch === "\r") out += " ";
    else {
      const plain = ch.normalize("NFD").replace(/\p{M}/gu, "");

      out += plain && [...plain].every((c) => inLatin1(c.codePointAt(0))) ? plain : "?";
    }
  }

  return out;
}

const escapePdf = (text) => latin1(text).replace(/[\\()]/g, (c) => `\\${c}`);

// The width of a text in points. Bold is a little wider than regular.
export function textWidth(text, size, bold = false) {
  let units = 0;

  for (const ch of latin1(text)) {
    const code = ch.codePointAt(0);

    units += code >= 32 && code <= 126 ? WIDTHS[code - 32] : 556;
  }

  return (units / 1000) * size * (bold ? 1.08 : 1);
}

// The text broken into lines of at most `max` points. A word wider than a line is cut.
export function wrapText(text, size, max, bold = false) {
  const lines = [];

  for (const paragraph of String(text ?? "").split(/\r?\n/)) {
    let line = "";

    for (const word of latin1(paragraph).split(/\s+/).filter(Boolean)) {
      let rest = word;

      while (textWidth(rest, size, bold) > max) {
        let cut = rest.length - 1;

        while (cut > 1 && textWidth(rest.slice(0, cut), size, bold) > max) cut -= 1;

        if (line) {
          lines.push(line);
          line = "";
        }

        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }

      if (line && textWidth(`${line} ${rest}`, size, bold) > max) {
        lines.push(line);
        line = rest;
      } else {
        line = line ? `${line} ${rest}` : rest;
      }
    }

    lines.push(line);
  }

  return lines;
}

const FONT = { regular: "F1", bold: "F2", italic: "F3" };

// Lays the blocks out on pages. Resolves to an array of pages, each a list of drawing operations (strings).
function layout(blocks) {
  const pages = [[]];
  let y = PAGE.height - PAGE.top;

  const ops = () => pages[pages.length - 1];
  const room = (needed) => {
    if (y - needed < PAGE.bottom) {
      pages.push([]);
      y = PAGE.height - PAGE.top;
    }
  };
  const text = (value, { x = PAGE.left, size = 10, font = "regular", gray = 0 } = {}) => {
    ops().push(`BT ${gray} g /${FONT[font]} ${size} Tf 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${escapePdf(value)}) Tj ET`);
  };
  const line = (x1, x2, at, gray = 0.75) => ops().push(`${gray} G 0.5 w ${x1} ${at.toFixed(1)} m ${x2} ${at.toFixed(1)} l S`);

  // A paragraph of wrapped lines in one style; keeps its lines together on a page when it is short.
  function paragraph(value, { size = 10, font = "regular", x = PAGE.left, width = TEXT_WIDTH, leading = size * 1.4, after = size * 0.7, keepTogether = 0 } = {}) {
    const lines = wrapText(value, size, width, font === "bold");

    room(Math.min(lines.length, keepTogether || 2) * leading);

    for (const textLine of lines) {
      room(leading);
      y -= leading;
      text(textLine, { x, size, font });
    }

    y -= after;
  }

  for (const block of blocks) {
    if (block.type === "title") {
      room(60);
      y -= 12;
      text("Itty Bitty Kitty Tails Ltd.", { size: 10, font: "bold", gray: 0.35 });
      y -= 24;
      text(block.text, { size: 20, font: "bold" });
      y -= 8;

      if (block.subtitle) paragraph(block.subtitle, { size: 10, after: 6 });
    } else if (block.type === "h2") {
      room(120);
      y -= 14;
      paragraph(block.text, { size: 13, font: "bold", after: 4, keepTogether: 3 });
      line(PAGE.left, PAGE.width - PAGE.right, y + 2);
      y -= 4;
    } else if (block.type === "h3") {
      room(36);
      y -= 6;
      paragraph(block.text, { size: 11, font: "bold", after: 3, keepTogether: 3 });
    } else if (block.type === "p") {
      paragraph(block.text, { font: block.bold ? "bold" : "regular", keepTogether: 3 });
    } else if (block.type === "kv") {
      const labelWidth = 150;
      const rowLines = (row) => Math.max(wrapText(row[1], 10, TEXT_WIDTH - labelWidth - 8).length, wrapText(row[0], 9.5, labelWidth - 8, true).length);

      // A short block stays on one page.
      room(Math.min(300, block.rows.reduce((sum, row) => sum + rowLines(row) * 14 + 4, 0)));

      for (const [label, value] of block.rows) {
        const valueLines = wrapText(value, 10, TEXT_WIDTH - labelWidth - 8);
        const labelLines = wrapText(label, 9.5, labelWidth - 8, true);
        const count = Math.max(valueLines.length, labelLines.length);

        room(count * 14 + 4);

        const top = y;

        labelLines.forEach((textLine, index) => {
          y = top - 14 * (index + 1);
          text(textLine, { size: 9.5, font: "bold", gray: 0.25 });
        });
        valueLines.forEach((textLine, index) => {
          y = top - 14 * (index + 1);
          text(textLine, { x: PAGE.left + labelWidth });
        });
        y = top - count * 14 - 4;
        line(PAGE.left, PAGE.width - PAGE.right, y + 5, 0.88);
      }

      y -= 4;
    } else if (block.type === "table") {
      const first = 230;

      room(40);
      y -= 4;
      [block.header, ...block.rows].forEach((row, index) => {
        const head = index === 0;
        const secondLines = wrapText(row[1], 10, TEXT_WIDTH - first - 8, head);
        const count = Math.max(secondLines.length, 1);

        room(count * 14 + 4);

        const top = y;

        y = top - 14;
        text(row[0], { size: head ? 9.5 : 10, font: head ? "bold" : "regular", gray: head ? 0.25 : 0 });
        secondLines.forEach((textLine, lineIndex) => {
          y = top - 14 * (lineIndex + 1);
          text(textLine, { x: PAGE.left + first, size: head ? 9.5 : 10, font: head ? "bold" : "regular", gray: head ? 0.25 : 0 });
        });
        y = top - count * 14 - 4;
        line(PAGE.left, PAGE.width - PAGE.right, y + 5, head ? 0.6 : 0.88);
      });
      y -= 6;
    } else if (block.type === "sig") {
      // A signature: a heading, then for each party a typed signature in italics above a rule, with a label under it.
      room(54 + block.parties.length * 62);
      paragraph(block.title, { size: 13, font: "bold", after: 6 });

      for (const party of block.parties) {
        room(62);
        y -= 26;

        if (party.signature) text(party.signature, { size: 16, font: "italic", x: PAGE.left + 4 });

        y -= 6;
        line(PAGE.left, PAGE.left + 260, y, 0.4);
        y -= 12;
        text(party.label, { size: 9, gray: 0.3 });
        y -= 12;

        if (party.detail) text(party.detail, { size: 9, gray: 0.3 });

        y -= 6;
      }
    } else if (block.type === "gap") {
      y -= block.size ?? 10;
    }
  }

  return pages;
}

// { title, subtitle?, blocks, draft?, footer? } -> Buffer of the PDF.
export function renderPdf({ title, subtitle, blocks, draft = false, footer = "" }) {
  const pages = layout([{ type: "title", text: title, subtitle }, ...blocks]);
  const total = pages.length;

  const contents = pages.map((ops, index) => {
    const parts = [];

    if (draft) parts.push("q 0.9 g BT /F2 96 Tf 0.7071 0.7071 -0.7071 0.7071 130 250 Tm (DRAFT) Tj ET Q");

    parts.push(...ops);

    const label = `${footer ? `${footer}   |   ` : ""}Page ${index + 1} of ${total}`;

    parts.push(`BT 0.4 g /F1 8.5 Tf 1 0 0 1 ${PAGE.left} 36 Tm (${escapePdf(label)}) Tj ET`);

    if (draft) parts.push(`BT 0.7 0.1 0.1 rg /F2 9 Tf 1 0 0 1 ${PAGE.left} ${PAGE.height - 34} Tm (DRAFT: to read only, not for signing) Tj ET`);

    return parts.join("\n");
  });

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${6 + index * 2} 0 R`).join(" ")}] /Count ${total} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>",
  ];

  contents.forEach((stream, index) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${7 + index * 2} 0 R >>`);
    // The text inside the stream was made Latin-1 when it was drawn, so the stream is written as it is.
    objects.push(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
  });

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
