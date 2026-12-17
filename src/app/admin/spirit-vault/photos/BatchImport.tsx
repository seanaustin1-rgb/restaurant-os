"use client";
import { useEffect, useState, useRef } from "react";
import {
  prepare,
  sendPhoto,
  unpack,
  type Candidate,
  type Listing,
} from "./photo-batch";
type Entry = ReturnType<typeof prepare>[number];
function Thumb({ blob }: { blob: Blob }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <img
        loading="lazy"
        className="rounded object-contain"
        alt="Review full photo"
        width={64}
        height={96}
        src={url}
      />
    </a>
  ) : null;
}
export default function BatchImport({
  bottles,
  busy,
  lock,
  saved,
}: {
  bottles: Listing[];
  busy: boolean;
  lock: (b: boolean) => void;
  saved: (slug: string, version: string) => void;
}) {
  const [rows, setRows] = useState<Entry[]>([]),
    [notice, say] = useState(""),
    [errors, report] = useState<string[]>([]),
    [editing, edit] = useState(-1),
    [running, run] = useState(false);
  const stop = useRef(false);
  const lookup = new Map(bottles.map((b) => [b.slug, b]));
  const selected = rows.filter((r) => r.selected && !r.done);
  const replacements = selected.filter(
    (r) => lookup.get(r.slug)?.version,
  ).length;
  function change(i: number, values: Partial<Entry>) {
    setRows((old) => old.map((r, j) => (i === j ? { ...r, ...values } : r)));
  }
  async function review(files: File[]) {
    if (!files.length || busy) return;
    if (
      rows.some((r) => !r.done) &&
      !confirm(
        "Start a new review? Previously uploaded photos will stay in the Vault.",
      )
    )
      return;
    lock(true);
    edit(-1);
    setRows([]);
    report([]);
    const all: Candidate[] = [],
      bad: string[] = [];
    try {
      for (const file of files) {
        say("Checking " + file.name);
        try {
          const batch = await unpack(file, file.name);
          if (all.length + batch.length > 400) {
            bad.push(
              file.name +
                " exceeds this review’s 400-photo limit. Choose it separately.",
            );
            continue;
          }
          all.push(...batch);
        } catch {
          bad.push(
            file.name +
              " could not be read. Re-export the original Quick Photo ZIP.",
          );
        }
      }
      report(bad);
      setRows(prepare(all, bottles));
      say(
        all.length
          ? "Review labels before uploading. Tap a photo to enlarge it."
          : "No photos ready.",
      );
    } finally {
      lock(false);
    }
  }
  async function upload() {
    if (!selected.length || busy) return;
    if (
      !confirm(
        "Upload " +
          selected.length +
          " photos to this Vault? " +
          replacements +
          " existing photos will be replaced. Photos on published listings will be visible to guests.",
      )
    )
      return;
    lock(true);
    run(true);
    stop.current = false;
    let ok = 0,
      failed = 0;
    try {
      for (const row of selected) {
        if (stop.current) break;
        const i = rows.indexOf(row),
          bottle = lookup.get(row.slug);
        if (!bottle) continue;
        say(
          "Uploading " +
            (ok + failed + 1) +
            " of " +
            selected.length +
            " · " +
            bottle.name,
        );
        try {
          const version = await sendPhoto(row.jpeg, bottle);
          saved(row.slug, version);
          change(i, { done: true, selected: false, error: "" });
          ok++;
        } catch (e) {
          failed++;
          change(i, {
            error:
              e instanceof Error ? e.message : "Check connection and retry.",
          });
        }
      }
      say(
        ok +
          " uploaded · " +
          failed +
          " failed" +
          (stop.current ? " · Paused" : "") +
          (failed ? " · Review errors and retry the remaining photos." : ""),
      );
    } finally {
      run(false);
      lock(false);
    }
  }
  const control =
    "rounded border border-copper-dim px-3 py-2 text-copper-soft disabled:opacity-50";
  const button = (
    <button
      className="w-full rounded bg-copper-soft p-3 text-black disabled:opacity-50"
      disabled={busy || !selected.length}
      onClick={upload}
    >
      Upload selected ({selected.length})
    </button>
  );
  return (
    <section className="space-y-3 rounded-xl border border-copper-dim p-4">
      <h2 className="font-display text-xl">Import Bottle360 ZIPs</h2>
      <p className="text-sm">
        Choose one or more original ZIPs. Only exact matches without a photo or
        duplicate are selected automatically.
      </p>
      <input
        type="file"
        multiple
        accept=".zip,application/zip"
        aria-label="Bottle360 ZIPs"
        disabled={busy}
        className="block w-full py-2"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          void review(files);
        }}
      />
      {errors.map((e, i) => (
        <p key={i} role="alert">
          {e}
        </p>
      ))}
      <p role="status" className="text-copper-soft">
        {notice}
      </p>
      {!!rows.length && (
        <>
          <p>
            {rows.length} total · {rows.filter((r) => r.done).length} uploaded ·{" "}
            {selected.length} selected · {replacements} replacements
          </p>
          {running ? (
            <button
              className={control}
              onClick={() => {
                stop.current = true;
                say("Finishing current photo…");
              }}
            >
              Pause after this photo
            </button>
          ) : (
            button
          )}
          <div className="max-h-[55vh] overflow-y-auto">
            {rows.map((r, i) => {
              const b = lookup.get(r.slug),
                conflict =
                  !!b &&
                  rows.some(
                    (o) =>
                      o !== r && o.slug === r.slug && (o.selected || o.done),
                  );
              return (
                <div
                  key={i}
                  className="flex items-start gap-3 border-t border-copper-dim py-3"
                >
                  <div className="w-16 shrink-0">
                    <Thumb blob={r.jpeg} />
                  </div>
                  <div className="min-w-0 flex-1 break-words">
                    <p>{r.name}</p>
                    <p className="text-xs text-muted">
                      {r.source} · {r.id}
                    </p>
                    {r.duplicate && (
                      <p className="text-sm text-copper-soft">
                        Duplicate ID · {r.updatedAt}
                      </p>
                    )}
                    {r.done ? (
                      <p>Uploaded to {b?.name}</p>
                    ) : (
                      <>
                        <button
                          className="my-1 text-left text-sm text-copper-soft underline"
                          disabled={busy}
                          onClick={() => edit(editing === i ? -1 : i)}
                        >
                          {b
                            ? "Vault · " + b.name + " · Change"
                            : "Match to a Vault bottle"}
                        </button>
                        {editing === i && (
                          <select
                            aria-label={"Match " + r.name}
                            className="w-full rounded bg-black p-2 text-white"
                            disabled={busy}
                            value={r.slug}
                            onChange={(e) => {
                              change(i, {
                                slug: e.target.value,
                                selected: false,
                                error: "",
                              });
                              edit(-1);
                            }}
                          >
                            <option value="">Skip this photo</option>
                            {bottles.map((x) => (
                              <option key={x.slug} value={x.slug}>
                                {x.name} · {x.slug}
                                {x.version ? " · Has photo" : ""}
                              </option>
                            ))}
                          </select>
                        )}
                        {conflict ? (
                          <p className="text-sm">
                            Already selected or uploaded in this review.
                          </p>
                        ) : (
                          b && (
                            <label className="block py-2">
                              <input
                                type="checkbox"
                                disabled={busy}
                                checked={r.selected}
                                onChange={(e) =>
                                  change(i, { selected: e.target.checked })
                                }
                              />{" "}
                              {b.version ? "Replace existing photo" : "Include"}
                            </label>
                          )
                        )}
                        {r.error && <p role="alert">{r.error}</p>}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
