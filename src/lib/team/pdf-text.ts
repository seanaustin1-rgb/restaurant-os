export type PdfTextItem = { text: string; x: number; y: number; width: number; size: number };
type Line = { text: string; y: number; right: number; size: number };
// These always start on their own line, whatever the page spacing says.
const LIST_ITEM = /^([•●▪◦‣·*-]|\d+[.)]|[A-Fa-f][.)])\s+\S/;
const OWN_LINE = /^(correct\s+)?(answer|explanation)\s*:/i;

function toLines(items: PdfTextItem[]): Line[] {
  const lines: Line[] = [];
  for (const item of items) {
    const last = lines.at(-1);
    if (last && (!item.text.trim() || Math.abs(item.y - last.y) <= Math.max(item.size, last.size) * 0.5)) {
      last.text += item.text;
      if (item.text.trim()) { last.right = Math.max(last.right, item.x + item.width); last.size = Math.max(last.size, item.size); }
    } else if (item.text.trim()) lines.push({ text: item.text, y: item.y, right: item.x + item.width, size: item.size });
  }
  return lines.map(line => ({ ...line, text: line.text.replace(/\s+/g, " ").trim() }));
}

/** A PDF stores positioned lines, not paragraphs. Rejoin lines that only wrapped at the margin and
 *  keep real breaks, so a lesson reads on a phone and a quiz keeps one item per line. */
export function pdfPagesToText(pages: PdfTextItem[][]): string {
  let text = "", last: Line | undefined, lastWasBullet = false;
  for (const page of pages) {
    const lines = toLines(page), margin = Math.max(0, ...lines.map(line => line.right));
    const gaps = lines.slice(1).map((line, i) => lines[i].y - line.y).filter(gap => gap > 0).sort((a, b) => a - b);
    const usualGap = gaps[Math.floor((gaps.length - 1) / 2)] ?? 0;
    lines.forEach((line, i) => {
      const bullet = /^[•●▪◦‣·]\s+/.test(line.text), shown = bullet ? line.text.replace(/^\S+\s+/, "- ") : line.text;
      const gap = i ? last!.y - line.y : 0;
      const newBlock = !last || LIST_ITEM.test(line.text) || OWN_LINE.test(line.text)
        || Math.abs(line.size - last.size) > 0.1 * last.size
        || (i ? gap <= 0 || gap > usualGap * 1.35 : /[.!?:]["”’)]?$/.test(last.text))
        || last.right < margin * 0.75;
      if (!last) text = shown;
      else if (newBlock) text += (bullet && lastWasBullet ? "\n" : "\n\n") + shown;
      else text += (/\S-$/.test(text) ? "" : " ") + shown;
      if (newBlock) lastWasBullet = bullet;
      last = line;
    });
  }
  return text;
}
