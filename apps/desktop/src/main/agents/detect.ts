import { access, readdir } from "node:fs/promises";
import { join } from "node:path";
import { DeviceCli } from "@avazal/schema/agents/connections/access";
import type { CliStatus } from "@avazal/schema/agents/devices/device";
import { Array as Arr, Effect, Option, Schema } from "effect";
import type { CliResult, RunCli } from "./run-cli";

export interface Checkout {
  readonly base: string;
  readonly path: string;
  readonly repo: string;
}

export interface Detected {
  readonly checkouts: readonly Checkout[];
  readonly clis: readonly CliStatus[];
}

type SignIn = Pick<CliStatus, "account" | "plan" | "signedIn">;

const CHECKOUT_DIRS = ["code", "Developer", "dev", "src", "projects", "GitHub"];
const MAX_CHECKOUTS = 200;
const GIT_CONCURRENCY = 8;
const DEFAULT_BASE = "origin/main";
const GITHUB_REMOTE = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/;
const VERSION = /\d+\.\d+\.\d+/;
const CHATGPT_LOGIN = /Logged in using ChatGPT/;
const SUBSCRIPTION_AUTH = new Set(["claude.ai", "oauth_token"]);
const SIGNED_OUT: SignIn = { signedIn: false, account: null, plan: null };

const decodeClaudeAuth = Schema.decodeUnknownOption(
  Schema.parseJson(
    Schema.Struct({
      loggedIn: Schema.Boolean,
      authMethod: Schema.optional(Schema.String),
      email: Schema.optional(Schema.NullOr(Schema.String)),
      subscriptionType: Schema.optional(Schema.NullOr(Schema.String)),
    })
  )
);

export const parseClaudeAuth = ({ stdout }: CliResult): SignIn =>
  Option.match(decodeClaudeAuth(stdout), {
    onNone: () => SIGNED_OUT,
    onSome: (auth) => ({
      signedIn:
        auth.loggedIn && SUBSCRIPTION_AUTH.has(auth.authMethod ?? "claude.ai"),
      account: auth.email ?? null,
      plan: auth.subscriptionType ?? null,
    }),
  });

export const parseCodexLogin = ({ code, stdout, stderr }: CliResult): SignIn =>
  code === 0 && CHATGPT_LOGIN.test(`${stderr}${stdout}`)
    ? { signedIn: true, account: null, plan: "chatgpt" }
    : SIGNED_OUT;

export const parseVersion = (stdout: string) =>
  VERSION.exec(stdout)?.[0] ?? null;

const SIGN_IN = {
  claude: { args: ["auth", "status", "--json"], parse: parseClaudeAuth },
  codex: { args: ["login", "status"], parse: parseCodexLogin },
} satisfies Record<
  DeviceCli,
  { readonly args: readonly string[]; readonly parse: (r: CliResult) => SignIn }
>;

export const repoOf = (remote: string) =>
  GITHUB_REMOTE.exec(remote.trim())?.[1] ?? null;

export const checkoutRoots = (home: string) =>
  CHECKOUT_DIRS.map((dir) => join(home, dir));

const checkoutAt = async (run: RunCli, path: string) => {
  const remote = await run("git", ["-C", path, "remote", "get-url", "origin"]);
  const repo = remote.code === 0 ? repoOf(remote.stdout) : null;
  if (repo === null) {
    return null;
  }
  const head = await run("git", [
    "-C",
    path,
    "symbolic-ref",
    "--short",
    "refs/remotes/origin/HEAD",
  ]);
  const base = head.code === 0 ? head.stdout.trim() : DEFAULT_BASE;
  return { path, repo, base };
};

const isRepo = (dir: string) =>
  access(join(dir, ".git")).then(
    () => true,
    () => false
  );

const childRepos = async (root: string) => {
  const dirs = await readdir(root, { withFileTypes: true }).then(
    (entries) =>
      entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => join(root, entry.name)),
    () => []
  );
  const repos = await Promise.all(dirs.map(isRepo));
  return dirs.filter((_, index) => repos[index]);
};

export const findCheckouts = async (
  run: RunCli,
  roots: readonly string[]
): Promise<readonly Checkout[]> => {
  const dirs = (await Promise.all(roots.map(childRepos))).flat();
  const found = await Effect.runPromise(
    Effect.forEach(dirs, (dir) => Effect.promise(() => checkoutAt(run, dir)), {
      concurrency: GIT_CONCURRENCY,
    })
  );
  return Arr.dedupeWith(
    found.filter((checkout) => checkout !== null),
    (a, b) => a.repo === b.repo
  ).slice(0, MAX_CHECKOUTS);
};

const statusOf = async (
  run: RunCli,
  cli: DeviceCli,
  targets: CliStatus["targets"]
): Promise<CliStatus | null> => {
  const version = await run(cli, ["--version"]);
  if (version.code !== 0) {
    return null;
  }
  const { args, parse } = SIGN_IN[cli];
  return {
    cli,
    version: parseVersion(version.stdout),
    ...parse(await run(cli, args)),
    targets,
  };
};

export const detect = async (
  run: RunCli,
  roots: readonly string[]
): Promise<Detected> => {
  const checkouts = await findCheckouts(run, roots);
  const targets = checkouts.map(({ repo }) => ({ id: repo, label: repo }));
  const clis = await Promise.all(
    DeviceCli.literals.map((cli) => statusOf(run, cli, targets))
  );
  return { checkouts, clis: clis.filter((status) => status !== null) };
};
