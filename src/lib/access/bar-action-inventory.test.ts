import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import reviewed from "./bar-action-inventory.json";

function* files(directory: string): Generator<string> {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path)) yield path;
  }
}

it("inventories exported server actions so new actions require an authorization review", () => {
  const found: string[] = [];
  for (const path of files("src/app")) {
    const source = readFileSync(path, "utf8");
    if (!/^\s*["']use server["'];?/.test(source)) continue;
    const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    for (const node of tree.statements) {
      if (ts.isFunctionDeclaration(node) && node.name && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        found.push(path.replaceAll("\\", "/") + ":" + node.name.text);
      }
    }
  }
  expect(found.sort()).toEqual(reviewed);
});
