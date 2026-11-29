import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Option } from "effect";
import {
  fixture,
  makeCheckout,
  stubCalls,
  stubEnv,
} from "../../../e2e/stub-cli/stub-cli";
import { findCheckouts } from "./detect";
import {
  CLOUD_ARGV,
  makeDispatch,
  parseCodexStatus,
  parseStarted,
} from "./dispatch";
import { makeRunCli } from "./run-cli";

const SESSION = "session_01HJKLMNOPQRSTUVWXYZ";
const TASK = "task_e_68f1c2a9b0d4832c9e1f2b7a";

const setup = async () => {
  const home = mkdtempSync(join(tmpdir(), "avazal-dispatch-"));
  const log = join(home, "log");
  makeCheckout(join(home, "code"), "acme/web");
  const run = makeRunCli(stubEnv(log, home));
  const checkouts = await findCheckouts(run, [join(home, "code")]);
  return { log, dispatch: makeDispatch(run, () => checkouts) };
};

describe("dispatch", () => {
  test("builds the documented argv for each CLI", () => {
    const start = { prompt: "Fix it", target: "acme/web", branch: "main" };
    expect(CLOUD_ARGV.claude.start(start)).toEqual(["--cloud", "Fix it"]);
    expect(CLOUD_ARGV.claude.send(SESSION, "More")).toEqual([
      "-p",
      "More",
      "--cloud",
      SESSION,
    ]);
    expect(CLOUD_ARGV.codex.start(start)).toEqual([
      "cloud",
      "exec",
      "--env",
      "acme/web",
      "--branch",
      "main",
      "Fix it",
    ]);
    expect(CLOUD_ARGV.codex.status(TASK)).toEqual(["cloud", "status", TASK]);
    expect(CLOUD_ARGV.claude.start({ ...start, prompt: "--help" })).toEqual([
      "--cloud",
      " --help",
    ]);
  });

  test("parses the golden outputs", () => {
    expect(parseStarted("claude", fixture("claude-cloud-start.txt"))).toEqual(
      Option.some({
        sessionId: SESSION,
        url: `https://claude.ai/code/${SESSION}`,
      })
    );
    expect(parseStarted("codex", fixture("codex-cloud-exec.txt"))).toEqual(
      Option.some({
        sessionId: TASK,
        url: `https://chatgpt.com/codex/tasks/${TASK}`,
      })
    );
    expect(parseCodexStatus(fixture("codex-cloud-status-pending.txt"))).toEqual(
      Option.some({
        state: "working",
        final: false,
        detail: "Fix the login redirect · acme/web  •  just now · no diff yet",
      })
    );
    expect(parseCodexStatus(fixture("codex-cloud-status-ready.txt"))).toEqual(
      Option.some({
        state: "done",
        final: true,
        detail:
          "Fix the login redirect · acme/web  •  2m ago · +12 -3 in 2 files",
      })
    );
    expect(parseCodexStatus("error: task not found")).toEqual(Option.none());
  });

  test("starts Claude in a throwaway worktree of the default branch", async () => {
    const { log, dispatch } = await setup();
    const result = await dispatch.run({
      _tag: "Start",
      cli: "claude",
      prompt: "Fix the login bug",
      targetId: "acme/web",
    });
    expect(result).toEqual({
      _tag: "Started",
      sessionId: SESSION,
      url: `https://claude.ai/code/${SESSION}`,
    });
    const [call] = stubCalls(log);
    expect(call?.args).toBe("--cloud Fix the login bug");
    expect(call?.cwd).toContain("avazal-cloud-");
    expect(existsSync(call?.cwd ?? "")).toBe(false);
  });

  test("follows up Claude and reports Codex status", async () => {
    const { log, dispatch } = await setup();
    expect(
      await dispatch.run({
        _tag: "Send",
        cli: "claude",
        sessionId: SESSION,
        text: "Add a test",
      })
    ).toEqual({ _tag: "Sent" });
    expect(
      await dispatch.run({
        _tag: "Start",
        cli: "codex",
        prompt: "Fix the login bug",
        targetId: "acme/web",
      })
    ).toMatchObject({ _tag: "Started", sessionId: TASK });
    expect(dispatch.follows("codex")).toBe(true);
    expect(dispatch.follows("claude")).toBe(false);
    expect(await dispatch.status("codex", TASK)).toMatchObject(
      Option.some({ state: "working" })
    );
    expect(await dispatch.status("codex", TASK)).toMatchObject(
      Option.some({ state: "done" })
    );
    expect(stubCalls(log).map(({ cli, args }) => `${cli} ${args}`)).toEqual([
      `claude -p Add a test --cloud ${SESSION}`,
      "codex cloud exec --env acme/web --branch main Fix the login bug",
      `codex cloud status ${TASK}`,
      `codex cloud status ${TASK}`,
    ]);
  });

  test("fails a start for a repository that isn't checked out", async () => {
    const { dispatch } = await setup();
    expect(
      await dispatch.run({
        _tag: "Start",
        cli: "claude",
        prompt: "Fix it",
        targetId: "acme/api",
      })
    ).toEqual({ _tag: "Failed", message: "acme/api isn't checked out here." });
  });
});
