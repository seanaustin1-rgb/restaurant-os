import {flightSize,ozLabel} from "./flight-pricing";
import type { FlightView, FlightPourView } from "./flight-view";
import { curatedText } from "./transform";
import { tastingText, type TastingText } from "./tasting";

export type MatPour = Pick<
  FlightPourView,
  "name" | "style" | "proof" | "origin" | "topNotes" | "itemNote" | "taste"
> & { age?: string | null; tasting?: TastingText | null };
type Mat = Pick<FlightView, "name" | "venueName"> & { pours: (MatPour & {pourSizeOz?:number})[]; notice?: string };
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
const ageLabel = (age?: string | null) => /^no age statement\b|^NAS\b/i.test(clean(age)) ? "Age not stated" : clean(age);

export function echoMat(v: Mat) {
  if (v.pours.length < 2 || v.pours.length > 5)
    throw Error("Choose two to five pours.");
  const columns = v.pours
    .map((p, i) => {
      const notes = line(...p.topNotes.slice(0, 2));
      const tasting = tastingText(p.tasting);
      // Staff prep suggestions are private. Course copy is entered only in the print preview.
      return `<article><div class="ring">${roman[i]}</div>
    <div class="info"><h2 class="bottle-name">${esc(name(p.name))}</h2>
    <div class="facts"><p>${esc(line(p.style, p.proof, ageLabel(p.age)))}</p><p class="origin">${esc(clean(p.origin))}</p></div>
    <p class="top-notes">${esc(notes || clean(p.taste) || "What stands out on the first sip?")}</p>
    </div><div class="menu">
    <div class="tasting">${Object.entries(tasting).map(([label, text]) => `<div class="tasting-row"><strong>${esc(label)}</strong><div class="note-text${clean(text) ? "" : " lines"}" contenteditable="plaintext-only">${esc(brief(text))}</div></div>`).join("")}</div>
    <div class="why" contenteditable="plaintext-only" aria-label="Optional pairing note"></div>
    </div></article>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(v.name)}</title>
  <style>
  @page{size:14in 8.5in;margin:.5in .3in}
  *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  body{margin:0;background:#49443e;color:#251b14;font:11pt Georgia,serif;text-align:center}
  nav{padding:14px;color:white;font:16px system-ui}button{padding:10px 20px;margin:0 8px}
  main{width:13.4in;height:7.5in;background:#f6ead2;margin:auto;display:grid;grid-template-rows:.9in 6.05in .55in}
  header,footer{background:#1c1714;color:#fff3dc;display:grid;align-content:center;padding:0 .18in;border-bottom:2px solid #b88d46}
  h1,h2,h3{margin:0}h1{font-size:24pt;line-height:1.1}
  header small,h3,strong,footer{font: bold 8pt system-ui;text-transform:uppercase;letter-spacing:.05em;color:#955128}
  header small,footer{color:#ebc27e;letter-spacing:.18em}
  section{display:flex;padding:.12in .04in 0}
  article{flex:1;min-width:0;padding:0 .08in;overflow-wrap:anywhere}
  .ring{margin:auto;width:2.25in;height:2.25in;border:3px solid #261d17;border-radius:50%;background:#fff7e6;box-shadow:inset 0 0 0 8px #fff7e6,inset 0 0 0 10px #bc924f;display:grid;place-items:center;font:bold 46pt Georgia;color:#963b1a}
  .info{height:1.72in;padding:.07in .04in;line-height:1.25}
  h2.bottle-name{height:.55in;font-size:13.5pt;line-height:1.1;margin:0;display:grid;align-content:start}
  .facts{height:.64in;font:9pt/1.3 system-ui;color:#714d32}.facts p{margin:0}.facts .origin{margin-top:3px;color:#4b4034}
  .top-notes{height:.34in;margin:0;font-size:10pt;line-height:1.2;font-style:italic}
  .menu{height:1.93in;padding:.07in .04in;border-top:1px solid #b88d46;text-align:left}
  .tasting{height:1.65in;display:grid;grid-template-rows:repeat(3,minmax(0,1fr));gap:.06in}
  .tasting-row{display:grid;grid-template-columns:.46in minmax(0,1fr);gap:.04in;min-height:0;align-items:start}
  .tasting-row strong{font-size:8pt;line-height:1.4;padding-top:2px}
  .note-text{height:100%;min-height:0;font-size:10pt;line-height:1.25}
  .why{margin-top:3px;font-size:9.5pt;font-style:italic}.why:empty{display:none}
  .lines{background:repeating-linear-gradient(transparent 0 21px,#b99b74 21px 22px)}
  footer{border-top:2px solid #b88d46;border-bottom:0}
  [contenteditable]:hover{outline:1px dashed #ad762e}@media print{[contenteditable]{outline:none!important}nav{display:none}body{background:white}}
  </style><nav>${v.notice ? `<p>${esc(v.notice)}</p>` : ""}<button onclick="print()">${v.notice ? "Reprint" : "Print"} placemat</button>Legal · Landscape · Actual size · Headers and footers off<br>Click the title, tasting notes or footer to edit this print only. <output></output></nav>
  <main><header><small>${esc(v.venueName || "Spirit Vault")}</small><h1 contenteditable="plaintext-only">${esc(name(v.name))}</h1></header>
  <section>${columns}</section><footer contenteditable="plaintext-only">${v.pours.length} pours · ${ozLabel(v.pours[0]?.pourSizeOz ?? flightSize(v.pours.length))} each · Taste from left to right</footer></main>
  <script>function fit(){let overflow=false;for(const box of document.querySelectorAll('header,.bottle-name,.facts,.top-notes,.note-text,.menu,footer')){
    for(let i=0;i<12 && box.scrollHeight>box.clientHeight+1;i++){
      for(const el of [box,...box.querySelectorAll('h1,small')]){
        const minimum=el.matches('.note-text,.top-notes')?12.67:el.matches('.bottle-name')?16:10.67;
        el.style.fontSize=Math.max(minimum,parseFloat(getComputedStyle(el).fontSize)-.5)+'px'
      }
    }
    if(box.scrollHeight>box.clientHeight+1 || box.scrollWidth>box.clientWidth+1)overflow=true
  }document.querySelector('button').disabled=overflow;document.querySelector('output').textContent=overflow?'Shorten the overflowing content before printing.':'';}fit();document.addEventListener('input',fit)</script></html>`;
}
