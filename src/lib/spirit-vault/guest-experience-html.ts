import { POUR_AXES, rankPours, toggleFlavor, type GuideBottle, type ShelfBottle } from "./guest-experience";

const hints = ["Caramel, vanilla, honey", "Toasted barrel, char, cedar", "Rye, pepper, cinnamon",
  "Orchard, citrus, dried fruit", "Peat, campfire, roasted agave", "Leather, tobacco, mineral", "Botanicals, mint, tea"];
const json = (value: unknown) => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, c =>
  "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

export function guestExperienceHtml(guide: GuideBottle[], bottles: ShelfBottle[], key: string | undefined, visitKey: string) {
  return '<style>' + css + '</style><script>(' + init.toString() + ')(' + [
    json(guide), json(bottles), json(key ?? null), json(visitKey), json(POUR_AXES), json(hints),
    rankPours.toString(), toggleFlavor.toString(),
  ].join(",") + ');</script>';
}

function init(guide: GuideBottle[], bottles: ShelfBottle[], key: string | null, visitKey: string,
  axes: readonly string[], descriptions: string[], rank: typeof rankPours, toggle: typeof toggleFlavor) {
  function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function button(text: string, action: () => void) {
    const el = node("button", text);
    el.type = "button";
    el.addEventListener("click", action);
    return el;
  }
  function modal(label: string) {
    const dialog = node("dialog", "", "svx");
    dialog.setAttribute("aria-label", label);
    document.body.append(dialog);
    return dialog;
  }
  const links = document.querySelector(".flight-links");
  if (links) {
    let picks: string[] = [];
    const panel = modal("Find your pour");
    function picker() {
      const title = node("h2", "Find your pour");
      title.tabIndex = -1;
      const grid = node("div", "", "svx-flavors");
      const status = node("p", "", "svx-status");
      status.setAttribute("role", "status");
      const go = button("Find my pours", results);
      go.className = "svx-primary";
      const chips = axes.map((axis, index) => {
        const chip = button(axis, () => {
          const next = toggle(picks, axis, axes);
          status.textContent = next === picks ? "Three is the most. Tap one to swap it out." : "";
          picks = next;
          refresh();
        });
        chip.append(node("small", descriptions[index]));
        grid.append(chip);
        return chip;
      });
      function refresh() {
        chips.forEach((chip, index) => chip.setAttribute("aria-pressed", String(picks.includes(axes[index]))));
        go.disabled = !picks.length;
      }
      panel.replaceChildren(button("Close", () => panel.close()), title,
        node("p", "Pick one, two or three flavors you enjoy."), grid, status, go);
      refresh();
      if (panel.open) title.focus();
    }
    function results() {
      const selected = rank(guide, picks, axes);
      const title = node("h2", "Your pours");
      title.tabIndex = -1;
      panel.replaceChildren(button("Close", () => panel.close()), title);
      if (!selected.length) panel.append(node("p", "No matching pours on the shelf right now."));
      for (const bottle of selected) {
        const section = node("section", "", "svx-result");
        section.append(node("h3", bottle.name), node("p", bottle.category));
        for (const axis of picks) {
          const score = Math.max(0, Math.min(10, Number(bottle.flavor[axis]) || 0));
          const row = node("div", "", "svx-score");
          const bar = node("span", "", "svx-meter");
          const fill = node("span", "", "svx-meter-fill");
          fill.style.width = score * 10 + "%";
          bar.setAttribute("aria-hidden", "true");
          bar.append(fill);
          row.append(node("span", axis), bar, node("span", score + " / 10"));
          section.append(row);
        }
        panel.append(section);
      }
      if (selected.length === 3) {
        const flight = node("a", "Make these my flight", "svx-primary");
        flight.href = "/vault/flights?" + new URLSearchParams({
          lineup: selected.map(bottle => bottle.slug).join(","), count: "3",
        }).toString() + "#build";
        panel.append(flight);
      }
      panel.append(button("Change my flavors", picker));
      title.focus();
    }
    const open = button("Find your pour", () => { picker(); panel.showModal(); });
    open.className = "svx-guide-button";
    links.append(open);
  }

  if (!key || !bottles.length) return;
  const storageKey = "spirit-vault:reveal:" + visitKey;
  {
    try { if (sessionStorage.getItem(storageKey)) return; } catch { /* storage unavailable */ }
  }
  const dialog = modal("Open the Spirit Vault");
  dialog.classList.add("svx-reveal");
  const title = node("h2", "Welcome to the Vault");
  title.tabIndex = -1;
  const welcome = node("div", "", "svx-welcome");
  welcome.append(title, button("Step inside", finish));
  const stage = node("div", "", "svx-stage");
  const bookcase = node("div", "", "svx-bookcase");
  let opened = false;
  let finished = false;
  let keyReady = false;
  function finish() {
    if (finished) return;
    finished = true;
    try { sessionStorage.setItem(storageKey, "1"); } catch { /* storage unavailable */ }
    if (visitKey.startsWith("visit:")) {
      void fetch("/vault/visit/activity", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "reveal" }), keepalive: true }).catch(() => {});
    }
    dialog.close();
    dialog.remove();
    document.querySelector<HTMLElement>(".svx-guide-button")?.focus();
  }
  function open() {
    if (opened) return;
    opened = true;
    welcome.hidden = false;
    hint.style.visibility = "hidden";
    stage.classList.add("svx-open");
    function reveal() {
      if (finished) return;
      bookcase.hidden = true;
      title.focus();
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) reveal();
    else setTimeout(reveal, 1500);
  }
  for (let shelf = 0; shelf < 4; shelf++) {
    const row = node("div", "", "svx-shelf");
    for (const bottle of bottles.slice(shelf * 6, shelf * 6 + 6)) {
      const isKey = bottle.slug === key;
      const place = isKey ? button("", open) : node("div");
      place.className = "svx-bottle" + (isKey ? " key" : "");
      if (isKey) place.setAttribute("aria-label", "Tap " + bottle.name + " to open the Vault");
      const photo = node("img");
      photo.alt = "";
      photo.addEventListener("load", () => {
        place.style.flexGrow = String(photo.naturalWidth / photo.naturalHeight);
        photo.classList.add("ready");
        if (isKey) keyReady = true;
      });
      // Never leave a guest looking for a bottle that didn't arrive.
      photo.addEventListener("error", () => { if (isKey) finish(); else photo.remove(); });
      photo.src = "/vault/photo?" + new URLSearchParams({ slug: bottle.slug, v: bottle.photo, size: "shelf" }).toString();
      place.append(photo);
      row.append(place);
    }
    bookcase.append(row);
  }
  welcome.hidden = true;
  stage.append(welcome, bookcase);
  const rail = node("div", "", "svx-reveal-rail");
  rail.append(node("span", "Echo\u2019s Reserve", "svx-place"), button("Skip", finish));
  const hint = node("p", "One of these bottles opens the Vault. Tap the one that\u2019s glowing.", "svx-hint");
  dialog.append(rail, stage, hint);
  dialog.addEventListener("cancel", event => { event.preventDefault(); finish(); });
  // Only draw the focus box for someone actually using a keyboard.
  dialog.addEventListener("keydown", () => dialog.classList.add("svx-tabbed"));
  dialog.showModal();
  setTimeout(() => { if (!keyReady) finish(); }, 6000);
  dialog.querySelector<HTMLElement>(".key")?.focus({ preventScroll: true });
}

const css = `
.svx{position:fixed;inset:50% auto auto 50%;transform:translate(-50%,-50%);margin:0;box-sizing:border-box;width:min(94%,36rem);max-height:92dvh;overflow:auto;padding:1.15rem;background:#0e0d0c;color:#ede6d8;border:1px solid #795b39;font:1rem/1.45 "Libre Caslon Text",Georgia,serif}
.svx::backdrop{background:#090807e8}
.svx h2{font:400 2.4rem/1.08 "Libre Caslon Display",Georgia,serif;margin:.6rem 0}
.svx h3{font:400 1.35rem/1.18 "Libre Caslon Display",Georgia,serif;margin:0}
.svx p{margin:.35rem 0 .65rem}
.svx button,.svx a{min-height:44px;border:1px solid #795b39;background:#1a1714;color:#ede6d8;font:inherit;padding:7px 12px;cursor:pointer}
.svx :focus-visible,.svx-guide-button:focus-visible{outline:2px solid #ede6d8;outline-offset:3px}
.svx .svx-primary,.svx button[aria-pressed=true]{background:#c9a46a;color:#14110d;border-color:#c9a46a}
.svx a.svx-primary{display:inline-flex;align-items:center;text-decoration:none;margin:8px 8px 0 0}
.svx button:disabled{opacity:.5;cursor:default}
.svx-flavors{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.svx-flavors button{text-align:left;min-height:67px}
.svx-flavors small{display:block;font-size:.75rem}
.svx-status{min-height:1.45em;font-size:.9rem}
.svx-result{padding:.65rem 0;border-top:1px solid #3b3630}
.svx-score{display:grid;grid-template-columns:3.5rem minmax(0,1fr) 3.3rem;align-items:center;gap:7px;font-size:.8rem}
.svx-meter{display:block;height:8px;background:#2c2723}
.svx-meter-fill{display:block;height:100%;background:#C9A46A}
.flight-links .svx-guide-button{display:block;flex:0 0 100%;width:100%;text-align:center;min-height:44px;padding:13px 12px;border-radius:7px;font:600 14px system-ui;background:transparent;color:#edc99c;border:1px solid #95704e;cursor:pointer}
dialog.svx-reveal[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;position:fixed;inset:0;transform:none;width:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden}
.svx-reveal-rail{display:flex;align-items:center;justify-content:space-between;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 8px 18px;z-index:1}
.svx-reveal-rail button{min-width:64px}
.svx-place{font:400 1.35rem/1 "Libre Caslon Display",Georgia,serif;color:#d8b98a}
.svx-hint{margin:0!important;padding:12px 16px max(14px,env(safe-area-inset-bottom));text-align:center;font-size:.95rem;line-height:1.35;color:#d9cfbd}
.svx-reveal .svx-stage{position:relative;width:min(100%,31rem);margin-inline:auto;min-height:0;overflow:hidden}
.svx [hidden]{display:none}
/* #182520 matches the photo backdrop, and "lighten" hides what's left of each photo's edge. */
.svx-bookcase{position:absolute;inset:0;isolation:isolate;background:#182520;display:grid;grid-template-rows:repeat(4,minmax(0,1fr));min-width:0}
.svx-shelf{display:flex;align-items:flex-end;padding:7px 3px 0;border-bottom:5px solid #6b4a2b;min-height:0;min-width:0}
/* Each bottle takes room by its own shape (set when its photo loads), so they stand shoulder to shoulder. */
.svx .svx-bottle{position:relative;flex:.38 1 0;min-width:0;min-height:44px;height:100%;padding:0;margin:0;background:none;border:0}
.svx-bottle img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:bottom;mix-blend-mode:lighten;opacity:0;transition:opacity .5s;pointer-events:none}
.svx-bottle img.ready{opacity:1}
/* The glow fades on its own layer: a filter or opacity on the bottle itself would cut its blend with the shelf. */
.svx .key::before{content:"";position:absolute;z-index:-1;inset:-6% -28% -2%;background:radial-gradient(closest-side,#f0b45c,#c9822f90 52%,#c9822f00);animation:svx-glow 1.8s ease-in-out infinite alternate}
.svx .key:focus{outline:none}
.svx-tabbed .key:focus-visible{outline:2px solid #f0c98a;outline-offset:-3px}
@keyframes svx-glow{from{opacity:.55}to{opacity:1}}
.svx-welcome{position:absolute;inset:0;display:grid;align-content:center;justify-items:center;text-align:center;gap:14px;padding:1.5rem}
.svx-welcome [tabindex="-1"]:focus{outline:none}
.svx-bookcase{transition:transform 1.15s cubic-bezier(.7,0,.25,1) .2s}
.svx-open .svx-bookcase{transform:translateX(-101%)}
@media(prefers-reduced-motion:reduce){.svx *{transition:none!important;animation:none!important}
.svx .key::before{animation:none}}
`;
