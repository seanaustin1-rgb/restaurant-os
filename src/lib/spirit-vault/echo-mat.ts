import {flightSize,ozLabel} from "./flight-pricing";
import type { FlightView, FlightPourView } from "./flight-view";
import { curatedText } from "./transform";
import { tastingText, type TastingText } from "./tasting";

export type MatPour = Pick<
  FlightPourView,
  "name" | "style" | "proof" | "origin" | "topNotes" | "itemNote" | "taste"
> & { age?: string | null; tasting?: TastingText | null };
type Mat = Pick<FlightView, "name" | "venueName"> & { pours: (MatPour & {pourSizeOz?:number})[] };
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const clean = (s?: string | null) => curatedText(s)?.trim() ?? "";
const brief = (s: string | null) => {
  const text = clean(s);
  if (text.length <= 150) return text;
  const sentence = text.match(/^.{10,150}?[.!?](?:\s|$)/)?.[0]?.trim();
  return sentence || text.slice(0, 147).replace(/\s+\S*$/, "") + "…";
};
const line = (...parts: (string | null)[]) =>
  parts.map(clean).filter(Boolean).join(" · ");
const name = (s: string) => s.replace(/\bUS\s*[★*]?1\b\s*/gi, "");
const roman = ["I", "II", "III", "IV", "V"];

export function echoMat(v: Mat) {
  if (v.pours.length < 2 || v.pours.length > 5)
    throw Error("Choose two to five pours.");
  const columns = v.pours
    .map((p, i) => {
      const notes = line(...p.topNotes);
      const tasting = tastingText(p.tasting);
      const tastingRows = Object.entries(tasting).filter(([, value]) => clean(value));
      // Staff prep suggestions are private. Course copy is entered only in the print preview.
      return `<article><div class="ring">${roman[i]}</div>
    <div class="info"><h2>${esc(name(p.name))}</h2>
    <strong>${esc(line(p.style, p.proof, p.age ?? null, p.origin))}</strong>
    <h3>Tasting profile</h3>${esc(notes || clean(p.taste) || "What stands out on the first sip?")}
    </div><div class="menu"><b>${roman[i]}</b>
    <div contenteditable="plaintext-only">${tastingRows.length ? tastingRows.map(([label, text]) => `<p class="tasting-row"><strong>${esc(label)}</strong> ${esc(brief(text))}</p>`).join("") : '<h2>Tasting notes</h2><div class="lines"></div>'}</div>
    <div class="why" contenteditable="plaintext-only"></div>
    </div></article>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(v.name)}</title>
  <style>
  @page{size:14in 8.5in;margin:.35in .11in .65in .49in}
  *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  body{margin:0;background:#49443e;color:#251b14;font:11pt Georgia,serif;text-align:center}
  nav{padding:14px;color:white;font:16px system-ui}button{padding:10px 20px;margin:0 8px}
  main{width:13.4in;height:7.5in;background:#f6ead2;margin:auto;display:grid;grid-template-rows:.9in 6.05in .55in}
  header,footer{background:#1c1714;color:#fff3dc;display:grid;align-content:center;padding:0 .18in;border-bottom:2px solid #b88d46}
  h1,h2,h3{margin:0}h1{font-size:24pt;line-height:1.1}
  header small,h3,strong,footer{font: bold 8pt system-ui;text-transform:uppercase;letter-spacing:.09em;color:#955128}
  header small,footer{color:#ebc27e;letter-spacing:.18em}
  section{display:flex;padding:.12in .04in 0}
  article{flex:1;min-width:0;padding:0 .08in;overflow-wrap:anywhere}
  .ring{margin:auto;width:2.25in;height:2.25in;border:3px solid #261d17;border-radius:50%;background:#fff7e6;box-shadow:inset 0 0 0 8px #fff7e6,inset 0 0 0 10px #bc924f;display:grid;place-items:center;font:bold 46pt Georgia;color:#963b1a}
  .info,.menu{height:1.82in;padding:.1in .03in;line-height:1.24}
  h2{font-size:13pt;line-height:1.08;margin-bottom:6px}h3{margin:8px 0 4px;color:#923b23}
  .menu{border-top:1px solid #b88d46}.menu b{background:#923b23;color:white;border-radius:50%;display:inline-block;width:26px;line-height:26px;font-size:10pt;margin-bottom:8px}
  .tasting-row{font-size:9pt;line-height:1.25;margin:0 0 7px}.tasting-row strong{font-size:8pt}
  .why{margin-top:7px;font-style:italic}.why:empty:before{content:"Add a pairing note";color:#866537} .lines{height:.66in;background:repeating-linear-gradient(transparent 0 29px,#b99b74 29px 30px)}
  footer{border-top:2px solid #b88d46;border-bottom:0}
  [contenteditable]:hover{outline:1px dashed #ad762e}@media print{.why:empty:before{content:none}[contenteditable]{outline:none!important}nav{display:none}body{background:white}}
  </style><nav><button onclick="print()">Print placemat</button>Legal · Landscape · Actual size · Headers and footers off<br>Click the title, tasting notes or footer to edit this print only. <output></output></nav>
  <main><header><small>${esc(v.venueName || "Spirit Vault")}</small><h1 contenteditable="plaintext-only">${esc(name(v.name))}</h1></header>
  <section>${columns}</section><footer contenteditable="plaintext-only">${v.pours.length} pours · ${ozLabel(v.pours[0]?.pourSizeOz ?? flightSize(v.pours.length))} each · Taste from left to right</footer></main>
  <script>function fit(){let overflow=false;for(const box of document.querySelectorAll('header,.info,.menu,footer')){
    for(let i=0;i<12 && box.scrollHeight>box.clientHeight+1;i++){
      for(const el of [box,...box.querySelectorAll('h1,h2,h3,strong,small,.tasting-row')]){
        el.style.fontSize=Math.max(10.67,parseFloat(getComputedStyle(el).fontSize)-1)+'px'
      }
    }
    if(box.scrollHeight>box.clientHeight+1 || box.scrollWidth>box.clientWidth+1)overflow=true
  }document.querySelector('button').disabled=overflow;document.querySelector('output').textContent=overflow?'Shorten the overflowing content before printing.':'';}fit();document.addEventListener('input',fit)</script></html>`;
}
