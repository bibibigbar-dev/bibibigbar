import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { isSupabaseConfigured, supabaseProjectUrl } from "@/lib/blog/config";

const MAX_BYTES = 12 * 1024 * 1024;
const BUCKET = "household-paystubs";

const allowedTypes: Record<string, { ext: string; matches?: (bytes: Uint8Array) => boolean }> = {
  "application/pdf": {
    ext: "pdf",
    matches: (bytes) => ascii(bytes, 0, 4) === "%PDF",
  },
  "image/jpeg": {
    ext: "jpg",
    matches: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  "image/png": {
    ext: "png",
    matches: (bytes) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47,
  },
  "image/webp": {
    ext: "webp",
    matches: (bytes) =>
      bytes.length > 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP",
  },
};

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.slice(start, end));
}

function storageHeaders(contentType?: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(contentType ? { "Content-Type": contentType, "cache-control": "private, max-age=31536000" } : {}),
  };
}

function detectMime(bytes: Uint8Array, fallback: string) {
  for (const [mime, kind] of Object.entries(allowedTypes)) {
    if (kind.matches?.(bytes)) return mime;
  }
  if (fallback in allowedTypes) return fallback;
  return null;
}

async function ensureBucket() {
  const response = await fetch(`${supabaseProjectUrl()}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...storageHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({
      id: BUCKET,
      name: BUCKET,
      public: false,
      file_size_limit: MAX_BYTES,
      allowed_mime_types: Object.keys(allowedTypes),
    }),
  });
  if (response.ok || response.status === 409) return;
  const detail = (await response.text()).toLowerCase();
  if (detail.includes("already exists") || detail.includes("duplicate")) return;
  throw new Error("Paystub storage is not ready.");
}

async function putObject(bytes: Uint8Array, contentType: string, objectPath: string) {
  return fetch(`${supabaseProjectUrl()}/storage/v1/object/${BUCKET}/${objectPath}`, {
    method: "POST",
    headers: storageHeaders(contentType),
    body: Buffer.from(bytes),
  });
}

export async function storePaystubFile(file: Blob, fileName: string) {
  if (file.size <= 0) throw new Error("That file is empty.");
  if (file.size > MAX_BYTES) throw new Error("Files must be 12 MB or smaller.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectMime(bytes, file.type || "");
  if (!mime) throw new Error("Use a PDF, JPG, PNG, or WebP file.");

  const now = new Date();
  const objectPath = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${allowedTypes[mime].ext}`;
  const safeName = (fileName || `paystub.${allowedTypes[mime].ext}`).slice(0, 180);

  if (!isSupabaseConfigured()) {
    const destination = path.join(process.cwd(), "private", BUCKET, objectPath);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, bytes);
    return { filePath: objectPath, fileMime: mime, fileName: safeName, bytes };
  }

  let response = await putObject(bytes, mime, objectPath);
  if (response.status === 404 || (await response.clone().text()).toLowerCase().includes("bucket")) {
    await ensureBucket();
    response = await putObject(bytes, mime, objectPath);
  }
  if (!response.ok) throw new Error("Paystub upload failed. Try again.");
  return { filePath: objectPath, fileMime: mime, fileName: safeName, bytes };
}

export async function readPaystubFile(filePath: string) {
  if (!isSupabaseConfigured()) {
    const destination = path.join(process.cwd(), "private", BUCKET, filePath);
    return readFile(destination);
  }

  const response = await fetch(
    `${supabaseProjectUrl()}/storage/v1/object/${BUCKET}/${filePath}`,
    { headers: storageHeaders(), cache: "no-store" }
  );
  if (!response.ok) throw new Error("Could not download that paystub.");
  return Buffer.from(await response.arrayBuffer());
}
