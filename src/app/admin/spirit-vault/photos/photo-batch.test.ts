import { expect, it } from "vitest";
import { prepare, unpack } from "./photo-batch";
// Original Bottle360 ZIP writer with a four-byte JPEG stub. The server decodes images.
const data = Buffer.from(
  "UEsDBBQAAAAAAAAAIQBnKvAQBAAAAAQAAAAHAAAAcnllLmpwZ//Y/9lQSwMEFAAAAAAAAAAhAA7GupFYAAAAWAAAAA0AAABtYW5pZmVzdC5qc29ueyJ2ZXJzaW9uIjoxLCJ0eXBlIjoiZnJvbnQtcGhvdG8iLCJwaG90b3MiOlt7ImlkIjoicnllIiwibmFtZSI6IlJ5ZSIsImZpbGUiOiJyeWUuanBnIn1dfVBLAQIUABQAAAAAAAAAIQBnKvAQBAAAAAQAAAAHAAAAAAAAAAAAAAAAAAAAAAByeWUuanBnUEsBAhQAFAAAAAAAAAAhAA7GupFYAAAAWAAAAA0AAAAAAAAAAAAAAAAAKQAAAG1hbmlmZXN0Lmpzb25QSwUGAAAAAAIAAgBwAAAArAAAAAAA",
  "base64",
);
const read = () => unpack(new Blob([new Uint8Array(data)]), "a.zip");
const bottles = [{ name: "Rye", slug: "rye" }];
it("reads a legacy export and selects a missing exact match", async () => {
  const [r] = prepare(await read(), bottles);
  expect(r).toMatchObject({ selected: true, slug: "rye", duplicate: false });
  expect(r.jpeg.type).toBe("image/jpeg");
});
it("leaves duplicates, replacements and unknown IDs for review", async () => {
  const [r] = await read();
  expect(
    prepare([r, r], bottles).every((x) => x.duplicate && !x.selected),
  ).toBe(true);
  expect(prepare([r], [{ ...bottles[0], version: "one" }])[0].selected).toBe(
    false,
  );
  expect(prepare([r], [])[0].slug).toBe("");
  expect(prepare([{ ...r, automatic: false }], bottles)[0].slug).toBe("");
});
it("rejects corruption and truncation", async () => {
  const bad = new Uint8Array(data);
  bad[39] ^= 1;
  await expect(unpack(new Blob([bad]), "bad.zip")).rejects.toThrow();
  await expect(
    unpack(new Blob([bad.slice(0, 10)]), "bad.zip"),
  ).rejects.toThrow();
});
