// The printed Echo's Reserve menu: legal, two-sided, in the layout Sean approved
// December 11, 2026. Rows come from loadPrintedMenu(); this file only lays them out.
import type { MenuRow } from "./printed-menu";

// Flavored whiskeys stay out of the Vault but belong on the printed menu.
// Toast is the price source (export of December 14, 2026). Edit here when a price
// changes; the change flags the menu for reprinting like any other.
const DESSERT: [string, number][] = [
  ["Blackland Brown Sugar Pecan", 9.5], ["Blackland Texpresso", 9.5], ["Crown Royal Peach", 8.5],
  ["Crown Royal Regal Apple", 8.5], ["Crown Royal Salted Caramel", 8.5], ["Crown Royal Vanilla", 8.5],
  ["Dubliner Honeycomb", 9.25], ["Jack Daniel's Tennessee Blackberry", 8], ["Jack Daniel's Tennessee Honey", 8],
  ["Screwball Peanut Butter", 8], ["Wild Turkey American Honey", 8.75], ["Yukon Jack", 8],
];
export const DESSERT_ROWS: MenuRow[] = DESSERT.map(([name, price]) => ({
  id: `dessert:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, kind: "spirit", name, category: "Dessert Whiskey",
  description: "", price, serving: "1.5 oz", availability: "", pours: [],
}));

type Section = { title: string; eyebrow?: string; subs?: string[]; trim?: RegExp };
const FRONT: Section[] = [
  { title: "Bourbon", eyebrow: "American whiskey", trim: /(\s+Kentucky)?(\s+Straight)?\s+Bourbon(\s+Whiskey)?$/i },
  { title: "Rye", trim: /(\s+Kentucky)?(\s+Straight)?\s+Rye(\s+Whiske?y)?$/i },
  { title: "Tennessee & American", trim: /\s+Whiske?y$/i },
  { title: "Scotch & Irish", eyebrow: "World whiskey", subs: ["Scotch", "Irish", "Canadian & Japanese"], trim: /\s+(Scotch|Irish)?(\s*Whiske?y)?$/i },
];
const BACK: Section[] = [
  { title: "Tequila & Mezcal", subs: ["Blanco & Silver", "Reposado", "Añejo & Cristalino", "Mezcal"], trim: /(\s+Tequila)?\s+(Blanco|Silver|Reposado|Añejo|Tequila|Mezcal)$/i },
  { title: "Gin", trim: /\s+Gin$/i },
  { title: "Rum", trim: /\s+Rum$/i },
  { title: "Vodka", trim: /\s+Vodka$/i },
  { title: "Amari, Aperitivo & Vermouth", subs: ["Amari", "Aperitivo", "Vermouth", "Digestivo"], trim: /\s+(Amaro|Aperitivo|Vermouth|Fernet)$/i },
  { title: "More Spirits" },
];

/** Section and subsection for a Vault category. Unknown categories print under
 *  More Spirits, so a new category is never silently left off the menu. */
export function menuPlace(category: string, style = ""): [section: string, sub: string] {
  const c = category.trim().toLowerCase();
  const has = (...words: string[]) => words.some(w => c.includes(w));
  if (c === "bourbon" || c === "rye") return [c === "rye" ? "Rye" : "Bourbon", ""];
  if (c === "scotch") return ["Scotch & Irish", "Scotch"];
  if (c === "irish") return ["Scotch & Irish", "Irish"];
  if (c === "canadian" || c === "japanese") return ["Scotch & Irish", "Canadian & Japanese"];
  if (has("tennessee", "american") || c === "blended") return ["Tennessee & American", ""];
  if (has("agave", "tequila", "mezcal")) {
    const s = `${c} ${style.toLowerCase()}`;
    return ["Tequila & Mezcal", s.includes("mezcal") ? "Mezcal" : s.includes("reposado") ? "Reposado"
      : /añejo|anejo|cristalino/.test(s) ? "Añejo & Cristalino" : "Blanco & Silver"];
  }
  if (c === "gin" || c === "rum" || c === "vodka") return [c[0].toUpperCase() + c.slice(1), ""];
  const amari = "Amari, Aperitivo & Vermouth";
  if (has("amaro", "amari")) return [amari, "Amari"];
  if (has("aperitivo")) return [amari, "Aperitivo"];
  if (has("vermouth")) return [amari, "Vermouth"];
  if (has("digestivo")) return [amari, "Digestivo"];
  return ["More Spirits", ""];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sortKey = (s: string) => s.replace(/^The\s+/i, "");
const byName = (a: { name: string }, b: { name: string }) => sortKey(a.name).localeCompare(sortKey(b.name), "en", { numeric: true });

/** Drop words the heading already says ("Buffalo Trace Kentucky Straight Bourbon"),
 *  unless that would leave two bottles in the group with the same name. */
export function shortNames<T extends { name: string }>(rows: T[], trim?: RegExp): T[] {
  if (!trim) return [...rows].sort(byName);
  const short = rows.map(r => r.name.replace(trim, "").trim() || r.name);
  const count = new Map<string, number>();
  short.forEach(n => count.set(n.toLowerCase(), (count.get(n.toLowerCase()) ?? 0) + 1));
  return rows.map((r, i) => ({ ...r, name: count.get(short[i].toLowerCase()) === 1 ? short[i] : r.name })).sort(byName);
}

export function menuSheetHtml({ venue, version, rows, styles }: {
  venue: string; version: string; rows: MenuRow[]; styles?: ReadonlyMap<string, string>;
}) {
  const flights = rows.filter(r => r.kind === "flight").sort(byName);
  const dessert = rows.filter(r => r.kind === "spirit" && r.category === "Dessert Whiskey").sort(byName);
  const groups = new Map<string, MenuRow[]>();
  const servings = new Map<string, number>();
  for (const row of rows) {
    if (row.kind !== "spirit") continue;
    servings.set(row.serving, (servings.get(row.serving) ?? 0) + 1);
    if (row.category === "Dessert Whiskey") continue;
    const key = menuPlace(row.category, styles?.get(row.id)).join("|");
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  // The usual pour is stated once in the footer; only exceptions carry their own.
  const pour = [...servings].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const item = (r: MenuRow) => {
    const tag = [r.serving !== pour ? r.serving : "", /^(currently )?(in stock|available)$/i.test(r.availability) ? "" : r.availability].filter(Boolean).join(" · ");
    return `<div class="row"><span>${esc(r.name.replace(/\bUS\*1\b/g, "US 1"))}${tag ? `<em class="tag">${esc(tag)}</em>` : ""}</span><b>${r.price.toFixed(2)}</b></div>`;
  };
  const section = (s: Section) => {
    const parts = (s.subs ?? [""]).map(sub => {
      const list = groups.get(`${s.title}|${sub}`);
      return list ? `${sub ? `<h3>${esc(sub)}</h3>` : ""}${shortNames(list, s.trim).map(item).join("")}` : "";
    }).join("");
    return parts && `<section class="${s.title === "Rye" ? "next" : ""}"><div class="head">${s.eyebrow ? `<p class="mono">— ${esc(s.eyebrow)}</p>` : ""}<h2>${esc(s.title)}</h2></div>${parts}</section>`;
  };
  const foot = `<footer class="mono"><span>Echo's Reserve · ${esc(venue)}</span><span>${pour ? `${esc(pour)} pours${rows.some(r => r.serving !== pour && r.kind === "spirit") ? " unless noted" : ""}` : ""}</span></footer>`;
  const band = (title: string, body: string) => body && `<div class="band"><h2>${title}</h2><div class="cols">${body}</div></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Echo's Reserve spirit menu</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;1,400&family=EB+Garamond:ital,wght@0,400;1,400&family=DM+Mono&display=swap" rel="stylesheet">
<style>
@page{size:8.5in 14in;margin:0}
*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{margin:0;background:#49443e;color:#1c1810}
nav{padding:14px;color:white;font:16px/1.5 system-ui;text-align:center}nav button{padding:10px 20px;font:inherit}
.sheet{--s:1;width:8.5in;height:14in;margin:0 auto 24px;padding:30px 56px 36px;background:white;display:flex;flex-direction:column;overflow:hidden;font:calc(13px*var(--s))/calc(14px*var(--s)) 'EB Garamond',Georgia,serif}
h1,h2,h3,p{margin:0;font-weight:400}h1,h2{font-family:'Playfair Display',Georgia,serif}
.mono,h3,.tag{font-family:'DM Mono',monospace;text-transform:uppercase}
.mono{font-size:10px;line-height:14px;letter-spacing:.22em;color:#8a6414}
header{text-align:center;border-bottom:1px solid #b8862a;padding-bottom:10px;margin-bottom:12px}
header .mono{letter-spacing:.32em}h1{font-size:46px;line-height:1;margin:4px 0 2px}.back h1{font-size:38px}
.motto{font-size:16px;line-height:18px;font-style:italic;color:#5a5046}
.cols{columns:2;column-gap:44px;column-rule:1px solid #d9c49a}
.main{flex:1;min-height:0}.next{break-before:column}
section{margin-bottom:calc(11px*var(--s))}
.head{break-inside:avoid;break-after:avoid}
h2{font-size:calc(24px*var(--s));line-height:1.1;font-style:italic;border-bottom:1px solid #b8862a;padding:2px 0 5px;margin-bottom:6px}
h3{font-size:9.5px;line-height:12px;letter-spacing:.18em;color:#5a5046;margin:calc(8px*var(--s)) 0 3px;break-after:avoid}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;break-inside:avoid}
.row b{font-weight:400;white-space:nowrap;font-variant-numeric:oldstyle-nums tabular-nums}
.tag{font-size:9px;font-style:normal;letter-spacing:.1em;color:#8a6414;margin-left:6px}
.band{border-top:1px solid #b8862a;padding-top:8px;margin-top:8px}
.flight{break-inside:avoid;margin-bottom:4px}.flight p{font-style:italic;color:#5a5046}.flight .tag{font:inherit;letter-spacing:0;text-transform:none}.brief .flight{margin:0}.brief .flight p{display:none}
footer{display:flex;justify-content:space-between;border-top:1px solid #b8862a;padding-top:8px;margin-top:8px}
footer.mono{font-size:9px;letter-spacing:.2em;color:#5a5046}
@media print{body{background:white}nav{display:none}.sheet{margin:0;break-after:page}.sheet:last-of-type{break-after:auto}}
</style></head><body>
<nav><button disabled onclick="print()">Print menu</button> Legal (8.5 × 14) · Two-sided, flip on long edge · Margins none · Actual size · Headers and footers off<br>Version ${esc(version.slice(0, 8))} <output role="status"></output></nav>
<div class="sheet"><header><p class="mono">— Spirits · Whiskey</p><h1>Echo's Reserve</h1><p class="motto">This is not an inventory. It is an invitation.</p></header>
<div class="cols main">${FRONT.map(section).join("")}</div>${band("Dessert Whiskey", dessert.map(item).join(""))}${foot}</div>
<div class="sheet back"><header><p class="mono">— Spirits · Agave · Gin · Rum · Vodka</p><h1>Echo's Reserve</h1></header>
<div class="cols main">${BACK.map(section).join("")}</div>${band("Tasting Flights", flights.map(f =>
    `<div class="flight"><div class="row"><span>${esc(f.name)}<em class="tag">${esc(f.serving)}</em></span><b>${f.price.toFixed(2)}</b></div><p>${esc(f.pours.join(" · "))}</p></div>`).join(""))}${foot}</div>
<script>
// Shrink each side only as far as it needs. Flight lineups go before the type gets small,
// and printing is refused rather than cutting bottles off.
if(self!==top)document.querySelector('nav button').hidden=true;
document.fonts.ready.then(()=>{let over=[];document.querySelectorAll('.sheet').forEach((p,i)=>{
const m=p.querySelector('.main'),bad=()=>m.scrollWidth>m.clientWidth+1||p.scrollHeight>p.clientHeight+1;
const fit=min=>{let s=1;p.style.setProperty('--s','1');while(bad()&&s>min){s-=.01;p.style.setProperty('--s',s.toFixed(2))}};
fit(.92);if(bad()){p.classList.add('brief');fit(.82)}
if(bad())over.push(i?'back':'front')});
document.querySelector('nav button').disabled=over.length>0;
document.querySelector('output').textContent=over.length?'Too many items to fit on the '+over.join(' and ')+'. Unpublish some before printing.':''})
</script></body></html>`;
}
