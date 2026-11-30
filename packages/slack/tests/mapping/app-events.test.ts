import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { appEventsOf } from "../../src/mapping/events/app-events";

const team = ExternalId.make("T1");

const linkShared = (links: readonly { domain: string; url: string }[]) => ({
  type: "link_shared",
  channel: "C1",
  user: "U1",
  message_ts: "1.2",
  unfurl_id: "UF1",
  source: "conversations_history",
  links,
});

describe("Slack app events", () => {
  test("app_home_opened becomes HomeOpened for the team and user", () => {
    expect(
      appEventsOf(
        { type: "app_home_opened", user: "U1", tab: "home", event_ts: "1.1" },
        team
      )
    ).toEqual([
      {
        _tag: "HomeOpened",
        workspaceExternalId: team,
        userExternalId: ExternalId.make("U1"),
        tab: "home",
      },
    ]);
  });

  test("link_shared keeps only Avazal links", () => {
    expect(
      appEventsOf(
        linkShared([
          { domain: "avazal.com", url: "https://avazal.com/o/lst_1" },
          { domain: "app.avazal.com", url: "https://app.avazal.com/o/tsk_2" },
          { domain: "evilavazal.com", url: "https://evilavazal.com/o/x" },
          { domain: "github.com", url: "https://github.com/a/b" },
        ]),
        team
      )
    ).toEqual([
      {
        _tag: "LinksShared",
        workspaceExternalId: team,
        channel: ExternalId.make("C1"),
        user: ExternalId.make("U1"),
        messageTs: ExternalId.make("1.2"),
        unfurlId: "UF1",
        source: "conversations_history",
        links: [
          { domain: "avazal.com", url: "https://avazal.com/o/lst_1" },
          { domain: "app.avazal.com", url: "https://app.avazal.com/o/tsk_2" },
        ],
      },
    ]);
  });

  test("SR-05 link_shared for a non-Avazal domain is ignored", () => {
    expect(
      appEventsOf(
        linkShared([{ domain: "example.com", url: "https://example.com" }]),
        team
      )
    ).toEqual([]);
  });

  test("a member's words in an im become DirectMessaged", () => {
    expect(
      appEventsOf(
        {
          type: "message",
          channel: "D1",
          channel_type: "im",
          user: "U1",
          ts: "1.3",
          text: "When a bug comes in, draft a reply",
        },
        team
      )
    ).toEqual([
      {
        _tag: "DirectMessaged",
        workspaceExternalId: team,
        userExternalId: ExternalId.make("U1"),
        channel: ExternalId.make("D1"),
        ts: ExternalId.make("1.3"),
        text: "When a bug comes in, draft a reply",
      },
    ]);
  });

  test.each([
    ["a channel message", { channel_type: "channel" }],
    ["a bot's message", { bot_id: "B1" }],
    ["an edit", { subtype: "message_changed" }],
    ["a thread reply", { thread_ts: "1.1" }],
    ["blank words", { text: "   " }],
  ])("%s announces nothing", (_, change) => {
    expect(
      appEventsOf(
        {
          type: "message",
          channel: "D1",
          channel_type: "im",
          user: "U1",
          ts: "1.3",
          text: "a rule",
          ...change,
        },
        team
      )
    ).toEqual([]);
  });

  test("malformed and unrelated events announce nothing", () => {
    expect(appEventsOf({ type: "app_home_opened", tab: "home" }, team)).toEqual(
      []
    );
    expect(appEventsOf({ type: "reaction_added", user: "U1" }, team)).toEqual(
      []
    );
  });
});
