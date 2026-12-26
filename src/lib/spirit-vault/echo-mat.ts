import {flightSize,ozLabel} from "./flight-pricing";
import type { FlightView, FlightPourView } from "./flight-view";
import { curatedText } from "./transform";
import { tastingText, type TastingText } from "./tasting";
import type { Recognition } from "./recognition";

export type MatPour = Pick<
  FlightPourView,
  "name" | "style" | "proof" | "origin" | "topNotes" | "itemNote" | "taste"
> & {
  age?: string | null; tasting?: TastingText | null;
  /** Best verified award or score; see bestRecognition(). */
  recognition?: Recognition | null;
  /** Reviewed founding line, such as "Since 1870"; see makerSince(). Blank when unsure. */
  since?: string | null;
};
/** throughLine: one or two sentences on what ties the pours together (house flights). */
type Mat = Pick<FlightView, "name" | "venueName"> & { throughLine?: string | null; pours: (MatPour & {pourSizeOz?:number})[]; notice?: string };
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
const ageLabel = (age?: string | null) => /^no age statement\b|^NAS\b/i.test(clean(age)) ? "Age not stated"
  : clean(age).replace(/\s*\(BiB\)/i, "").replace(/\b(\d+)\s*(?:yrs?|years?)\b\.?/i, (_, n) => `${n} ${n === "1" ? "year" : "years"}`);

export function echoMat(v: Mat) {
  if (v.pours.length < 2 || v.pours.length > 5)
    throw Error("Choose two to five pours.");
  const columns = v.pours
    .map((p, i) => {
      // One line per column: drop the second note, or a long "taste" line, rather than overflow.
      const fits = (s: string) => s.length <= (v.pours.length > 4 ? 38 : v.pours.length > 3 ? 54 : 72);
      const notes = [line(...p.topNotes.slice(0, 2)), clean(p.topNotes[0]), clean(p.taste)].find((s) => s && fits(s));
      const tasting = tastingText(p.tasting);
      // Staff prep suggestions are private. Course copy is entered only in the print preview.
      return `<article><div class="ring">${roman[i]}</div>
    <div class="info"><h2 class="bottle-name">${esc(name(p.name))}</h2>
    <div class="facts"><p>${esc(clean(p.style))}</p><p class="strength">${esc(line(p.proof, ageLabel(p.age)))}</p></div>
    <p class="top-notes">${esc(notes || "What stands out on the first sip?")}</p>
    </div>
    <div class="award${p.recognition ? "" : " none"}">${p.recognition ? `<p class="award-title">${esc(p.recognition.title)}</p><p class="award-source">${esc(p.recognition.detail)}</p>` : ""}</div>
    <div class="menu">
    <div class="tasting">${Object.entries(tasting).map(([label, text]) => `<div class="tasting-row"><strong>${esc(label)}</strong><div class="note-text${clean(text) ? "" : " lines"}" contenteditable="plaintext-only">${esc(brief(text))}</div></div>`).join("")}</div>
    <div class="why" contenteditable="plaintext-only" aria-label="Optional pairing note"></div>
    </div>
    <div class="maker"><p>${esc(clean(p.origin))}</p>${clean(p.since) ? `<p class="since">${esc(clean(p.since))}</p>` : ""}</div></article>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(v.name)}</title>
  <style>
  @page{size:14in 8.5in;margin:.5in .3in}
  *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  body{margin:0;background:#49443e;color:#251b14;font:11pt Georgia,serif;text-align:center}
  nav{padding:14px;color:white;font:16px system-ui}button{padding:10px 20px;margin:0 8px}
  main{width:13.4in;height:7.5in;background:#f6ead2;margin:auto;display:grid;grid-template-rows:1.1in 6.02in .38in}
  header,footer{background:#1c1714;color:#fff3dc;display:grid;align-content:center;padding:0 .18in;border-bottom:2px solid #b88d46}
  h1,h2,h3{margin:0}h1{font-size:24pt;line-height:1.1}
  .through{margin:.05in auto 0;max-width:11.6in;font-size:11.5pt;line-height:1.3;font-style:italic;color:#e9d9b8}
  header small,h3,strong,footer{font: bold 8pt system-ui;text-transform:uppercase;letter-spacing:.05em;color:#955128}
  header small,footer{color:#ebc27e;letter-spacing:.18em}
  section{display:flex;padding:.1in .04in 0}
  article{flex:1;min-width:0;padding:0 .12in;overflow-wrap:break-word;display:flex;flex-direction:column}
  article+article{border-left:1px solid #dcc59a}
  .ring{margin:0 auto;flex:none;width:2.25in;height:2.25in;border:3px solid #261d17;border-radius:50%;background:#fff7e6;box-shadow:inset 0 0 0 8px #fff7e6,inset 0 0 0 10px #bc924f;display:grid;place-items:center;font:bold 46pt Georgia;color:#963b1a}
  .info{padding:.08in 0 0;line-height:1.25}
  h2.bottle-name{height:.46in;font-size:14pt;line-height:1.1;margin:0;display:grid;align-content:center}
  .facts{height:.54in;font:9pt/1.3 system-ui;color:#714d32}.facts p{margin:0}.facts .strength{font-weight:600;color:#3a2c20}
  .top-notes{height:.23in;margin:0;font-size:10pt;line-height:1.2;font-style:italic}
  .award{height:.5in;display:grid;align-content:center;border-top:1px solid #b88d46;border-bottom:1px solid #b88d46}
  .award.none{border-bottom:0}.award p,.maker p{margin:0}.award-title{font-size:12pt;line-height:1.15;font-weight:bold;color:#963b1a}.award-source{font:8.5pt/1.3 system-ui;color:#5b4632}
  .maker p{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .maker{height:.36in;font:8.5pt/1.35 system-ui;color:#4b4034}.maker .since{font:bold 10pt/1.25 Georgia,serif;color:#963b1a}
  .menu{flex:1;min-height:0;padding:.08in 0 0;text-align:left}
  .tasting{height:100%;display:grid;grid-template-rows:repeat(3,minmax(.4in,auto));align-content:start;gap:.05in}
  .tasting-row{display:grid;grid-template-columns:.52in minmax(0,1fr);gap:.05in;min-height:0;align-items:start}
  .tasting-row strong{font-size:8pt;line-height:1.4;padding-top:2px}
  .note-text{font-size:10pt;line-height:1.25}
  .why{margin-top:3px;font-size:9.5pt;font-style:italic}.why:empty{display:none}
  .lines{height:.42in;background:repeating-linear-gradient(transparent 0 21px,#b99b74 21px 22px)}
  .five article{padding:0 .07in}.five .ring{width:2.1in;height:2.1in}.five .facts{font-size:8.25pt}.five h2.bottle-name{font-size:12.5pt}.five .note-text{font-size:9.25pt}.five .tasting-row{grid-template-columns:.48in minmax(0,1fr);gap:.03in}
  footer{border-top:2px solid #b88d46;border-bottom:0}
  [contenteditable]:hover{outline:1px dashed #ad762e}@media print{[contenteditable]{outline:none!important}nav{display:none}body{background:white}}
  </style><nav>${v.notice ? `<p>${esc(v.notice)}</p>` : ""}<button onclick="print()">${v.notice ? "Reprint" : "Print"} placemat</button>Legal · Landscape · Actual size · Headers and footers off<br>Click the title, tasting notes or footer to edit this print only. <output></output></nav>
  <main><header><small>${esc(v.venueName || "Spirit Vault")}</small><h1 contenteditable="plaintext-only">${esc(name(v.name))}</h1>${clean(v.throughLine) ? `<p class="through" contenteditable="plaintext-only">${esc(clean(v.throughLine))}</p>` : ""}</header>
  <section${v.pours.length > 4 ? ` class="five"` : ""}>${columns}</section><footer contenteditable="plaintext-only">${v.pours.length} pours · ${ozLabel(v.pours[0]?.pourSizeOz ?? flightSize(v.pours.length))} each · Taste from left to right</footer></main>
  <script>function fit(){let overflow=false;for(const box of document.querySelectorAll('header,.bottle-name,.facts,.top-notes,.award,.maker,.note-text,.menu,footer')){
    for(let i=0;i<12 && box.scrollHeight>box.clientHeight+1;i++){
      for(const el of [box,...box.querySelectorAll('h1,small,.through,.award p'),...(box.matches('.menu')?document.querySelectorAll('.note-text'):[])]){
        const minimum=el.matches('.note-text')?11.33:el.matches('.top-notes')?12:el.matches('.five .facts')?9.5:el.matches('.bottle-name')?14:10.67;
        el.style.fontSize=Math.max(minimum,parseFloat(getComputedStyle(el).fontSize)-.5)+'px'
      }
    }
    if(box.scrollHeight>box.clientHeight+1 || box.scrollWidth>box.clientWidth+1)overflow=true
  }document.querySelector('button').disabled=overflow;document.querySelector('output').textContent=overflow?'Shorten the overflowing content before printing.':'';}fit();document.addEventListener('input',fit)</script></html>`;
}
