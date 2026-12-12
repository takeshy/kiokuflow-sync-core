import assert from "node:assert/strict";
import test from "node:test";
import { rebindReplacements, occupiedRenameTargets, assertRegistrySnapshot } from "../src/protocol/index.ts";

const old = { files: { a: { name: "a.md", md5Checksum: "base" } }, pathToId: { "a.md": "a" } };
test("a replacement preserves the last synced content and does not mutate tracking", () => {
  const result = rebindReplacements(old, { b: { name: "A.md" } }, true);
  assert.deepEqual(result, { files: { b: old.files.a }, pathToId: { "a.md": "b" } });
  assert.equal(old.pathToId["a.md"], "a");
});
test("ambiguous names and tracked moves never change identity", () => {
  assert.equal(rebindReplacements(old, { b: { name: "a.md" }, c: { name: "a.md" } }), old);
  assert.equal(rebindReplacements(old, { a: { name: "z.md" }, b: { name: "a.md" } }), old);
  assert.deepEqual([...occupiedRenameTargets([["a", "B"], ["c", "C"]], ["b","c"], true)], ["B"]);
});
test("concurrent registry changes include publish state, not property order", () => {
  const files = { a: { name: "x", shared: true, size: undefined } };
  assertRegistrySnapshot({ files }, { files: { a: { shared: true, name: "x" } } });
  assert.throws(() => assertRegistrySnapshot({ files }, { files: { a: { name: "x" } } }), /changed/);
});
