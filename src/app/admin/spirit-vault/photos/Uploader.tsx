"use client";
import { useEffect, useState } from "react";
const pilot = "https://bottle360-pilot.vercel.app";
type Bottle = { slug: string; name: string; version?: string };
export default function Uploader({ bottles }: { bottles: Bottle[] }) {
  const [rows, setRows] = useState(bottles),
    [file, setFile] = useState<Blob>(),
    [id, choose] = useState(""),
    [src, preview] = useState(""),
    [busy, setBusy] = useState(false),
    [status, say] = useState(""),
    [incoming, receive] = useState(false);
  const selected = rows.find((r) => r.slug === id);
  useEffect(() => {
    if (
      !window.opener ||
      new URLSearchParams(location.search).get("from") !== "bottle360"
    )
      return;
    const handler = (event: MessageEvent) => {
      if (
        event.origin !== pilot ||
        event.source !== window.opener ||
        event.data?.type !== "b360:photo"
      )
        return;
      const { slug, blob } = event.data;
      if (
        typeof slug !== "string" ||
        !(blob instanceof Blob) ||
        blob.type !== "image/jpeg" ||
        blob.size > 3000000
      )
        return;
      window.removeEventListener("message", handler);
      const found = bottles.find((r) => r.slug === slug);
      setFile(blob);
      choose(found?.slug || "");
      receive(true);
      say(
        found
          ? "Check the label before uploading."
          : "No exact match for " + slug + ". Select the correct Vault bottle.",
      );
    };
    window.addEventListener("message", handler);
    window.opener.postMessage({ type: "b360:ready" }, pilot);
    return () => window.removeEventListener("message", handler);
  }, [bottles]);
  useEffect(() => {
    if (!file) {
      preview("");
      return;
    }
    const u = URL.createObjectURL(file);
    preview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  async function save() {
    if (!file || !selected || busy) return;
    if (
      selected.version &&
      !confirm("Replace the current photo for " + selected.name + "?")
    )
      return;
    setBusy(true);
    say("Uploading…");
    try {
      const q = new URLSearchParams({ slug: selected.slug });
      if (selected.version) q.set("replace", selected.version);
      const res = await fetch("/admin/spirit-vault/photos/upload?" + q, {
        method: "POST",
        body: file,
        headers: { "x-vault-photo": "front" },
        redirect: "error",
      });
      const result = await res.json();
      if (!res.ok || !result.version) {
        say(result.error || "Upload failed. Try again.");
        return;
      }
      setRows((old) =>
        old.map((r) => (r.slug === id ? { ...r, version: result.version } : r)),
      );
      say("Uploaded " + selected.name + ". You can return to Bottle360.");
      if (incoming)
        window.opener?.postMessage({ type: "b360:saved", slug: id }, pilot);
      setFile(undefined);
      choose("");
      receive(false);
    } catch {
      say("Upload not confirmed. Check your connection and staff sign-in.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <p>
        {rows.filter((r) => !r.version).length} missing in this Vault. Guests
        see photos on published listings.
      </p>
      <p role="status" className="text-copper-soft">
        {status}
      </p>
      {src && (
        <img
          className="mx-auto max-h-72 rounded-lg"
          src={src}
          alt="Photo to upload"
        />
      )}
      <label className="block">
        Bottle
        <select
          disabled={busy}
          className="block w-full rounded bg-black p-3 text-white"
          value={id}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Select a bottle</option>
          {rows.map((r) => (
            <option key={r.slug} value={r.slug}>
              {r.name}
              {r.version ? " · Has photo" : ""}
            </option>
          ))}
        </select>
      </label>
      {selected && <p>{selected.slug}</p>}
      <button
        className="w-full rounded bg-copper-soft p-3 text-black disabled:opacity-40"
        disabled={busy || !selected || !file}
        onClick={save}
      >
        {selected?.version ? "Replace photo" : "Upload to Vault"}
      </button>
      <label className="block">
        Or choose a JPEG up to 3 MB
        <input
          disabled={busy}
          type="file"
          accept="image/jpeg"
          className="block w-full py-3"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.type !== "image/jpeg" || f.size > 3000000) {
              say("Select a JPEG up to 3 MB.");
              setFile(undefined);
              return;
            }
            const match = rows.find(
              (r) => r.slug === f.name.replace(/\.jpe?g$/i, ""),
            );
            choose(match?.slug || "");
            receive(false);
            setFile(f);
            say(
              match
                ? "Confirm the bottle below."
                : "Choose the matching bottle.",
            );
          }}
        />
      </label>
    </div>
  );
}
