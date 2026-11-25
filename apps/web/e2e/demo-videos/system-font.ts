import { readFile } from "node:fs/promises";
import { platform } from "node:os";
import { fileURLToPath } from "node:url";
import type { BrowserContext } from "@playwright/test";

const FONT_URL = "/__demo/system-font.woff2";

const addFace = (url: string) => {
  const face = new FontFace("Segoe UI", `url("${url}") format("woff2")`, {
    weight: "100 900",
    display: "block",
  });
  document.fonts.add(face);
  face.load().catch(() => undefined);
};

/* Off macOS the app's system font stack falls back to a generic sans;
   Inter stands in for San Francisco so recordings match what Mac users see. */
export const useMacSystemFont = async (context: BrowserContext) => {
  if (platform() === "darwin") {
    return;
  }
  const font = await readFile(
    fileURLToPath(
      import.meta.resolve(
        "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"
      )
    )
  );
  await context.route(`**${FONT_URL}`, (route) =>
    route.fulfill({ body: font, contentType: "font/woff2" })
  );
  await context.addInitScript(addFace, FONT_URL);
};
