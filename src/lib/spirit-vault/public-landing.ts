/**
 * Public Spirit Vault front door (/vault without access).
 *
 * Anyone can open it from search or a shared link. It shows the three guest
 * experiences as teasers; none of them works until a valid on-site table QR scan
 * (/v/<code>) sets the server-verified access cookie. The page contains no access
 * code, unlock URL, credential or price, and its share button always shares the
 * clean public URL.
 */

export type LandingNotice = "none" | "expired" | "visit-expired";

export const PUBLIC_VAULT_URL = "https://www.outfrontdata.com/vault";
const ECHO_PAGE_URL = "https://stonegrilleandtaphouse.com/echos-reserve/";

const EXPERIENCES = [
  {
    id: "explore",
    kicker: "01 · The Vault",
    title: "Explore the shelf",
    teaser: "Every bottle behind Echo’s bar, with tasting notes, proof, age and the story of who made it.",
    detail:
      "Browse bourbon, rye, Scotch, agave, rum and more. Search by name, filter by proof or flavor, and open any bottle for its nose, palate, finish and why it earned a spot on our shelf.",
    preview: ["Bourbon", "Rye", "Scotch & World", "Agave", "Rum", "Gin"],
  },
  {
    id: "find",
    kicker: "02 · Find your pour",
    title: "Get help choosing",
    teaser: "Tell us what you like and the Vault points you to a bottle worth trying next.",
    detail:
      "Pick a style and a few flavors you enjoy — sweet, oak, spice, fruit, smoke — and the Vault suggests pours to try, from something familiar to something more adventurous.",
    preview: ["Sweet", "Oak", "Spice", "Fruit", "Smoke"],
  },
  {
    id: "flight",
    kicker: "03 · Tasting flight",
    title: "Build a flight",
    teaser: "Line up two to four pours side by side, then send it to the bar from your seat.",
    detail:
      "Choose a house flight or build your own, set the tasting order, and send it to your bartender. Your flight arrives with a printed tasting mat for each pour.",
    preview: ["Pour 1", "Pour 2", "Pour 3", "Pour 4"],
  },
] as const;

function notice(n: LandingNotice): string {
  if (n === "none") return "";
  const msg =
    n === "visit-expired"
      ? "Your four-hour visit has ended for today. The Vault opens again on your next visit to Echo’s Reserve."
      : "That code has expired. Scan the QR on today’s table card to open the Vault.";
  return `<div class="notice" role="status">${msg}</div>`;
}

export function publicLandingHtml(opts: { notice?: LandingNotice; accountsEnabled?: boolean } = {}): string {
  const n = opts.notice ?? "none";
  const cards = EXPERIENCES.map(
    (e) => `<button class="xp" type="button" data-xp="${e.id}" aria-haspopup="dialog">
      <span class="kick">${e.kicker}</span>
      <span class="xt">${e.title}</span>
      <span class="xd">${e.teaser}</span>
      <span class="pv" aria-hidden="true">${e.preview.map((p) => `<i>${p}</i>`).join("")}</span>
      <span class="more">See how it works →</span>
    </button>`,
  ).join("");
  const details = JSON.stringify(
    Object.fromEntries(EXPERIENCES.map((e) => [e.id, { title: e.title, kicker: e.kicker, detail: e.detail }])),
  ).replace(/</g, "\\u003c");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Spirit Vault · Echo’s Reserve at Stone Grille, York PA</title>
<meta name="description" content="Explore the spirits behind Echo’s Reserve, get help finding your pour, and build a tasting flight at Stone Grille &amp; Taphouse in York, PA."/>
<link rel="canonical" href="${PUBLIC_VAULT_URL}"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="Spirit Vault · Echo’s Reserve"/>
<meta property="og:description" content="Bourbon, rye, Scotch, agave and more — explore the shelf and build a tasting flight at Echo’s Reserve in York, PA."/>
<meta property="og:url" content="${PUBLIC_VAULT_URL}"/>
<meta name="referrer" content="strict-origin-when-cross-origin"/>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#0B0D0B;color:#ECE1CB;font-family:ui-sans-serif,system-ui,-apple-system,'DM Sans',sans-serif;line-height:1.5}
  .w{max-width:64rem;margin:0 auto;padding:28px 20px 48px}
  .k,.kick{font-family:ui-monospace,'Space Mono',monospace;font-size:11px;letter-spacing:.26em;text-transform:uppercase;color:#C8873A}
  h1{font-family:'Cormorant Garamond','Playfair Display',Georgia,serif;font-weight:600;font-size:clamp(2.2rem,6vw,3.6rem);line-height:1.05;margin:.7rem 0 0}
  h1 em{color:#E7B871;font-style:italic}
  .lede{color:#b9a585;font-size:1.05rem;max-width:36rem;margin:.9rem 0 0}
  .notice{margin:1.2rem 0 0;padding:.8rem 1rem;border:1px solid #6b4f2c;border-radius:8px;background:#1a140c;color:#E7B871;font-size:.92rem}
  .grid{display:grid;gap:14px;margin-top:28px;grid-template-columns:1fr}
  @media(min-width:760px){.grid{grid-template-columns:repeat(3,1fr)}}
  .xp{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:.45rem;padding:20px;border:1px solid #3a3226;border-radius:12px;background:linear-gradient(160deg,#1a1611,#100f0c)}
  .xp:hover,.xp:focus-visible{border-color:#C8873A;outline:none}
  .xt{font-family:'Cormorant Garamond','Playfair Display',Georgia,serif;font-size:1.6rem;font-weight:600;color:#f6ead2}
  .xd{color:#b9a585;font-size:.95rem}
  .pv{display:flex;flex-wrap:wrap;gap:6px;margin-top:.4rem}
  .pv i{font-style:normal;font-family:ui-monospace,monospace;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#d9b27c;border:1px solid #4a3b28;border-radius:999px;padding:4px 9px}
  .more{margin-top:.5rem;color:#E7B871;font-weight:600;font-size:.9rem}
  .visit{margin-top:30px;padding:22px;border:1px solid #3a3226;border-radius:12px;display:grid;gap:14px}
  @media(min-width:760px){.visit{grid-template-columns:1.4fr 1fr;align-items:center}}
  .visit h2{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.7rem;margin:.3rem 0 0;font-weight:600}
  .visit p{color:#b9a585;margin:.4rem 0 0}
  .scan{display:flex;gap:12px;align-items:flex-start;background:#15120d;border-radius:10px;padding:14px}
  .scan b{color:#f6ead2}
  .qr{flex:0 0 44px;height:44px;border:2px solid #C8873A;border-radius:6px;background:repeating-linear-gradient(90deg,#C8873A 0 4px,transparent 4px 8px),repeating-linear-gradient(0deg,#C8873A55 0 4px,transparent 4px 8px)}
  .actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
  .btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 18px;border-radius:8px;font-weight:600;font-size:.95rem;text-decoration:none;cursor:pointer;border:0}
  .pri{background:#E2BC85;color:#1d160d}
  .sec{background:transparent;color:#EDC99C;border:1px solid #8c6a45}
  details.code{margin-top:28px;color:#9c876a;font-size:.88rem}
  details.code summary{cursor:pointer}
  details.code form{display:flex;gap:8px;margin-top:10px;max-width:22rem}
  details.code input{flex:1;min-height:44px;background:transparent;border:1px solid #3a3730;border-radius:8px;color:#ECE1CB;text-align:center;font-family:ui-monospace,monospace;letter-spacing:.2em;text-transform:uppercase}
  details.code button{min-height:44px;background:#ECE1CB;color:#0B0D0B;border:0;border-radius:8px;padding:0 14px;cursor:pointer}
  .fine{margin-top:18px;font-size:.8rem;color:#7d6c55}
  .fine a{color:#C8873A}
  dialog{border:1px solid #6b4f2c;border-radius:14px;background:#14110d;color:#ECE1CB;max-width:30rem;width:calc(100% - 32px);padding:24px}
  dialog::backdrop{background:rgba(0,0,0,.7)}
  dialog h3{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.9rem;margin:.4rem 0 0;font-weight:600}
  dialog p{color:#c9b69a}
  .lock{margin-top:14px;padding:12px 14px;border-radius:8px;background:#1d170f;color:#E7B871;font-size:.9rem}
  #toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#ECE1CB;color:#0B0D0B;padding:10px 16px;border-radius:8px;font-size:.9rem;display:none}
</style></head><body><main class="w">
  <div class="k">Echo’s Reserve · Spirit Vault</div>
  <h1>The bar’s best bottles, <em>one scan away</em>.</h1>
  <p class="lede">Inside Stone Grille &amp; Taphouse in York, PA. Explore the shelf, find your next pour and build a tasting flight from your seat.</p>
  ${notice(n)}
  <section class="grid" aria-label="Vault experiences">${cards}</section>
  <section class="visit" aria-label="How to open the Vault">
    <div>
      <div class="kick">Opens at Echo’s Reserve</div>
      <h2>Unlock it at your table</h2>
      <p>The Vault comes alive on-site. Grab a seat at Echo’s Reserve and every experience above opens on your phone.</p>
    </div>
    <div class="scan"><span class="qr" aria-hidden="true"></span><span><b>Already here?</b> Point your phone’s camera at the QR code on today’s table card and tap the link.</span></div>
  </section>
  <div class="actions">
    <a class="btn pri" href="${ECHO_PAGE_URL}">Plan a visit</a>
    <button class="btn sec" type="button" id="share">Share the Vault</button>
  </div>
  <details class="code">
    <summary>Can’t scan? Enter the code from your bartender</summary>
    <form id="codeForm"><input name="c" aria-label="Today’s code" placeholder="Code" autocapitalize="characters" autocomplete="off" spellcheck="false"/><button type="submit">Open</button></form>
  </details>
  <p class="fine">${opts.accountsEnabled ? `<a href="/vault/join">Sign in to see your tasting history</a> · ` : `<a href="/vault/join">Member sign-in</a> · `}Please enjoy responsibly. Must be 21+.</p>
</main>
<dialog id="dlg" aria-labelledby="dlgT"><div class="kick" id="dlgK"></div><h3 id="dlgT"></h3><p id="dlgD"></p>
  <div class="lock">This opens at Echo’s Reserve. Scan the QR on your table card to start.</div>
  <div class="actions"><a class="btn pri" href="${ECHO_PAGE_URL}">Plan a visit</a><button class="btn sec" type="button" id="dlgX">Close</button></div>
</dialog>
<div id="toast" role="status"></div>
<script>
(function(){
  var X=${details}, d=document.getElementById('dlg');
  document.querySelectorAll('[data-xp]').forEach(function(b){b.addEventListener('click',function(){
    var x=X[b.getAttribute('data-xp')]; document.getElementById('dlgK').textContent=x.kicker;
    document.getElementById('dlgT').textContent=x.title; document.getElementById('dlgD').textContent=x.detail;
    if(d.showModal) d.showModal(); else d.setAttribute('open','');
  });});
  document.getElementById('dlgX').addEventListener('click',function(){d.close?d.close():d.removeAttribute('open');});
  d.addEventListener('click',function(e){if(e.target===d&&d.close)d.close();});
  // Always share the clean public URL — never the current address bar.
  var U=${JSON.stringify(PUBLIC_VAULT_URL)}, t=document.getElementById('toast');
  document.getElementById('share').addEventListener('click',function(){
    var data={title:'Spirit Vault · Echo’s Reserve',text:'Check out the Spirit Vault at Echo’s Reserve in York.',url:U};
    if(navigator.share){navigator.share(data).catch(function(){});return;}
    (navigator.clipboard?navigator.clipboard.writeText(U):Promise.reject()).then(function(){t.textContent='Link copied';},function(){t.textContent=U;}).then(function(){t.style.display='block';setTimeout(function(){t.style.display='none';},2500);});
  });
  document.getElementById('codeForm').addEventListener('submit',function(e){e.preventDefault();
    var c=this.c.value.toUpperCase().replace(/[^0-9A-Z]/g,''); if(c.length>=4) location.href='/v/'+c;});
})();
</script></body></html>`;
}
