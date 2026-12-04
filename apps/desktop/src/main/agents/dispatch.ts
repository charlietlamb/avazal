import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { DeviceCli } from "@avazal/schema/agents/connections/access";
import type {
  DeviceCommandPayload,
  DeviceCommandResult,
} from "@avazal/schema/agents/devices/device-command";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Match, Option } from "effect";
import type { Checkout } from "./detect";
import type { CliResult, RunCli } from "./run-cli";

interface CloudStart {
  readonly branch: string;
  readonly prompt: string;
  readonly target: string;
}

interface CloudArgv {
  readonly send?: (id: string, text: string) => readonly string[];
  readonly start: (start: CloudStart) => readonly string[];
  readonly status?: (id: string) => readonly string[];
}

export interface CloudStatus {
  readonly detail: string;
  readonly final: boolean;
  readonly state: RunState;
}

const literal = (text: string) => (text.startsWith("-") ? ` ${text}` : text);

export const CLOUD_ARGV = {
  claude: {
    start: ({ prompt }) => ["--cloud", literal(prompt)],
    send: (id, text) => ["-p", literal(text), "--cloud", id],
  },
  codex: {
    start: ({ prompt, target, branch }) => [
      "cloud",
      "exec",
      "--env",
      target,
      "--branch",
      branch,
      literal(prompt),
    ],
    status: (id) => ["cloud", "status", id],
  },
} satisfies Record<DeviceCli, CloudArgv>;

const STARTED: Record<DeviceCli, RegExp> = {
  claude: /https:\/\/claude\.ai\/code\/(session_\w+)/,
  codex: /https:\/\/chatgpt\.com\/codex\/tasks\/(task_\w+)/,
};

const SENT = /Sent to cloud session/;
const STATUS_LINE = /^\[(PENDING|READY|APPLIED|ERROR)\]\s*(.*)$/;
const LINE_BREAK = /\r?\n/;
const REMOTE_PREFIX = /^[^/]+\//;

const CODEX_STATES = {
  PENDING: { state: "working", final: false },
  READY: { state: "done", final: true },
  APPLIED: { state: "done", final: true },
  ERROR: { state: "failed", final: true },
} as const satisfies Record<string, Pick<CloudStatus, "final" | "state">>;

const lines = (text: string) =>
  text
    .split(LINE_BREAK)
    .map((line) => line.trim())
    .filter((line) => line !== "");

export const parseStarted = (cli: DeviceCli, stdout: string) =>
  Option.map(Option.fromNullable(STARTED[cli].exec(stdout)), ([url, id]) => ({
    sessionId: id ?? url,
    url,
  }));

const parseSent = ({ code, stdout }: CliResult) =>
  code === 0 && SENT.test(stdout);

export const parseCodexStatus = (
  stdout: string
): Option.Option<CloudStatus> => {
  const [first, ...rest] = lines(stdout);
  const match = STATUS_LINE.exec(first ?? "");
  if (match === null) {
    return Option.none();
  }
  const [, label, title] = match;
  return Option.some({
    ...CODEX_STATES[label as keyof typeof CODEX_STATES],
    detail: [title, ...rest].filter(Boolean).join(" · "),
  });
};

const failed = (message: string): DeviceCommandResult => ({
  _tag: "Failed",
  message,
});

const failure = (result: CliResult, fallback: string) =>
  failed(
    lines(result.stderr).at(-1) ?? lines(result.stdout).at(-1) ?? fallback
  );

const inWorktree = async (
  run: RunCli,
  checkout: Checkout,
  use: (dir: string) => Promise<CliResult>
) => {
  const dir = await mkdtemp(join(tmpdir(), "avazal-cloud-"));
  try {
    const added = await run("git", [
      "-C",
      checkout.path,
      "worktree",
      "add",
      "--detach",
      dir,
      checkout.base,
    ]);
    return added.code === 0 ? await use(dir) : added;
  } finally {
    await run("git", [
      "-C",
      checkout.path,
      "worktree",
      "remove",
      "--force",
      dir,
    ]);
    await rm(dir, { recursive: true, force: true });
  }
};

export const makeDispatch = (
  run: RunCli,
  checkouts: () => readonly Checkout[]
) => {
  const start = async (
    cli: DeviceCli,
    prompt: string,
    targetId: string | null
  ) => {
    const checkout = checkouts().find(({ repo }) => repo === targetId);
    if (checkout === undefined) {
      return failed(`${targetId ?? "That repository"} isn't checked out here.`);
    }
    const argv = CLOUD_ARGV[cli].start({
      prompt,
      target: checkout.repo,
      branch: checkout.base.replace(REMOTE_PREFIX, ""),
    });
    const result =
      cli === "claude"
        ? await inWorktree(run, checkout, (dir) => run(cli, argv, dir))
        : await run(cli, argv, checkout.path);
    return Option.match(parseStarted(cli, result.stdout), {
      onNone: () =>
        failure(result, `${HARNESS_INFO[cli].name} didn't start a session.`),
      onSome: ({ sessionId, url }): DeviceCommandResult => ({
        _tag: "Started",
        sessionId,
        url,
      }),
    });
  };

  const send = async (cli: DeviceCli, sessionId: string, text: string) => {
    const argv: CloudArgv = CLOUD_ARGV[cli];
    if (argv.send === undefined) {
      return failed(`${HARNESS_INFO[cli].name} takes follow-ups in its app.`);
    }
    const result = await run(cli, argv.send(sessionId, text));
    return parseSent(result)
      ? ({ _tag: "Sent" } as const)
      : failure(result, "The follow-up wasn't sent.");
  };

  return {
    run: (payload: DeviceCommandPayload): Promise<DeviceCommandResult> =>
      Match.valueTags(payload, {
        Start: ({ cli, prompt, targetId }) => start(cli, prompt, targetId),
        Send: ({ cli, sessionId, text }) => send(cli, sessionId, text),
      }),
    follows: (cli: DeviceCli) =>
      (CLOUD_ARGV[cli] as CloudArgv).status !== undefined,
    status: async (cli: DeviceCli, sessionId: string) => {
      const argv: CloudArgv = CLOUD_ARGV[cli];
      if (argv.status === undefined) {
        return Option.none();
      }
      const result = await run(cli, argv.status(sessionId));
      return result.code === 0
        ? parseCodexStatus(result.stdout)
        : Option.none<CloudStatus>();
    },
  };
};
