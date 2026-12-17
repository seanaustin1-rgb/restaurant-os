// Bottle360 writes uncompressed, single-disk ZIPs with a final manifest.
// Read slices of the original File so a batch never expands in memory.
export type Candidate = {
  id: string;
  name: string;
  jpeg: Blob;
  source: string;
  automatic: boolean;
  updatedAt: string;
};
const decoder = new TextDecoder("utf-8", { fatal: true });
const invalid = () =>
  new Error("Choose an intact, original Bottle360 Quick Photo ZIP.");
const crcTable = Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
async function checked(file: Blob, expected: number) {
  const data = new Uint8Array(await file.arrayBuffer());
  let c = -1;
  for (const b of data) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  if (~c >>> 0 !== expected) throw invalid();
  return data;
}
export async function unpack(file: Blob, source: string): Promise<Candidate[]> {
  if (file.size < 22 || file.size > 300_000_000) throw invalid();
  const end = new DataView(await file.slice(-22).arrayBuffer());
  const count = end.getUint16(10, true),
    start = end.getUint32(16, true),
    size = end.getUint32(12, true);
  if (
    end.getUint32(0, true) !== 0x06054b50 ||
    count < 2 ||
    count > 401 ||
    start + size !== file.size - 22 ||
    size > 100000
  )
    throw invalid();
  const dir = new DataView(await file.slice(start, start + size).arrayBuffer());
  const parts = new Map<string, { blob: Blob; crc: number }>();
  let p = 0,
    offset = 0;
  for (let i = 0; i < count; i++) {
    if (
      p + 46 > size ||
      dir.getUint32(p, true) !== 0x02014b50 ||
      dir.getUint16(p + 8, true) ||
      dir.getUint16(p + 10, true) ||
      dir.getUint32(p + 42, true) !== offset
    )
      throw invalid();
    const len = dir.getUint32(p + 24, true),
      n = dir.getUint16(p + 28, true),
      crc = dir.getUint32(p + 16, true);
    if (
      !len ||
      len > 3000000 ||
      len !== dir.getUint32(p + 20, true) ||
      p + 46 + n > size ||
      offset + 30 + n + len > start
    )
      throw invalid();
    const name = decoder.decode(new Uint8Array(dir.buffer, p + 46, n));
    if (
      parts.has(name) ||
      !/^(manifest\.json|[a-z0-9-]{1,128}\.jpg)$/.test(name)
    )
      throw invalid();
    const local = new DataView(
      await file.slice(offset, offset + 30 + n).arrayBuffer(),
    );
    if (
      local.getUint32(0, true) !== 0x04034b50 ||
      local.getUint32(6, true) ||
      local.getUint32(14, true) !== crc ||
      local.getUint32(18, true) !== len ||
      local.getUint32(22, true) !== len ||
      local.getUint32(26, true) !== n ||
      decoder.decode(new Uint8Array(local.buffer, 30)) !== name
    )
      throw invalid();
    offset += 30 + n;
    parts.set(name, {
      blob: file.slice(offset, offset + len, "image/jpeg"),
      crc,
    });
    offset += len;
    p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  const manifest = parts.get("manifest.json");
  if (
    !manifest ||
    manifest.blob.size > 256000 ||
    p !== size ||
    offset !== start
  )
    throw invalid();
  const meta = JSON.parse(
    decoder.decode(await checked(manifest.blob, manifest.crc)),
  );
  if (
    meta?.version !== 1 ||
    meta.type !== "front-photo" ||
    !Array.isArray(meta.photos) ||
    meta.photos.length !== count - 1
  )
    throw invalid();
  const results: Candidate[] = [];
  for (const row of meta.photos) {
    const part = parts.get(row?.file);
    if (
      !part ||
      typeof row.id !== "string" ||
      row.file !== row.id + ".jpg" ||
      typeof row.name !== "string" ||
      row.name.length > 300
    )
      throw invalid();
    parts.delete(row.file);
    const data = await checked(part.blob, part.crc);
    if (data[0] !== 255 || data[1] !== 216 || data[2] !== 255) throw invalid();
    results.push({
      id: row.id,
      name: row.name,
      jpeg: part.blob,
      source,
      automatic: row.catalogMatch !== false && !row.id.startsWith("local-"),
      updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : "",
    });
  }
  return results;
}
export type Listing = { slug: string; name: string; version?: string };
export function prepare(files: Candidate[], listings: Listing[]) {
  const lookup = new Map(listings.map((b) => [b.slug, b]));
  const seen = new Set<string>(),
    duplicates = new Set<string>();
  for (const f of files) {
    if (seen.has(f.id)) duplicates.add(f.id);
    seen.add(f.id);
  }
  return files.map((f) => {
    const target = f.automatic ? lookup.get(f.id) : undefined;
    const duplicate = duplicates.has(f.id);
    return {
      ...f,
      slug: target?.slug ?? "",
      selected: !!target && !target.version && !duplicate,
      duplicate,
      done: false,
      error: "",
    };
  });
}
export async function sendPhoto(file: Blob, bottle: Listing): Promise<string> {
  const q = new URLSearchParams({ slug: bottle.slug });
  if (bottle.version) q.set("replace", bottle.version);
  const res = await fetch("/admin/spirit-vault/photos/upload?" + q, {
    method: "POST",
    body: file,
    headers: { "x-vault-photo": "front" },
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Check your sign-in and retry.");
  const result = await res.json();
  if (!res.ok || typeof result.version !== "string" || !result.version)
    throw Error(result.error || "Upload not confirmed.");
  return result.version;
}
