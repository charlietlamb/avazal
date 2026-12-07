import { describe, expect, test } from "bun:test";
import {
  accountName,
  isPersonActor,
  NOT_A_PERSON,
} from "../../src/identity/person-actor";
import { isBot } from "../../src/sources/github/authored";
import { actorOf } from "../../src/sources/slack/mapping/message-people";

const UNSUPPORTED = /\(\?[<!=]|\\p\{/;
const channel = { teamId: "T1", id: "C1" } as Parameters<typeof actorOf>[0];

describe("person actor", () => {
  test.each([
    "github:bot:dependabot[bot]",
    "github:user:ghost",
    "github:user:Ghost",
    "github:user:renovate[bot]",
    "github:user:cursoragent",
    "github:user:Copilot",
    "github:user:devin-ai-integration",
    "github:user:claude",
    "slack:bot:T1:B1",
    "slack:user:T1:USLACKBOT",
    "linear:app:a1",
    "email:user:noreply@github.com",
    "email:user:no-reply@accounts.google.com",
    "email:user:mailer-daemon@googlemail.com",
    "avazal:system",
  ])("%s is not a person", (actor) => {
    expect(isPersonActor(actor)).toBe(false);
    expect(NOT_A_PERSON.test(actor)).toBe(true);
  });

  test.each([
    "github:user:charlietlamb",
    "github:user:ghostwriter",
    "slack:user:T1:U1",
    "linear:user:u1",
    "email:user:jo@globex.com",
    "email:user:noreplyfan@globex.com",
  ])("%s is a person", (actor) => {
    expect(isPersonActor(actor)).toBe(true);
  });

  test("a named agent without a provider flag is not a person", () => {
    expect(isPersonActor("linear:user:u9", " Capy ")).toBe(false);
    expect(isPersonActor("linear:user:u9", "Charlie")).toBe(true);
    expect(isPersonActor("slack:user:T1:U9", "Claude")).toBe(true);
    expect(isPersonActor("github:user:devin", "Devin")).toBe(true);
    expect(isPersonActor("github:bot:x", "Ada")).toBe(false);
  });

  test("the pattern avoids syntax Postgres rejects", () => {
    expect(NOT_A_PERSON.source).not.toMatch(UNSUPPORTED);
    expect(NOT_A_PERSON.flags).toBe("");
  });

  test("github bots are Bot type, [bot] logins, ghost and agent accounts", () => {
    expect(isBot({ login: "x", type: "Bot" })).toBe(true);
    expect(isBot({ login: "dependabot[bot]", type: "User" })).toBe(true);
    expect(isBot({ login: "ghost", type: "User" })).toBe(true);
    expect(isBot({ login: "cursoragent", type: "User" })).toBe(true);
    expect(isBot({ login: "ada", type: "User" })).toBe(false);
  });

  test.each([
    ["github:user:og2701", "og2701"],
    ["github:bot:vercel[bot]", "vercel[bot]"],
    ["email:user:owen@example.com", "owen@example.com"],
    ["slack:user:T07NPTDCU69:U0AV9PNNMS7", "Unknown"],
    ["linear:user:31294a88-2831-4f8c-b4f1-1f6d9bd03745", "Unknown"],
    ["avazal:user:ChYEkyj4GgZhC52GTxVWauvwRiiWcupR", "Unknown"],
  ])("an unnamed %s reads as %s, never as an opaque id", (actor, name) => {
    expect(accountName(actor)).toBe(name);
  });

  test("a slack user Slack flags as a bot is a bot", () => {
    const people = { U1: { name: "Ada" } };
    expect(actorOf(channel, people, "U1", undefined)).toBe("slack:user:T1:U1");
    expect(
      actorOf(channel, { U1: { name: "x", bot: true } }, "U1", undefined)
    ).toBe("slack:bot:T1:U1");
  });
});
