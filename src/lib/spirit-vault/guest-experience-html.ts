import { POUR_AXES, rankPours, toggleFlavor, type GuideBottle } from "./guest-experience";

const hints = ["Caramel, vanilla, honey", "Toasted barrel, char, cedar", "Rye, pepper, cinnamon",
  "Orchard, citrus, dried fruit", "Peat, campfire, roasted agave", "Leather, tobacco, mineral", "Botanicals, mint, tea"];
const json = (value: unknown) => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, c =>
  "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

export function guestExperienceHtml(guide: GuideBottle[], bottles: { slug: string; name: string }[], key: string | undefined, visitKey: string) {
  return '<style>' + css + '</style><script>(' + init.toString() + ')(' + [
    json(guide), json(bottles), json(key ?? null), json(visitKey), json(POUR_AXES), json(hints),
    rankPours.toString(), toggleFlavor.toString(),
  ].join(",") + ');</script>';
}

function init(guide: GuideBottle[], bottles: { slug: string; name: string }[], key: string | null, visitKey: string,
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
          const bar = node("meter");
          bar.min = 0;
          bar.max = 10;
          bar.value = score;
          bar.setAttribute("aria-label", axis);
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
  const doors = node("div", "", "svx-doors");
  let opened = false;
  let finished = false;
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
        shape.append(node("span", "", "svx-neck"), node("span", bottle.name, "svx-label"));
        row.append(shape);
      }
      door.append(row);
    }
    doors.append(door);
  }
  welcome.hidden = true;
  stage.append(doors, welcome);
  dialog.append(stage, node("p", "One of these bottles opens the Vault. Tap the one that's glowing."),
    button("Skip", finish));
  dialog.addEventListener("cancel", event => { event.preventDefault(); finish(); });
  dialog.showModal();
  dialog.querySelector<HTMLElement>(".key")?.focus();
}

const css = `
.svx{box-sizing:border-box;width:min(94%,36rem);max-height:92dvh;overflow:auto;padding:1.15rem;background:#0e0d0c;color:#ede6d8;border:1px solid #795b39;font:1rem/1.45 "Libre Caslon Text",Georgia,serif}
.svx::backdrop{background:#090807e8}
.svx h2{font:400 2.4rem/1.08 "Libre Caslon Display",Georgia,serif;margin:.6rem 0}
.svx h3{font:400 1.35rem/1.18 "Libre Caslon Display",Georgia,serif;margin:0}
.svx p{margin:.35rem 0 .65rem}
.svx button,.svx a,.flight-links .svx-guide-button{min-height:44px;border:1px solid #795b39;background:#1a1714;color:#ede6d8;font:inherit;padding:7px 12px;cursor:pointer}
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
.svx-score meter{width:100%;accent-color:#c9a46a}
.svx-stage{position:relative;perspective:900px}
.svx-doors{display:grid;grid-template-columns:1fr 1fr;min-height:336px}
.svx [hidden]{display:none}
.svx-door{background:#231912;border:4px solid #533b25;display:grid;grid-template-rows:repeat(4,1fr)}
.svx-door.left{transform-origin:left}.svx-door.right{transform-origin:right}
.svx-shelf{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;gap:4px;border-bottom:4px solid #533b25;padding:2px}
.svx .svx-bottle{position:relative;min-height:72px;width:90%;margin:0 auto;padding:16px 2px 4px;background:#614128;border:1px solid #ae8151;border-radius:20% 20% 8% 8%;display:flex;align-items:end;justify-content:center;transform-origin:bottom;min-width:0}
.svx-neck{position:absolute;top:0;left:39%;width:22%;height:17px;background:#614128;border-top:5px solid #c9a46a}
.svx-label{background:#ede2cb;color:#20160f;font-size:.61rem;line-height:1.1;overflow-wrap:anywhere;padding:2px;width:96%;text-align:center}
.svx .key{box-shadow:0 0 13px 2px #c9a46a}
.svx-welcome{min-height:336px;display:grid;align-content:center;justify-items:start}
.svx-open .key{transform:rotateX(-35deg);transition:transform .32s}
.svx-open .left{transform:rotateY(-95deg);transition:transform .95s .4s}
.svx-open .right{transform:rotateY(95deg);transition:transform .95s .4s}
@media(prefers-reduced-motion:reduce){.svx *{transition:none!important}}
`;
