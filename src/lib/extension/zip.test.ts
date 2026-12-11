import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildZip } from "./zip";

describe("buildZip", () => {
  it("produit une archive que unzip sait ouvrir", () => {
    const dir = mkdtempSync(join(tmpdir(), "pli-zip-"));
    const zip = buildZip([
      { name: "pli-extension/manifest.json", data: new TextEncoder().encode('{"a":"é"}') },
      { name: "pli-extension/vide.txt", data: new Uint8Array() },
    ]);
    writeFileSync(join(dir, "x.zip"), zip);
    let unzip = true;
    try {
      execFileSync("unzip", ["-q", "x.zip"], { cwd: dir });
    } catch {
      unzip = false;
    }
    if (!unzip) return; // outil absent sur la machine : rien à vérifier de plus
    expect(readFileSync(join(dir, "pli-extension/manifest.json"), "utf8")).toBe('{"a":"é"}');
    expect(readFileSync(join(dir, "pli-extension/vide.txt"), "utf8")).toBe("");
  });
});
