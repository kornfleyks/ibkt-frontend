import zlib from "node:zlib";

// The text of a Word (.docx) file, so a call transcript saved from Meet or Teams as a Word file can be reviewed. A .docx
// is a zip: the text is in word/document.xml. This reads just that one entry with Node's own zlib, so no package is added.
// The file was already checked as a real Office file without macros when it was uploaded (fileSignature.js). Limits
// guard against a zip bomb: the entry may not unpack to more than MAX_BYTES.
//
// docxText(buffer) resolves to the text (paragraphs on separate lines), or throws when the file is not a readable .docx.

const MAX_BYTES = 20 * 1024 * 1024;
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

// The entry `name` of the zip: { method, compressedSize, localOffset } or null.
function findEntry(buffer, name) {
  let eocd = -1;

  // The end record is at the end, followed only by a comment of up to 65535 bytes.
  for (let at = buffer.length - 22; at >= Math.max(0, buffer.length - 22 - 65535); at -= 1) {
    if (buffer.readUInt32LE(at) === EOCD) {
      eocd = at;
      break;
    }
  }

  if (eocd < 0) return null;

  const count = buffer.readUInt16LE(eocd + 10);
  let at = buffer.readUInt32LE(eocd + 16);

  for (let index = 0; index < count && at + 46 <= buffer.length; index += 1) {
    if (buffer.readUInt32LE(at) !== CENTRAL) return null;

    const method = buffer.readUInt16LE(at + 10);
    const compressedSize = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const localOffset = buffer.readUInt32LE(at + 42);

    if (buffer.toString("utf8", at + 46, at + 46 + nameLength) === name) return { method, compressedSize, localOffset };

    at += 46 + nameLength + extraLength + commentLength;
  }

  return null;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === "#") {
      const point = code[1].toLowerCase() === "x" ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);

      return Number.isInteger(point) && point > 0 && point < 0x110000 ? String.fromCodePoint(point) : "";
    }

    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

// The XML of document.xml as plain text: a paragraph or a line break ends a line, a tab is a tab, field codes and deleted
// (tracked) text are dropped.
export function xmlToText(xml) {
  return decode(
    xml
      .replace(/<w:(instrText|delText)[^>]*>[\s\S]*?<\/w:\1>/g, "")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function docxText(buffer) {
  const entry = findEntry(buffer, "word/document.xml");

  if (!entry) throw new Error("This is not a readable Word file.");

  const at = entry.localOffset;

  if (at + 30 > buffer.length || buffer.readUInt32LE(at) !== LOCAL) throw new Error("This is not a readable Word file.");

  const dataStart = at + 30 + buffer.readUInt16LE(at + 26) + buffer.readUInt16LE(at + 28);
  const data = buffer.subarray(dataStart, dataStart + entry.compressedSize);
  let xml;

  if (entry.method === 0) xml = data;
  else if (entry.method === 8) xml = zlib.inflateRawSync(data, { maxOutputLength: MAX_BYTES });
  else throw new Error("This Word file is compressed in a way that cannot be read.");

  if (xml.length > MAX_BYTES) throw new Error("This Word file is too large to read.");

  return xmlToText(xml.toString("utf8"));
}
