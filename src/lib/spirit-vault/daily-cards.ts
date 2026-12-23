import { createHash, timingSafeEqual } from "node:crypto";
import { appBaseUrl, dayGateEnabled, mayIssueDayCode, qrTargetUrl, todayCode, venueDateKey } from "./day-code";
import { qrSvg } from "./qr";

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The restaurant PC's credential. It only returns today's cards, never admin access. */
export function dailyCardTokenValid(authorization: string | null): boolean {
  const expected = process.env.SPIRIT_VAULT_PRINT_TOKEN?.trim() ?? "";
  if (expected.length < 32 || !authorization?.startsWith("Bearer ")) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(authorization.slice(7)), hash(expected));
}

/** Two half-letter table cards on one portrait sheet; cut across the middle. Null = no code to print. */
export async function dailyCardSheet(restaurantId: string, venueName: string, now = new Date()): Promise<string | null> {
  if (!dayGateEnabled() || !mayIssueDayCode(restaurantId)) return null;
  const qr = await qrSvg(qrTargetUrl("/vault", { withDayCode: true, now }));
  const url = appBaseUrl().replace(/^https?:\/\//, "") + "/vault";
  const date = new Date(venueDateKey(now) + "T12:00:00Z")
    .toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
  const card = `<section class="card">
    <div class="qr">${qr}</div>
    <div class="copy">
      <div class="venue">${esc(venueName)}</div>
      <h1>The Spirit Vault</h1>
      <p class="sub">Every bottle we pour, with tasting notes</p>
      <p class="scan">Scan to explore tonight</p>
      <p class="label">Or enter today's code at<br>${esc(url)}</p>
      <div class="code">${esc(todayCode(now))}</div>
      <p class="wifi">Trouble getting in? Join our guest WiFi and scan again.</p>
      <p class="date">Good for ${esc(date)}</p>
    </div>
  </section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(venueName)} daily Vault cards</title>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=DM+Sans:wght@400;500&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:8.5in;background:#fff;color:#2A2418;font-family:'DM Sans',Arial,sans-serif}
  .print{position:absolute;top:8px;right:8px;padding:8px 14px}
  .card{height:5.48in;padding:.5in .6in;display:flex;align-items:center;gap:.5in}
  .card+.card{border-top:1px dashed #b9ae97}
  .qr{flex:none;width:3in;height:3in}.qr svg{width:100%;height:100%;display:block;shape-rendering:crispEdges}
  .copy{flex:1;text-align:center}
  .venue,.scan,.label,.date{font-family:'Space Mono',Consolas,monospace}
  .venue{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#7A5526}
  h1{font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:42px;line-height:1.1;margin-top:6px}
  .sub{font-family:'Cormorant Garamond',Georgia,serif;font-size:19px;color:#5B513C}
  .scan{font-size:13px;font-weight:700;margin-top:18px;color:#7A5526}
  .label{font-size:11px;line-height:1.5;margin-top:14px}
  .code{font-family:'Space Mono',Consolas,monospace;font-weight:700;font-size:40px;letter-spacing:.14em;color:#7A5526}
  .wifi{font-size:13px;margin-top:10px}.date{font-size:11px;margin-top:10px;color:#5B513C}
  @media print{.print{display:none}@page{size:letter portrait;margin:0}}
</style></head><body><button class="print" onclick="window.print()">Print sheet</button>${card}${card}</body></html>`;
}
