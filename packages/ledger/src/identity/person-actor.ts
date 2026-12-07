const AGENT_LOGINS = [
  "ghost",
  "claude",
  "cursoragent",
  "copilot",
  "devin-ai-integration",
  "codex",
  "chatgpt-codex-connector",
];

const AUTOMATED_MAILBOXES = [
  "noreply",
  "no-reply",
  "donotreply",
  "do-not-reply",
  "notification",
  "notifications",
  "mailer-daemon",
  "postmaster",
  "bounce",
  "bounces",
];

const AGENT_NAMES: ReadonlySet<string> = new Set([
  "capy",
  "claude",
  "cursor",
  "codex",
  "devin",
  "copilot",
  "chatgpt",
  "cyrus",
  "sweep",
]);

const anyCase = (word: string) =>
  word.replace(
    /[a-z]/gi,
    (letter) => `[${letter.toLowerCase()}${letter.toUpperCase()}]`
  );

const alternatives = (words: readonly string[]) => words.map(anyCase).join("|");

const patternOf = (branches: readonly string[]) =>
  new RegExp(branches.map((branch) => `^${branch}`).join("|"));

const BOT_BRANCHES = [
  "[^:]+:(bot|app):",
  `github:user:(${alternatives(AGENT_LOGINS)})$`,
  `github:user:.*\\[${anyCase("bot")}\\]$`,
  "slack:user:[^:]+:USLACKBOT$",
  `email:user:(${alternatives(AUTOMATED_MAILBOXES)})@`,
];

const BOT_ACTOR = patternOf(BOT_BRANCHES);

export const NOT_A_PERSON = patternOf(["avazal:", ...BOT_BRANCHES]);

const OPAQUE_ID = /^(avazal|linear|slack):/;

export const UNKNOWN_NAME = "Unknown";

export const accountName = (actor: string) =>
  (!OPAQUE_ID.test(actor) && actor.split(":").at(-1)) || UNKNOWN_NAME;

const isNamedAgent = (actor: string, name: string | undefined) =>
  name !== undefined &&
  actor.startsWith("linear:user:") &&
  AGENT_NAMES.has(name.trim().toLowerCase());

export const isBotActor = (actor: string, name?: string) =>
  BOT_ACTOR.test(actor) || isNamedAgent(actor, name);

export const isPersonActor = (actor: string, name?: string) =>
  !(actor.startsWith("avazal:") || isBotActor(actor, name));
