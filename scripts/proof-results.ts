import { readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

export interface PreparedProofFile {
  path: string;
  original: string;
}

/** Validate before starting a run that will send transactions. */
export function prepareProofFile(file: string, chainId: number): PreparedProofFile {
  const path = realpathSync(file);
  if (basename(path).toLowerCase() === "mainnet_proofs.md" && chainId !== 177) {
    throw new Error("Only a chain 177 run may update MAINNET_PROOFS.md; use a separate file for test runs");
  }
  const original = readFileSync(path, "utf8");
  replaceResults(original, "validation"); // Check the section exists and is unambiguous.
  return { path, original };
}

export function replaceResults(doc: string, table: string): string {
  const headings = [...doc.matchAll(/^## Results[ \t]*\r?$/gm)];
  if (headings.length !== 1) throw new Error('Proof file must have exactly one "## Results" heading');
  const start = headings[0].index!;
  const endOfHeading = start + headings[0][0].replace(/\r$/, "").length;
  const nextHeading = /^##[ \t]+/gm;
  nextHeading.lastIndex = endOfHeading;
  const next = nextHeading.exec(doc);
  const eol = doc.includes("\r\n") ? "\r\n" : "\n";
  const rest = next ? doc.slice(next.index) : "";
  return doc.slice(0, endOfHeading) + eol + eol + table.replace(/\r?\n/g, eol) + eol + (rest ? eol + rest : "");
}

/** Atomically replace the section only after all steps passed and the file has not changed. */
export function writeProofResults(prepared: PreparedProofFile, table: string, allPassed: boolean): void {
  if (!allPassed) throw new Error("Proof run failed; results were not written");
  if (readFileSync(prepared.path, "utf8") !== prepared.original) {
    throw new Error("Proof file changed during the run; results were not written");
  }
  const updated = replaceResults(prepared.original, table);
  const temp = join(dirname(prepared.path), `.lex-proof-${randomUUID()}.tmp`);
  try {
    writeFileSync(temp, updated, { flag: "wx", mode: statSync(prepared.path).mode & 0o777 });
    renameSync(temp, prepared.path);
  } finally {
    try { unlinkSync(temp); } catch (e: any) { if (e.code !== "ENOENT") throw e; }
  }
}
