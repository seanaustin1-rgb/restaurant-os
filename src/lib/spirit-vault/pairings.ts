/** The catalog supports both text and [icon, label, explanation] pairing rows. */
export function pairingLabels(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(row => {
    const text = typeof row === "string" ? row : Array.isArray(row) && typeof row[1] === "string" ? row[1] : "";
    return text.trim() && !/^pending\b/i.test(text.trim()) ? [text.trim()] : [];
  });
}
