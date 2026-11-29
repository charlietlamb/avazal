import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixture, makeCheckout, stubEnv } from "../../../e2e/stub-cli/stub-cli";
import {
  checkoutRoots,
  detect,
  findCheckouts,
  parseClaudeAuth,
  parseCodexLogin,
  parseVersion,
  repoOf,
} from "./detect";
import { makeRunCli } from "./run-cli";

const out = (stdout: string, code = 0) => ({ code, stdout, stderr: "" });

describe("detect", () => {
  test("reads Claude's sign-in from auth status", () => {
    expect(parseClaudeAuth(out(fixture("claude-auth-status.json")))).toEqual({
      signedIn: true,
      account: "alice@example.com",
      plan: "max",
    });
    expect(
      parseClaudeAuth(out(fixture("claude-auth-status-signed-out.json"), 1))
    ).toEqual({ signedIn: false, account: null, plan: null });
    expect(parseClaudeAuth(out("not json"))).toMatchObject({ signedIn: false });
  });

  test("reads Codex's ChatGPT sign-in from stderr", () => {
    const status = (stderr: string, code: number) => ({
      code,
      stdout: "",
      stderr,
    });
    expect(
      parseCodexLogin(status(fixture("codex-login-status.txt"), 0))
    ).toMatchObject({ signedIn: true });
    expect(
      parseCodexLogin(status(fixture("codex-login-status-signed-out.txt"), 1))
    ).toMatchObject({ signedIn: false });
    expect(
      parseCodexLogin(status("API key configured - sk-proj-***abcde", 0))
    ).toMatchObject({ signedIn: false });
  });

  test("parses versions and GitHub remotes", () => {
    expect(parseVersion(fixture("claude-version.txt"))).toBe("2.1.329");
    expect(parseVersion(fixture("codex-version.txt"))).toBe("0.172.0");
    expect(repoOf("git@github.com:acme/web.git\n")).toBe("acme/web");
    expect(repoOf("https://github.com/acme/web")).toBe("acme/web");
    expect(repoOf("https://gitlab.com/acme/web.git")).toBeNull();
  });

  test("lists both CLIs with the GitHub checkouts as targets", async () => {
    const home = mkdtempSync(join(tmpdir(), "avazal-detect-"));
    const [code = ""] = checkoutRoots(home);
    mkdirSync(join(code, "notes"), { recursive: true });
    const path = makeCheckout(code, "acme/web");
    const run = makeRunCli(stubEnv(join(home, "log"), home));
    const found = await detect(run, [code]);
    expect(found.checkouts).toEqual([
      { path, repo: "acme/web", base: "origin/main" },
    ]);
    const targets = [{ id: "acme/web", label: "acme/web" }];
    expect(found.clis).toEqual([
      {
        cli: "claude",
        version: "2.1.329",
        signedIn: true,
        account: "alice@example.com",
        plan: "max",
        targets,
      },
      {
        cli: "codex",
        version: "0.172.0",
        signedIn: true,
        account: null,
        plan: "chatgpt",
        targets,
      },
    ]);
  });

  test("runs git only in repositories, a few at a time", async () => {
    const root = mkdtempSync(join(tmpdir(), "avazal-detect-"));
    for (let index = 0; index < 12; index++) {
      makeCheckout(root, `acme/repo${index}`);
      mkdirSync(join(root, `notes${index}`));
    }
    const real = makeRunCli(process.env);
    const paths: string[] = [];
    let active = 0;
    let peak = 0;
    const run: typeof real = async (command, args, cwd) => {
      paths.push(args[1] ?? "");
      active += 1;
      peak = Math.max(peak, active);
      const result = await real(command, args, cwd);
      active -= 1;
      return result;
    };
    expect(await findCheckouts(run, [root])).toHaveLength(12);
    expect(paths.filter((path) => path.includes("notes"))).toEqual([]);
    expect(peak).toBeLessThanOrEqual(8);
  });

  test("leaves out a CLI that isn't installed", async () => {
    const home = mkdtempSync(join(tmpdir(), "avazal-detect-"));
    const missing = async () => out("", -1);
    expect(await detect(missing, [home])).toEqual({ checkouts: [], clis: [] });
  });
});
