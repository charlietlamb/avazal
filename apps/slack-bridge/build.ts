import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    origin: { type: "string", default: "http://localhost:3005" },
    "trust-extension": { type: "string", multiple: true, default: [] },
  },
});
const origin = new URL(values.origin ?? "http://localhost:3005").origin;
const trusted = values["trust-extension"] ?? [];
const root = import.meta.dir;
const out = resolve(root, "dist");
await mkdir(out, { recursive: true });
const bundle = await Bun.build({
  entrypoints: [resolve(root, "src/worker.ts")],
  outdir: out,
  target: "browser",
  minify: true,
  define: {
    AVAZAL_ORIGIN: JSON.stringify(origin),
    TRUSTED_EXTENSION_IDS: JSON.stringify(trusted),
  },
});
if (!bundle.success) {
  throw new AggregateError(bundle.logs, "Slack bridge bundle failed");
}
await writeFile(
  resolve(out, "manifest.json"),
  JSON.stringify(
    {
      manifest_version: 3,
      name: "Avazal Slack bridge",
      version: "0.0.1",
      description:
        "Syncs your followed Slack threads from your signed-in Slack tab into Avazal.",
      permissions: ["alarms", "scripting", "storage", "tabs"],
      host_permissions: ["https://app.slack.com/*", `${origin}/*`],
      background: { service_worker: "worker.js", type: "module" },
      action: { default_popup: "popup.html" },
      externally_connectable: {
        matches: ["https://app.slack.com/*", `${origin}/*`],
        ...(trusted.length > 0 ? { ids: trusted } : {}),
      },
    },
    null,
    2
  )
);
await Promise.all(
  ["popup.html", "popup.js"].map((file) =>
    copyFile(resolve(root, file), resolve(out, file))
  )
);
console.log(`Built ${out} for ${origin}`);
