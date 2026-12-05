import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Metafile } from "./bundle-violations";

export const ledgerApiEntry = "apps/ledger-api/src/ledger-http.ts";

export const buildLedgerApiMetafile = async (root: string) => {
  const outdir = await mkdtemp(join(tmpdir(), "ledger-api-bundle-"));
  try {
    const metafile = join(outdir, "metafile.json");
    const build = Bun.spawn(
      [
        "bun",
        "build",
        ledgerApiEntry,
        "--target=bun",
        `--outdir=${outdir}`,
        `--metafile=${metafile}`,
      ],
      { cwd: root, stdout: "ignore", stderr: "inherit" }
    );
    if ((await build.exited) !== 0) {
      throw new Error(`bun build ${ledgerApiEntry} failed`);
    }
    return (await Bun.file(metafile).json()) as Metafile;
  } finally {
    await rm(outdir, { force: true, recursive: true });
  }
};
