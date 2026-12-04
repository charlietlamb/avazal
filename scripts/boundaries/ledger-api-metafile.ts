import { join } from "node:path";
import type { Metafile } from "./bundle-violations";

export const ledgerApiEntry = "apps/ledger-api/src/main.ts";

export const buildLedgerApiMetafile = async (root: string) => {
  const build = await Bun.build({
    entrypoints: [join(root, ledgerApiEntry)],
    metafile: true,
    target: "bun",
  });
  return build.metafile as Metafile;
};
