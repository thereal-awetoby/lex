import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { prepareProofFile, replaceResults, writeProofResults } from "../proof-results.ts";

const original = "# Proofs\n\n## Results\n\nNo results yet.\n\n## Verify\n\nKeep this section.\n";

test("replace only the Results section and preserve other headings", () => {
  assert.equal(replaceResults(original, "### Run\n\n| result |"),
    "# Proofs\n\n## Results\n\n### Run\n\n| result |\n\n## Verify\n\nKeep this section.\n");
  assert.equal(replaceResults("## Results\r\nold\r\n## Verify\r\n", "ok\nnext"),
    "## Results\r\n\r\nok\r\nnext\r\n\r\n## Verify\r\n");
  assert.throws(() => replaceResults("## Results\nfirst\n## Results\nsecond", "new"));
  assert.throws(() => replaceResults("## My Results\nold", "new"));
});

test("write only on success and reject concurrent changes", () => {
  const dir = mkdtempSync(join(tmpdir(), "lex-proofs-"));
  try {
    const path = join(dir, "LOCAL_PROOFS.md"); writeFileSync(path, original);
    let prepared = prepareProofFile(path, 31337);
    assert.throws(() => writeProofResults(prepared, "fail", false), /failed/);
    assert.equal(readFileSync(path, "utf8"), original);
    writeFileSync(path, original + "other edit\n");
    assert.throws(() => writeProofResults(prepared, "ok", true), /changed/);
    assert.equal(readFileSync(path, "utf8"), original + "other edit\n");
    prepared = prepareProofFile(path, 31337);
    writeProofResults(prepared, "### Local run", true);
    assert.match(readFileSync(path, "utf8"), /## Results\n\n### Local run\n\n## Verify/);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test("only chain 177 can update the mainnet proof document, including via symlink", () => {
  const dir = mkdtempSync(join(tmpdir(), "lex-proofs-"));
  try {
    const path = join(dir, "MAINNET_PROOFS.md"); const alias = join(dir, "local.md");
    writeFileSync(path, original); symlinkSync(path, alias);
    assert.throws(() => prepareProofFile(path, 133), /Only a chain 177 run/);
    assert.throws(() => prepareProofFile(alias, 31337), /Only a chain 177 run/);
    assert.equal(readFileSync(path, "utf8"), original);
    assert.doesNotThrow(() => prepareProofFile(path, 177));
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
