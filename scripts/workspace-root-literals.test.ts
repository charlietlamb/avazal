import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

const SOURCES = "{apps,packages}/*/src/**/*.{ts,tsx,mts}";

const SKIPPED =
  /(^|\/)(node_modules|e2e|fixtures)\/|\.test\.tsx?$|routeTree\.gen\.ts$|packages\/schema\/src\/public\/workspace-path\.ts$/;

const WORKSPACE_LITERAL = /(["'`])\/w(?=[/?#]|\1)/g;

const TYPED_ROUTE = /(?:\b(?:to|from)\s*[=:]\s*\{?\s*|createFileRoute\(\s*)$/;

export const rawWorkspaceLiterals = (source: string) =>
  [...source.matchAll(WORKSPACE_LITERAL)]
    .filter((match) => !TYPED_ROUTE.test(source.slice(0, match.index)))
    .map((match) => source.slice(0, match.index).split("\n").length);

describe("workspace root literals", () => {
  test("flags raw /w strings and allows typed route ids", () => {
    expect(rawWorkspaceLiterals('go("/w/settings")')).toEqual([1]);
    expect(rawWorkspaceLiterals("\nopen(`/w/chat?` + q)")).toEqual([2]);
    expect(rawWorkspaceLiterals('const home = "/w";')).toEqual([1]);
    expect(
      rawWorkspaceLiterals(
        'navigate({ to: "/w/chat" }); <Link to="/w" from="/w/files" />; createFileRoute("/w/chat")'
      )
    ).toEqual([]);
    expect(rawWorkspaceLiterals('"/webhooks" "/well"')).toEqual([]);
  });

  test("app code reaches Workspace paths through WORKSPACE_PATHS or typed routes", () => {
    const found = [...new Bun.Glob(SOURCES).scanSync({ cwd: root })]
      .filter((file) => !SKIPPED.test(file))
      .flatMap((file) =>
        rawWorkspaceLiterals(readFileSync(join(root, file), "utf8")).map(
          (line) => `${file}:${line}`
        )
      );
    expect(found).toEqual([]);
  });
});
