import { expect, it } from "vitest";
import { visitEngineScript } from "./visit-engine";
it("escapes data embedded in the existing bottle engine script", () => {
  const html = visitEngineScript("2026-12-14T20:00:00Z", ['</script><img src=x onerror=alert(1)>']);
  expect(html.match(/<\/script>/g)).toHaveLength(1);
  expect(html).toContain('\\u003c/script>');
});
