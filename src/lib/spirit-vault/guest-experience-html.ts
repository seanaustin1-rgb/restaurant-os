import { POUR_AXES, rankPours, toggleFlavor, shortenBottleLabel, type GuideBottle } from "./guest-experience";

const hints = ["Caramel, vanilla, honey", "Toasted barrel, char, cedar", "Rye, pepper, cinnamon",
  "Orchard, citrus, dried fruit", "Peat, campfire, roasted agave", "Leather, tobacco, mineral", "Botanicals, mint, tea"];
const json = (value: unknown) => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, c =>
  "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

export function guestExperienceHtml(guide: GuideBottle[], bottles: { slug: string; name: string }[], key: string | undefined, visitKey: string) {
  return '<style>' + css + '</style><script>(' + init.toString() + ')(' + [
    json(guide), json(bottles), json(key ?? null), json(visitKey), json(POUR_AXES), json(hints),
    rankPours.toString(), toggleFlavor.toString(), shortenBottleLabel.toString(),
  ].join(",") + ');</script>';
}

function init(guide: GuideBottle[], bottles: { slug: string; name: string }[], key: string | null, visitKey: string,
  axes: readonly string[], descriptions: string[], rank: typeof rankPours, toggle: typeof toggleFlavor, shorten: typeof shortenBottleLabel) {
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
  const labels: { element: HTMLElement; name: string }[] = [];
  const doors = node("div", "", "svx-doors");
  let opened = false;
  let finished = false;
  let observer: ResizeObserver | undefined;
  function finish() {
    if (finished) return;
    finished = true;
    observer?.disconnect();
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
    stage.classList.add("svx-open");
    function reveal() {
      if (finished) return;
      doors.hidden = true;
      welcome.hidden = false;
      title.focus();
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) reveal();
    else setTimeout(reveal, 1500);
  }
  for (let side = 0; side < 2; side++) {
    const door = node("div", "", side ? "svx-door right" : "svx-door left");
    for (let shelf = 0; shelf < 4; shelf++) {
      const row = node("div", "", "svx-shelf");
      for (const bottle of bottles.slice(shelf * 4 + side * 2, shelf * 4 + side * 2 + 2)) {
        const isKey = bottle.slug === key;
        const shape = isKey ? button("", open) : node("div");
        shape.className = "svx-bottle" + (isKey ? " key" : "");
        if (isKey) shape.setAttribute("aria-label", "Tip " + bottle.name + " forward to open the Vault");
        const label = node("span", "", "svx-label");
        shape.title = bottle.name;
        labels.push({ element: label, name: bottle.name });
        shape.append(node("span", "", "svx-cap"), node("span", "", "svx-neck"),
          node("span", "", "svx-bottle-body"), label);
        row.append(shape);
      }
      door.append(row);
    }
    doors.append(door);
  }
  welcome.hidden = true;
  stage.append(doors, welcome);
  const rail = node("div", "", "svx-reveal-rail");
  rail.append(button("Skip", finish));
  const hint = node("p", "One of these bottles opens the Vault. Tap the one that's glowing.", "svx-hint");
  dialog.append(rail, stage, hint);
  dialog.addEventListener("cancel", event => { event.preventDefault(); finish(); });
  dialog.showModal();
  const context = document.createElement("canvas").getContext("2d");
  function fitLabels() {
    if (finished) return;
    for (const { element, name } of labels) {
      const style = getComputedStyle(element);
      const width = element.clientWidth - 7;
      const brand = name.trim().split(/\s+/)[0];
      // Shrink only a label whose brand name is too wide for the bottle.
      for (const size of [10.5, 9.5, 8.5, 7.5]) {
        element.style.fontSize = size + "px";
        if (context) context.font = size + "px " + style.fontFamily;
        if (!context || context.measureText(brand).width <= width) break;
      }
      element.textContent = shorten(name, word => context ? context.measureText(word).width <= width : word.length <= 8);
    }
  }
  fitLabels();
  observer = new ResizeObserver(fitLabels);
  observer.observe(stage);
  void document.fonts?.ready.then(fitLabels);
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
.svx-reveal-rail{display:flex;align-items:center;justify-content:flex-end;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 8px;z-index:1}
.svx-reveal-rail button{min-width:64px}
.svx-hint{margin:0!important;padding:8px 16px max(10px,env(safe-area-inset-bottom));text-align:center;background:#231912;font-size:.9rem;line-height:1.3}
.svx-reveal .svx-stage{width:min(100%,52rem);margin-inline:auto;min-height:0}
.svx-stage{position:relative;perspective:900px}
.svx-doors{display:grid;grid-template-columns:1fr 1fr;height:100%}
.svx [hidden]{display:none}
.svx-door{background:#231912;border:4px solid #533b25;display:grid;grid-template-rows:repeat(4,minmax(0,1fr))}
.svx-door.left{transform-origin:left}.svx-door.right{transform-origin:right}
.svx-shelf{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;gap:4px;border-bottom:4px solid #533b25;padding:2px}
.svx .svx-bottle{position:relative;align-self:end;height:94%;max-height:110px;min-height:44px;width:92%;margin:0 auto;padding:0;background:none;border:0;display:grid;justify-items:center;align-items:end;min-width:0;transform-origin:bottom;isolation:isolate}
.svx-cap,.svx-neck,.svx-bottle-body{position:absolute}
.svx-cap{top:0;left:36%;width:28%;height:11%;background:#c9a46a;border:1px solid #6e4f32;z-index:2}
.svx-neck{top:8%;left:39%;width:22%;height:27%;background:#805537;border:1px solid #ae8151;z-index:1}
.svx-bottle-body{inset:27% 2% 0;background:#614128;border:1px solid #ae8151;border-radius:22% 22% 8% 8%;z-index:1}
.svx-label{position:relative;z-index:2;align-self:end;margin-bottom:6%;background:#ede2cb;color:#20160f;font-size:.66rem;line-height:1.05;padding:2px 3px;width:94%;text-align:center;overflow-wrap:normal;word-break:normal}
.svx .key .svx-bottle-body{box-shadow:0 0 13px 2px #c9a46a}
.svx-welcome{height:100%;display:grid;align-content:center;justify-items:start;padding:1.25rem}
.svx-open .key{transform:rotateX(-35deg);transition:transform .32s}
.svx-open .left{transform:rotateY(-95deg);transition:transform .95s .4s}
.svx-open .right{transform:rotateY(95deg);transition:transform .95s .4s}
@media(prefers-reduced-motion:reduce){.svx *{transition:none!important}}
`;
