import { createHash } from "node:crypto";

export type MenuRow = {
  id: string;
  kind: "spirit" | "flight";
  name: string;
  category: string;
  description: string;
  price: number;
  serving: string;
  availability: string;
  pours: string[];
};
export type MenuSnapshot = { version: 1; venue: string; rows: MenuRow[] };
export type MenuPrintRecord = { snapshot: MenuSnapshot; printedAt: string; printedBy: string };

const rowFields = (row: MenuRow) => [row.id, row.kind, row.name, row.category,
  row.description, row.price, row.serving, row.availability, row.pours];

export function menuSignature(snapshot: MenuSnapshot) {
  // Only printed fields count. Sync timestamps, internal notes and row order do not.
  const rows = [...snapshot.rows].sort((a, b) => a.id.localeCompare(b.id, "en"));
  return createHash("sha256").update(JSON.stringify([snapshot.version, snapshot.venue, rows.map(rowFields)])).digest("hex");
}

export function readMenuPrintRecord(settings: unknown): MenuPrintRecord | null {
  const record = (settings as { printed?: MenuPrintRecord } | null)?.printed;
  if (!record || record.snapshot?.version !== 1 || !Array.isArray(record.snapshot.rows)
    || typeof record.snapshot.venue !== "string" || typeof record.printedBy !== "string"
    || typeof record.printedAt !== "string" || !Number.isFinite(Date.parse(record.printedAt))) return null;
  if (record.snapshot.rows.some(row => !row || typeof row.id !== "string"
    || !["spirit", "flight"].includes(row.kind) || typeof row.name !== "string"
    || typeof row.category !== "string" || typeof row.description !== "string"
    || typeof row.price !== "number" || !Number.isFinite(row.price)
    || typeof row.serving !== "string" || typeof row.availability !== "string"
    || !Array.isArray(row.pours) || row.pours.some(p => typeof p !== "string"))) return null;
  return record;
}

export function menuPrintStatus(snapshot: MenuSnapshot, printed: MenuPrintRecord | null) {
  const before = new Map(printed?.snapshot.rows.map(row => [row.id, row]) ?? []);
  const now = new Map(snapshot.rows.map(row => [row.id, row]));
  const added = snapshot.rows.filter(row => !before.has(row.id)).length;
  const removed = [...before.keys()].filter(id => !now.has(id)).length;
  const prices = snapshot.rows.filter(row => before.has(row.id) && before.get(row.id)!.price !== row.price).length;
  const changed = snapshot.rows.filter(row => before.has(row.id)
    && JSON.stringify(rowFields({ ...before.get(row.id)!, price: 0 })) !== JSON.stringify(rowFields({ ...row, price: 0 }))).length;
  return {
    needsPrint: !printed || menuSignature(snapshot) !== menuSignature(printed.snapshot),
    printedAt: printed?.printedAt ?? null,
    added, removed, prices, changed,
  };
}

export type MenuPrintStatus = ReturnType<typeof menuPrintStatus> & {
  reviewFlights: string[];
  revision: string;
};
