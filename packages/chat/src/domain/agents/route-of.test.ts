import { describe, expect, test } from "bun:test";
import { AgentIdentityId } from "@avazal/schema/agents/identity";
import type { RoutableIdentity, Route } from "@avazal/schema/agents/route";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import { UserId } from "@avazal/schema/principal";
import {
  heardFrom,
  matchHandle,
  type RouteContext,
  type RoutedMessage,
  routeOf,
} from "./route-of";

const BOT = ExternalId.make("U0AVAZAL");
const ALICE = ExternalId.make("U0ALICE");

const identity = (handle: string, name: string): RoutableIdentity => ({
  id: AgentIdentityId.make(`agid_${handle}`),
  name,
  handle,
  audience: "org",
  ownerUserId: UserId.make("user_alice"),
});

const claude = identity("claude", "Claude");
const codex = identity("codex", "Codex");
const coder = identity("coder", "Coder");
const IDENTITIES = [claude, codex, coder];

const text = (value: string): Inline => ({ _tag: "Text", text: value });
const bot: Inline = { _tag: "MemberMention", memberId: BOT };

const message = (
  inlines: readonly Inline[],
  overrides: Partial<RoutedMessage> = {}
): RoutedMessage => ({
  id: ExternalId.make("1700000000.000200"),
  author: { _tag: "Member", memberId: ALICE } as RoutedMessage["author"],
  content: { blocks: [{ _tag: "Section", inlines }] },
  thread: null,
  ...overrides,
});

const reply = (inlines: readonly Inline[]) =>
  message(inlines, {
    thread: { rootId: ExternalId.make("1700000000.000100") },
  });

const CHANNEL: RouteContext = {
  botUserId: BOT,
  direct: false,
  dmChoice: null,
  threadOwner: null,
};
const DM: RouteContext = { ...CHANNEL, direct: true };

const wake = (
  target: RoutableIdentity,
  prompt: string,
  kind: "Mention" | "Reply" | "DirectMessage",
  addressed: boolean
): Route => ({ _tag: "Wake", identityId: target.id, prompt, kind, addressed });

describe("routeOf", () => {
  test.each([
    ["@Avazal claude …", [bot, text(" claude fix the build")], "fix the build"],
    [
      "@Avazal claude: …",
      [bot, text(" claude: fix the build")],
      "fix the build",
    ],
    [
      "@Avazal captain=claude …",
      [bot, text(" captain=claude fix it")],
      "fix it",
    ],
    ["@Avazal Claude, …", [bot, text(" Claude, ship it")], "ship it"],
    ["@Avazal cla: (unique prefix)", [bot, text(" cla: ship it")], "ship it"],
  ])("%s wakes Claude", (_, inlines, prompt) => {
    expect(routeOf(message(inlines), IDENTITIES, CHANNEL)).toEqual(
      wake(claude, prompt, "Mention", true)
    );
  });

  test("an ambiguous prefix asks who was meant", () => {
    expect(
      routeOf(message([bot, text(" co: ship it")]), IDENTITIES, CHANNEL)
    ).toEqual({ _tag: "Ask", candidates: [codex.id, coder.id] });
  });

  test("a bare word after the bot is not a prefix match", () => {
    expect(
      routeOf(message([bot, text(" co ship it")]), IDENTITIES, CHANNEL)
    ).toEqual({ _tag: "Ask", candidates: IDENTITIES.map((found) => found.id) });
  });

  test("an unknown handle after the bot asks with every identity", () => {
    expect(
      routeOf(message([bot, text(" gemini: hi")]), IDENTITIES, CHANNEL)
    ).toEqual({ _tag: "Ask", candidates: IDENTITIES.map((found) => found.id) });
  });

  test("@Avazal with no handle in an owned thread goes to the thread's identity", () => {
    expect(
      routeOf(reply([bot, text(" can you retry")]), IDENTITIES, {
        ...CHANNEL,
        threadOwner: codex.id,
      })
    ).toEqual(wake(codex, "can you retry", "Mention", true));
  });

  test.each([
    ["@claude what changed today?", "what changed today?"],
    ["hey @Claude, summarise this thread", "hey summarise this thread"],
    ["claude: ship it", "ship it"],
    ["Claude, are you there", "are you there"],
  ])("a typed %s wakes Claude unaddressed", (typed, prompt) => {
    expect(routeOf(message([text(typed)]), IDENTITIES, CHANNEL)).toEqual(
      wake(claude, prompt, "Mention", false)
    );
  });

  test.each([
    "claudette can you look",
    "I asked claude yesterday",
    "email@claude.dev",
    "@claude",
  ])("%s wakes nobody", (typed) => {
    expect(routeOf(message([text(typed)]), IDENTITIES, CHANNEL)).toEqual({
      _tag: "None",
    });
  });

  test("a bare reply in an identity's thread wakes it", () => {
    expect(
      routeOf(reply([text("looks good, merge it")]), IDENTITIES, {
        ...CHANNEL,
        threadOwner: claude.id,
      })
    ).toEqual(wake(claude, "looks good, merge it", "Reply", false));
  });

  test("a typed handle in a thread beats the thread's identity", () => {
    expect(
      routeOf(reply([text("codex: take over")]), IDENTITIES, {
        ...CHANNEL,
        threadOwner: claude.id,
      })
    ).toEqual(wake(codex, "take over", "Mention", false));
  });

  test("a reply in a thread no identity owns wakes nobody", () => {
    expect(routeOf(reply([text("thanks")]), IDENTITIES, CHANNEL)).toEqual({
      _tag: "None",
    });
  });

  test("a thread root is not a reply to itself", () => {
    const root = message([text("starting a thread")], {
      thread: { rootId: ExternalId.make("1700000000.000200") },
    });
    expect(
      routeOf(root, IDENTITIES, { ...CHANNEL, threadOwner: claude.id })
    ).toEqual({ _tag: "None" });
  });

  test("a DM to the app picks the identity by handle", () => {
    expect(
      routeOf(message([text("codex: review my PR")]), IDENTITIES, DM)
    ).toEqual(wake(codex, "review my PR", "DirectMessage", true));
  });

  test("a DM without a handle goes to the identity last used there", () => {
    expect(
      routeOf(message([text("and the tests?")]), IDENTITIES, {
        ...DM,
        dmChoice: claude.id,
      })
    ).toEqual(wake(claude, "and the tests?", "DirectMessage", true));
  });

  test("a DM with no handle and no history asks", () => {
    expect(routeOf(message([text("hello")]), IDENTITIES, DM)).toEqual({
      _tag: "Ask",
      candidates: IDENTITIES.map((found) => found.id),
    });
  });

  test("a message posted by an identity never wakes anyone", () => {
    const own = message([text("@codex your turn")], {
      author: {
        _tag: "App",
        name: "Claude",
        identityId: claude.id,
      } as RoutedMessage["author"],
    });
    expect(routeOf(own, IDENTITIES, CHANNEL)).toEqual({ _tag: "None" });
  });

  test("a post-as-me message carrying identity metadata never wakes anyone", () => {
    const own = message([text("@codex your turn")], {
      author: {
        _tag: "Member",
        memberId: ALICE,
        identityId: claude.id,
      } as RoutedMessage["author"],
    });
    expect(routeOf(own, IDENTITIES, CHANNEL)).toEqual({ _tag: "None" });
  });

  test("deleted messages wake nobody", () => {
    const gone = message([text("@claude hi")], { deletedAt: new Date(0) });
    expect(routeOf(gone, IDENTITIES, CHANNEL)).toEqual({ _tag: "None" });
  });

  test("an empty prompt wakes nobody", () => {
    expect(
      routeOf(message([bot, text(" claude:")]), IDENTITIES, CHANNEL)
    ).toEqual({ _tag: "None" });
  });

  test("a Slack Connect member is routed by id like anyone else", () => {
    const outsider = message([text("claude: hi from acme")], {
      author: {
        _tag: "Member",
        memberId: ExternalId.make("U0ACME"),
      } as RoutedMessage["author"],
    });
    expect(routeOf(outsider, IDENTITIES, CHANNEL)).toEqual(
      wake(claude, "hi from acme", "Mention", false)
    );
  });
});

describe("matchHandle", () => {
  test("the full handle wins over a longer prefix", () => {
    const short = identity("co", "Co");
    expect(matchHandle("co", [short, codex], true)).toEqual([short]);
  });

  test("prefixes only match when allowed", () => {
    expect(matchHandle("cla", IDENTITIES, false)).toEqual([]);
    expect(matchHandle("cla", IDENTITIES, true)).toEqual([claude]);
  });
});

describe("heardFrom", () => {
  const author = (memberId: string) =>
    ({ author: { _tag: "Member", memberId } }) as Parameters<
      typeof heardFrom
    >[0];

  test("an owner-only identity hears only its owner", () => {
    expect(heardFrom(author("U0ALICE"), "owner", ALICE)).toBe(true);
    expect(heardFrom(author("U0BOB"), "owner", ALICE)).toBe(false);
  });

  test("an org identity hears every member", () => {
    expect(heardFrom(author("U0BOB"), "org", ALICE)).toBe(true);
  });
});
