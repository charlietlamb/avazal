import { appManifest } from "@avazal/ledger/sources/slack/app-manifest";

const [origin, name = "Avazal Ledger"] = process.argv.slice(2);

if (origin === undefined) {
  console.error(
    "usage: bun apps/ledger-api/slack/manifest.ts <api origin> [app name]"
  );
  process.exit(1);
}

console.log(JSON.stringify(appManifest(new URL(origin), name), null, 2));
