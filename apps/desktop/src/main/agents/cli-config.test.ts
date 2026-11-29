import { expect, mock, test } from "bun:test";
import fs, { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import fsPromises from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  fixture,
  makeCheckout,
  stubCalls,
  stubEnv,
} from "../../../e2e/stub-cli/stub-cli";
import { makeRunCli } from "./run-cli";

const touched: string[] = [];

const recorded = <M extends object>(module: M): M =>
  Object.fromEntries(
    Object.entries(module).map(([name, value]) => [
      name,
      typeof value === "function"
        ? (...args: unknown[]) => {
            for (const arg of args) {
              if (typeof arg === "string" || arg instanceof URL) {
                touched.push(String(arg));
              }
            }
            return value(...args);
          }
        : value,
    ])
  ) as M;

mock.module("node:fs", () => recorded(fs));
mock.module("node:fs/promises", () => recorded(fsPromises));

test("detection and dispatch never read ~/.claude or ~/.codex", async () => {
  const { detect, checkoutRoots } = await import("./detect");
  const { makeDispatch } = await import("./dispatch");
  const home = mkdtempSync(join(tmpdir(), "avazal-home-"));
  for (const dir of [".claude", ".codex"]) {
    mkdirSync(join(home, dir));
    writeFileSync(
      join(home, dir, "auth.json"),
      fixture("claude-auth-status.json")
    );
  }
  const [code = ""] = checkoutRoots(home);
  makeCheckout(code, "acme/web");
  const log = join(tmpdir(), `avazal-stub-${process.pid}.log`);
  const run = makeRunCli(stubEnv(log, home));
  touched.length = 0;
  const found = await detect(run, checkoutRoots(home));
  const dispatch = makeDispatch(run, () => found.checkouts);
  await dispatch.run({
    _tag: "Start",
    cli: "claude",
    prompt: "Fix it",
    targetId: "acme/web",
  });
  await dispatch.run({
    _tag: "Send",
    cli: "claude",
    sessionId: "session_01",
    text: "More",
  });
  await dispatch.run({
    _tag: "Start",
    cli: "codex",
    prompt: "Fix it",
    targetId: "acme/web",
  });
  await dispatch.status("codex", "task_e_1");
  expect(found.clis.map(({ cli }) => cli)).toEqual(["claude", "codex"]);
  expect(touched.some((path) => path.startsWith(code))).toBe(true);
  const configDirs = [join(home, ".claude"), join(home, ".codex")];
  const paths = [...touched, ...stubCalls(log).map(({ cwd }) => cwd)];
  expect(
    paths.filter((path) => configDirs.some((dir) => path.startsWith(dir)))
  ).toEqual([]);
});
