import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { nowMillis } from "../support/test-intake";
import {
  bodyOf,
  chooseChannel,
  deliver,
  deliveryRows,
  drain,
  eventRows,
  fake,
  installWorkspace,
  message,
  RUN,
  slackLayer,
  slackTs,
  type Workspace,
} from "../support/test-slack";
import { rows } from "../support/test-store";

const EVENT_ID = /^evt_/;

const setup = (name: string, channel: string, options = {}) =>
  Effect.gen(function* () {
    const org = `org_slack_${name}_${RUN}`;
    const workspace = yield* installWorkspace(org);
    yield* chooseChannel(workspace, channel, options);
    return { org, workspace, at: yield* nowMillis };
  });

const edgesOf = (org: string) =>
  rows<{ from_ref: string; to_ref: string; rel: string; tier: string }>(
    sql`select from_ref, to_ref, rel, tier from ledger.edges where org_id = ${org} and origin = 'envelope' and until_seq is null`
  );

const send = (workspace: Workspace, at: number, event: object) =>
  deliver(workspace, event, { nowMillis: at }).pipe(Effect.zipLeft(drain));

it.live(slackLayer)("slack mapping", (test) => {
  test.effect(
    "A post appends slack.message.posted with full text, author, channel and permalink, and keeps linking context",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("post", "CPOST", {
          name: "checkout",
          topic: "Sessions and carts",
        });
        const ts = slackTs(at, 1);
        yield* send(
          workspace,
          at,
          message(
            "CPOST",
            ts,
            "hey <@UREVIEW> see <https://github.com/acme/api/pull/884|PR 884> fixes ENG-12",
            {
              files: [
                { id: "F1", name: "trace.txt", permalink: "https://files/F1" },
              ],
              attachments: [
                {
                  title: "PR 884",
                  title_link: "https://github.com/acme/api/pull/884",
                  service_name: "GitHub",
                },
              ],
            }
          )
        );
        expect(yield* eventRows(org)).toEqual([
          {
            logical_id: expect.stringMatching(new RegExp(`:CPOST:${ts}$`)),
            type: "slack.message.posted",
            subject: `slack:CPOST:${ts}`,
            actor: `slack:user:${workspace.teamId}:UAUTHOR`,
          },
        ]);
        const stored = yield* bodyOf(org, `CPOST:${ts}`);
        expect(stored.text).toContain("fixes ENG-12");
        expect(stored.url).toContain(`channel=CPOST&message_ts=${ts}`);
        expect(stored.data).toMatchObject({
          ts,
          channel: "CPOST",
          channelName: "checkout",
          channelTopic: "Sessions and carts",
          teamId: workspace.teamId,
          author: "UAUTHOR",
          mentions: ["UREVIEW"],
          links: ["https://github.com/acme/api/pull/884"],
          files: [{ name: "trace.txt", link: "https://files/F1" }],
          attachments: [{ title: "PR 884", service: "GitHub" }],
          provenance: {
            "data.ts": "owner",
            "data.channel": "owner",
            "data.author": "owner",
            "data.mentions": "human",
            text: "human",
            occurredAt: "owner",
          },
        });
      })
  );

  test.effect("A post names its author with their Slack profile", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("named", "CNAMED");
      fake.handlers.set("users.info", (call) => ({
        body: {
          ok: true,
          user: {
            id: call.params.get("user"),
            name: "jim",
            real_name: "Jim Bob",
            profile: {
              display_name: "",
              real_name: "Jim Bob",
              image_72: "https://avatars/jim.png",
            },
          },
        },
      }));
      const ts = slackTs(at, 1);
      yield* send(workspace, at, message("CNAMED", ts, "lunch at 1?")).pipe(
        Effect.ensuring(Effect.sync(() => fake.handlers.delete("users.info")))
      );
      const stored = yield* bodyOf(org, `CNAMED:${ts}`);
      expect(stored.data).toMatchObject({
        actorName: "Jim Bob",
        actorImage: "https://avatars/jim.png",
        provenance: { "data.actorName": "human" },
      });
    })
  );

  test.effect("A bot post marks every authored field as agent", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("bot", "CBOT");
      const ts = slackTs(at, 1);
      yield* send(
        workspace,
        at,
        message("CBOT", ts, "Deploy done <https://ci/1>", {
          user: undefined,
          bot_id: "B1",
          subtype: "bot_message",
        })
      );
      const stored = yield* bodyOf(org, `CBOT:${ts}`);
      expect((yield* eventRows(org))[0]?.actor).toBe(
        `slack:bot:${workspace.teamId}:B1`
      );
      expect(stored.data).toMatchObject({
        provenance: {
          text: "agent",
          "data.links": "agent",
          "data.ts": "owner",
        },
      });
    })
  );

  test.effect("An app's bot user posting with a bot token is a bot actor", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("botuser", "CBOTUSER");
      fake.handlers.set("users.info", (call) => ({
        body: {
          ok: true,
          user: {
            id: call.params.get("user"),
            name: "linear",
            is_bot: true,
            profile: { display_name: "Linear" },
          },
        },
      }));
      const ts = slackTs(at, 1);
      yield* send(
        workspace,
        at,
        message("CBOTUSER", ts, "<@UCHARLIE> ENG-12 needs you", {
          user: "ULINEAR",
          bot_id: "B2",
        })
      ).pipe(
        Effect.ensuring(Effect.sync(() => fake.handlers.delete("users.info")))
      );
      expect((yield* eventRows(org))[0]?.actor).toBe(
        `slack:bot:${workspace.teamId}:B2`
      );
    })
  );

  test.effect(
    "A thread reply writes one verified replies_to edge to its parent",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("reply", "CREPLY");
        const parent = slackTs(at, 1);
        const reply = slackTs(at, 2);
        yield* send(workspace, at, message("CREPLY", parent, "root"));
        yield* send(
          workspace,
          at,
          message("CREPLY", reply, "same here", { thread_ts: parent })
        );
        expect(yield* edgesOf(org)).toEqual([
          {
            from_ref: expect.stringMatching(EVENT_ID),
            to_ref: `slack:CREPLY:${parent}`,
            rel: "replies_to",
            tier: "verified",
          },
        ]);
        const stored = yield* bodyOf(org, `CREPLY:${reply}`);
        expect(stored.data).toMatchObject({
          threadTs: parent,
          parent: `slack:CREPLY:${parent}`,
        });
      })
  );

  test.effect(
    "Bot and app replies under a bot root are captured and each attaches to the root",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("botreply", "CBOTREPLY");
        const root = slackTs(at, 1);
        const bot = { user: undefined, bot_id: "B1", subtype: "bot_message" };
        yield* send(workspace, at, message("CBOTREPLY", root, "build", bot));
        yield* send(
          workspace,
          at,
          message("CBOTREPLY", slackTs(at, 2), "step 1 of 2", {
            ...bot,
            thread_ts: root,
          })
        );
        yield* send(
          workspace,
          at,
          message("CBOTREPLY", slackTs(at, 3), "done", {
            user: "UAPPBOT",
            bot_id: "B2",
            app_id: "A2",
            thread_ts: root,
          })
        );
        yield* send(
          workspace,
          at,
          message("CBOTREPLY", slackTs(at, 4), "thanks", { thread_ts: root })
        );
        expect((yield* eventRows(org)).map((row) => row.actor)).toEqual([
          `slack:bot:${workspace.teamId}:B1`,
          `slack:bot:${workspace.teamId}:B1`,
          `slack:user:${workspace.teamId}:UAPPBOT`,
          `slack:user:${workspace.teamId}:UAUTHOR`,
        ]);
        expect(
          (yield* bodyOf(org, `CBOTREPLY:${slackTs(at, 3)}`)).data
        ).toMatchObject({ botId: "B2", provenance: { text: "agent" } });
        expect((yield* edgesOf(org)).map((edge) => edge.to_ref)).toEqual([
          `slack:CBOTREPLY:${root}`,
          `slack:CBOTREPLY:${root}`,
          `slack:CBOTREPLY:${root}`,
        ]);
      })
  );

  test.effect(
    "An edit is its own event under the edit key, not a conflict",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("edit", "CEDIT");
        const ts = slackTs(at, 1);
        const editedTs = slackTs(at, 2);
        yield* send(workspace, at, message("CEDIT", ts, "wrong PR"));
        yield* send(workspace, at, {
          type: "message",
          subtype: "message_changed",
          channel: "CEDIT",
          channel_type: "channel",
          ts: editedTs,
          message: {
            ts,
            user: "UAUTHOR",
            text: "nvm, wrong PR",
            edited: { user: "UAUTHOR", ts: editedTs },
          },
          previous_message: { ts, user: "UAUTHOR", text: "wrong PR" },
        });
        expect(
          (yield* eventRows(org)).map((row) =>
            row.logical_id.split(":").slice(1).join(":")
          )
        ).toEqual([`CEDIT:${ts}`, `CEDIT:${ts}:edit:${editedTs}`]);
        expect((yield* deliveryRows(org)).map((row) => row.reason)).toEqual([
          null,
          null,
        ]);
        expect((yield* bodyOf(org, `CEDIT:${ts}`)).text).toBe("wrong PR");
        expect((yield* bodyOf(org, `:edit:${editedTs}`)).text).toBe(
          "nvm, wrong PR"
        );
      })
  );

  test.effect("A metadata-only message_changed appends nothing", () =>
    Effect.gen(function* () {
      const { org, workspace, at } = yield* setup("meta", "CMETA");
      const ts = slackTs(at, 1);
      yield* send(workspace, at, message("CMETA", ts, "hello"));
      const unchanged = {
        type: "message",
        subtype: "message_changed",
        channel: "CMETA",
        channel_type: "channel",
        ts: slackTs(at, 2),
        message: {
          ts,
          user: "UAUTHOR",
          text: "hello",
          edited: { user: "UAUTHOR", ts: slackTs(at, 2) },
        },
        previous_message: { ts, user: "UAUTHOR", text: "hello" },
      };
      const noEditStamp = {
        ...unchanged,
        message: { ts, user: "UAUTHOR", text: "hello unfurled" },
      };
      yield* send(workspace, at, unchanged);
      yield* send(workspace, at, noEditStamp);
      expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
        "slack.message.posted",
      ]);
    })
  );

  test.effect(
    "Rename, archive and unarchive append channel events, and reads show the current name",
    () =>
      Effect.gen(function* () {
        const { org, workspace, at } = yield* setup("channel", "CNAME", {
          name: "old",
        });
        yield* deliver(
          workspace,
          { type: "channel_rename", channel: { id: "CNAME", name: "new" } },
          { nowMillis: at, id: "EvRename" }
        );
        yield* deliver(
          workspace,
          { type: "channel_archive", channel: "CNAME", user: "UADMIN" },
          { nowMillis: at, id: "EvArchive" }
        );
        yield* deliver(
          workspace,
          { type: "channel_unarchive", channel: "CNAME", user: "UADMIN" },
          { nowMillis: at, id: "EvUnarchive" }
        );
        expect((yield* eventRows(org)).map((row) => row.type)).toEqual([
          "slack.channel.renamed",
          "slack.channel.archived",
          "slack.channel.unarchived",
        ]);
        const [channel] = yield* rows<{
          name: string;
          pause_reason: string | null;
          state: string;
        }>(
          sql`select c.name, c.pause_reason, t.state from ledger.slack_channels c join ledger.source_targets t on t.org_id = c.org_id and t.source_id = c.source_id and t.target = c.channel_id where c.org_id = ${org}`
        );
        expect(channel).toEqual({
          name: "new",
          pause_reason: null,
          state: "recording",
        });
      })
  );
});
