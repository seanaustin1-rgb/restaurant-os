/**
 * Public Spirit Vault front door (/vault without access).
 *
 * Anyone can open it from search or a shared link. It shows the shelf (bottle
 * names only, from published listings) and the three guest experiences as
 * teasers; none of them works until a valid on-site table QR scan (/v/<code>)
 * sets the server-verified access cookie. The page contains no access code,
 * unlock URL, credential or price, and its share button always shares the
 * clean public URL.
 *
 * Look: a printed spirits list set on the dark of the bar. One typeface family
 * (Libre Caslon), left-aligned. Experiences first; the shelf folds open below.
 */

import { curatedText } from "./transform";

export type LandingNotice = "none" | "expired" | "visit-expired";
export type ShelfGroup = { category: string; names: string[] };

export const PUBLIC_VAULT_URL = "https://www.outfrontdata.com/vault";
const ECHO_PAGE_URL = "https://stonegrilleandtaphouse.com/echos-reserve/";
const SHELF_ORDER = ["Bourbon", "Rye", "American Whiskey", "Tennessee", "Scotch", "Irish", "Japanese", "Canadian", "Agave", "Rum", "Gin", "Vodka"];
const PER_GROUP = 8;

const EXPERIENCES = [
  {
    title: "Browse the shelf",
    teaser: "Every bottle behind the bar, with how it tastes, how strong it is and who made it.",
    detail: "Search by name or narrow by style, proof and flavor. Each bottle has its own page: nose, palate, finish, age and the story behind it.",
  },
  {
    title: "Find your next pour",
    teaser: "Pick up to three flavors you like and we’ll suggest three bottles.",
    detail: "See each bottle’s flavor scores, then take the three straight into the flight builder.",
  },
  {
    title: "Build a tasting flight",
    teaser: "Pick two to four pours to taste side by side and send the order to your bartender from your seat.",
    detail: "Start from a house flight or choose your own, set the order you’ll taste them in, and send it. Your flight comes with a printed tasting mat.",
  },
] as const;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Group published bottle names for the public shelf. Names only — never prices. */
export function shelfGroups(rows: { category: string; name: string }[]): ShelfGroup[] {
  const by = new Map<string, string[]>();
  for (const r of rows) {
    // Same placeholder rule as the guest engine: "Pending…" never reaches guests.
    const name = curatedText(r.name)?.trim();
    const category = curatedText(r.category)?.trim();
    if (!name || !category) continue;
    const list = by.get(category) ?? [];
    if (!list.includes(name)) list.push(name);
    by.set(category, list);
  }
  const rank = (c: string) => (SHELF_ORDER.indexOf(c) === -1 ? 99 : SHELF_ORDER.indexOf(c));
  return [...by.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].length - a[1].length)
    .map(([category, names]) => ({ category, names }));
}

function notice(n: LandingNotice): string {
  if (n === "none") return "";
  const msg =
    n === "visit-expired"
      ? "Your four-hour visit has ended."
      : "That code has expired. Scan the code on today’s table card to open the Vault.";
  return `<p class="notice" role="status">${msg}</p>`;
}

function shelf(groups: ShelfGroup[]): string {
  if (!groups.length) return "";
  const total = groups.reduce((n, g) => n + g.names.length, 0);
  const cols = groups
    .map((g) => {
      const shown = g.names.slice(0, PER_GROUP);
      const more = g.names.length - shown.length;
      return `<div class="grp"><h3>${esc(g.category)}</h3><ul>${shown.map((n) => `<li>${esc(n)}</li>`).join("")}${more > 0 ? `<li class="more">and ${more} more</li>` : ""}</ul></div>`;
    })
    .join("");
  return `<details class="shelf"><summary><h2>Our cellar <span>${total} bottles</span></h2><span class="open">See what’s on the shelf</span></summary><div class="cols">${cols}</div></details>`;
}

export function publicLandingHtml(opts: { notice?: LandingNotice; accountsEnabled?: boolean; shelf?: ShelfGroup[]; artwork?: boolean } = {}): string {
  const n = opts.notice ?? "none";
  const xps = EXPERIENCES.map(
    (e) => `<details class="xp"><summary><h3>${e.title}</h3><p>${e.teaser}</p><span class="how">How it works</span></summary>
      <div class="body"><p>${e.detail}</p><p class="lock">Opens on your phone when you scan the code on your table at Echo’s Reserve.</p></div></details>`,
  ).join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Spirit Vault at Echo’s Reserve, Stone Grille &amp; Taphouse, York PA</title>
<meta name="description" content="See what’s on the shelf at Echo’s Reserve in York, PA. Browse the bottles, find your next pour and build a tasting flight from your table."/>
<link rel="canonical" href="${PUBLIC_VAULT_URL}"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="The Spirit Vault at Echo’s Reserve"/>
<meta property="og:description" content="Bourbon, rye, Scotch, agave and more at Stone Grille &amp; Taphouse in York, PA."/>
<meta property="og:url" content="${PUBLIC_VAULT_URL}"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet"/>
<style>
  :root{--paper:#0E0D0C;--ink:#EDE6D8;--soft:#A59C8C;--rule:#3B3630;--green:#C9A46A;--amber:#D8B07A;--panel:#1A1714}
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);font:400 1.0625rem/1.6 'Libre Caslon Text',Georgia,serif;-webkit-font-smoothing:antialiased}
  .w{max-width:70rem;margin:0 auto;padding:clamp(28px,6vw,72px) clamp(20px,5vw,56px) 64px}
  a{color:var(--green);text-underline-offset:3px}
  :focus-visible{outline:2px solid var(--green);outline-offset:3px}
  .mast{position:relative;isolation:isolate;border-bottom:3px double var(--rule);padding:34px 0 30px;min-height:20rem}
  .mast .artwork{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 28%;z-index:-2}
  .mast.has-art::before{content:"";position:absolute;inset:0;background:rgba(14,13,12,.66);z-index:-1}
  .mast.has-art .where{color:var(--ink)}
  .mast.has-art{padding-inline:clamp(18px,4vw,50px)}
  .mast .where{margin:0;font-style:italic;color:var(--soft)}
  h1{font:400 clamp(3rem,11vw,7.5rem)/.92 'Libre Caslon Display',Georgia,serif;letter-spacing:0;margin:.15em 0 0}
  .lede{max-width:34rem;font-size:1.2rem;margin:22px 0 0}
  .notice{margin:20px 0 0;padding:12px 16px;border-left:3px solid var(--amber);background:var(--panel);max-width:40rem}
  .shelf{margin-top:40px;border-top:1px solid var(--rule);padding-top:8px}
  .shelf>summary{list-style:none;cursor:pointer;padding:16px 0;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px}
  .shelf>summary::-webkit-details-marker{display:none}
  .shelf .open{color:var(--green);text-decoration:underline;text-underline-offset:3px;font-size:.95rem}
  .shelf[open] .open{color:var(--soft)}
  .shelf h2,.ways h2,.visit h2{font:400 1.9rem/1.2 'Libre Caslon Display',Georgia,serif;margin:0 0 6px}
  .shelf h2 span{font:italic 1rem 'Libre Caslon Text',Georgia,serif;color:var(--soft);margin-left:.5em}
  .cols{columns:4 14rem;column-gap:36px;column-rule:1px solid var(--rule);margin-top:18px}
  .grp{break-inside:avoid;margin:0 0 22px}
  .grp h3{font:italic 400 1.05rem 'Libre Caslon Text',Georgia,serif;color:var(--green);margin:0 0 4px;border-bottom:1px solid var(--rule);padding-bottom:3px}
  .grp ul{list-style:none;margin:0;padding:0}
  .grp li{padding:2px 0;font-size:.98rem}
  .grp li.more{font-style:italic;color:var(--soft)}
  .ways{margin-top:40px;padding-top:28px;display:grid;gap:0 44px;grid-template-columns:1fr}
  @media(min-width:860px){.ways{grid-template-columns:14rem 1fr}}
  .ways .intro p{margin:6px 0 0;color:var(--soft);font-style:italic}
  .xp{border-bottom:1px solid var(--rule)}
  .xp:first-of-type{border-top:1px solid var(--rule)}
  @media(min-width:860px){.xp:first-of-type{border-top:0}}
  .xp summary{list-style:none;cursor:pointer;padding:18px 0}
  .xp summary::-webkit-details-marker{display:none}
  .xp h3{font:700 1.2rem/1.3 'Libre Caslon Text',Georgia,serif;margin:0}
  .xp summary p{margin:4px 0 0;max-width:38rem}
  .how{display:inline-block;margin-top:8px;color:var(--green);text-decoration:underline;text-underline-offset:3px;font-size:.95rem}
  .xp[open] .how{color:var(--soft)}
  .xp .body{padding:0 0 18px;max-width:38rem}
  .xp .body p{margin:0 0 10px}
  .lock{font-style:italic;color:var(--amber)}
  .visit{margin-top:44px;background:var(--panel);border:1px solid var(--rule);color:var(--ink);padding:clamp(24px,4vw,40px);display:grid;gap:20px}
  @media(min-width:860px){.visit{grid-template-columns:1fr 1fr;align-items:end}}
  .visit p{margin:8px 0 0;max-width:30rem}
  .visit a,.visit summary{color:var(--ink)}
  .btns{display:flex;flex-wrap:wrap;gap:10px}
  .btn{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;font:700 1rem 'Libre Caslon Text',Georgia,serif;text-decoration:none;cursor:pointer;border:1px solid var(--green)}
  .btn.pri{background:var(--green);color:#14110D}
  .btn.sec{background:transparent;color:var(--green)}
  details.code{margin-top:16px;font-size:.95rem}
  details.code summary{cursor:pointer;text-decoration:underline;text-underline-offset:3px}
  details.code form{display:flex;gap:8px;margin-top:10px;max-width:20rem}
  details.code input{flex:1;min-height:44px;padding:0 12px;border:1px solid var(--rule);background:transparent;color:var(--ink);font:1rem 'Libre Caslon Text',Georgia,serif;letter-spacing:.12em;text-transform:uppercase}
  details.code button{min-height:44px;padding:0 16px;border:0;background:var(--green);color:#14110D;font:700 1rem 'Libre Caslon Text',Georgia,serif;cursor:pointer}
  .fine{margin-top:22px;font-size:.9rem;color:var(--soft)}
  .scan-bar{display:none}
  #scan-instructions{scroll-margin-top:1rem}
  @media(max-width:767px){.w{padding-bottom:calc(100px + env(safe-area-inset-bottom))}.scan-bar{display:flex;align-items:center;justify-content:center;position:fixed;z-index:2;inset:auto 0 0;min-height:48px;padding:8px 14px calc(8px + env(safe-area-inset-bottom));background:#1a1714;border-top:1px solid #795b39;color:#ede6d8;text-align:center;font-size:.88rem}#toast{bottom:calc(65px + env(safe-area-inset-bottom))}}
  #toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--ink);color:var(--paper);padding:10px 16px;display:none}
  @media (prefers-reduced-motion:no-preference){.xp .body{animation:open .18s ease-out}@keyframes open{from{opacity:0}to{opacity:1}}}
</style></head><body><main class="w">
  <header class="mast${opts.artwork ? " has-art" : ""}">
    ${opts.artwork ? '<img class="artwork" src="/spirit-vault/echo-reserve-artwork.webp" alt="" width="744" height="992" fetchpriority="high" decoding="async">' : ""}
    <p class="where">The spirits bar inside Stone Grille &amp; Taphouse, York, Pennsylvania</p>
    <h1>Echo’s Reserve</h1>
    <p class="lede">The Spirit Vault is our whole back bar on your phone. Look around here, then sit down with us and open it at your table.</p>
    ${notice(n)}
  </header>
  <section class="ways" aria-labelledby="waysH">
    <div class="intro"><h2 id="waysH">At your table</h2><p>Three things the Vault does once you’re here.</p></div>
    <div>${xps}</div>
  </section>
  <section class="visit" id="scan-instructions" tabindex="-1" aria-labelledby="visitH">
    <div>
      <h2 id="visitH">Already at the bar?</h2>
      <p>Open your phone’s camera and point it at the code on today’s table card. The Vault opens straight away.</p>
      <details class="code"><summary>Can’t scan it? Enter the code from your bartender</summary>
        <form id="codeForm"><input name="c" aria-label="Code from your bartender" autocapitalize="characters" autocomplete="off" spellcheck="false"/><button type="submit">Open the Vault</button></form>
      </details>
    </div>
    <div class="btns">
      <a class="btn pri" href="${ECHO_PAGE_URL}">Plan a visit</a>
      <button class="btn sec" type="button" id="share">Share this page</button>
    </div>
  </section>
  ${shelf(opts.shelf ?? [])}
  <p class="fine">${opts.accountsEnabled ? `<a href="/vault/join">Sign in to see your tasting history</a>. ` : `<a href="/vault/join">Member sign-in</a>. `}Please drink responsibly. 21 and over.</p>
</main>
<a class="scan-bar" href="#scan-instructions">At the bar? Scan the code on your table</a>
<div id="toast" role="status"></div>
<script>
(function(){
  // Always share the clean public URL, never the address bar.
  var U=${JSON.stringify(PUBLIC_VAULT_URL)}, t=document.getElementById('toast');
  document.getElementById('share').addEventListener('click',function(){
    var data={title:'The Spirit Vault at Echo’s Reserve',url:U};
    if(navigator.share){navigator.share(data).catch(function(){});return;}
    (navigator.clipboard?navigator.clipboard.writeText(U):Promise.reject()).then(function(){t.textContent='Link copied';},function(){t.textContent=U;}).then(function(){t.style.display='block';setTimeout(function(){t.style.display='none';},2500);});
  });
  document.getElementById('codeForm').addEventListener('submit',function(e){e.preventDefault();
    var c=this.c.value.toUpperCase().replace(/[^0-9A-Z]/g,''); if(c.length>=4) location.href='/v/'+c;});
})();
</script></body></html>`;
}
