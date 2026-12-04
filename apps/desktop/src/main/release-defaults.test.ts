import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WORK_API_ORIGIN, WORK_ORIGIN } from "@avazal/schema/public/endpoints";

const scripts = ["release.sh", "branch-app.sh"];

describe("desktop build defaults", () => {
  test.each(scripts)("%s defaults to the work hosts", (script) => {
    const source = readFileSync(
      join(import.meta.dirname, "../../scripts", script),
      "utf8"
    );
    expect(source).toContain(`AVAZAL_API_URL:-${WORK_API_ORIGIN}`);
    expect(source).toContain(`AVAZAL_WEB_URL:-${WORK_ORIGIN}`);
  });
});
