import { mkdir } from "node:fs/promises";
import { platform } from "node:os";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { assertDemoUp, REPO_ROOT } from "./demo-stack";
import { resolveEncoder } from "./encode";
import { recordStoryboard } from "./record";
import { STORYBOARDS } from "./storyboards";

const USAGE = `usage: bun run demo:record <storyboard...|all> [--dark] [--no-captions] [--out dir] [--scale 1|2] [--fps n] [--no-reset]
       bun run demo:record --list`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dark: { type: "boolean", default: false },
    "no-captions": { type: "boolean", default: false },
    "no-reset": { type: "boolean", default: false },
    list: { type: "boolean", default: false },
    out: { type: "string", default: ".e2e/demo/videos" },
    scale: { type: "string", default: platform() === "darwin" ? "2" : "1" },
    fps: { type: "string", default: "30" },
  },
});

if (values.list) {
  for (const { name, title, summary } of STORYBOARDS) {
    console.log(`${name.padEnd(18)} ${title}: ${summary}`);
  }
  process.exit(0);
}

const wanted = positionals.includes("all")
  ? STORYBOARDS
  : positionals.map((name) => {
      const found = STORYBOARDS.find((storyboard) => storyboard.name === name);
      if (found === undefined) {
        console.error(`unknown storyboard "${name}"; see --list\n${USAGE}`);
        process.exit(1);
      }
      return found;
    });

if (wanted.length === 0) {
  console.error(USAGE);
  process.exit(1);
}

await assertDemoUp();
const out = resolve(REPO_ROOT, values.out);
await mkdir(out, { recursive: true });
const encoder = resolveEncoder();
const scale = Number(values.scale);
const browser = await chromium.launch({
  args: [
    "--hide-scrollbars",
    "--force-color-profile=srgb",
    `--force-device-scale-factor=${scale}`,
  ],
});
try {
  for (const storyboard of wanted) {
    await recordStoryboard(browser, encoder, storyboard, {
      dark: values.dark,
      captions: !values["no-captions"],
      reset: !values["no-reset"],
      scale,
      fps: Number(values.fps),
      out,
    });
  }
} finally {
  await browser.close();
}
