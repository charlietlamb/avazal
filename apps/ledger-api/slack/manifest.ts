import { appManifest } from "@avazal/ledger/sources/slack/app-manifest";
import { Either } from "effect";
import { parseApiOrigin } from "./api-origin";

const [input, name = "Avazal Ledger"] = process.argv.slice(2);

if (input === undefined) {
  console.error(
    "usage: bun apps/ledger-api/slack/manifest.ts <api origin> [app name]"
  );
  process.exit(1);
}

const origin = parseApiOrigin(input);

if (Either.isLeft(origin)) {
  console.error(origin.left);
  process.exit(1);
}

console.log(JSON.stringify(appManifest(origin.right, name), null, 2));
