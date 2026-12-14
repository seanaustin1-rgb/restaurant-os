import { expect, it } from "vitest";
import { tastingOrder } from "./flight-guide";
it("suggests body and smoke progression without treating proof alone as taste intensity", () => {
  const smoky = { name: "peat", body: 4, proofN: 80, flavor: { Smoke: 9 } };
  const bold = { name: "rich", body: 8, proofN: 90, flavor: { Smoke: 0 } };
  const light = { name: "light", body: 3, proofN: 110, flavor: { Smoke: 0 } };
  const original = [smoky, bold, light];
  expect(tastingOrder(original)).toEqual([light, bold, smoky]);
  expect(original[0]).toBe(smoky);
});
