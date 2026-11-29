import { describe, expect, test } from "bun:test";
import { OutcomeUnknown, Rejected } from "@avazal/chat/domain/errors";
import type { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { SlackTriggerId, ViewId } from "@avazal/schema/slack/ids";
import type { BotMessage } from "@avazal/schema/slack/messages";
import { Effect, Layer, Redacted, Schema } from "effect";
import { makeSlackSurfaces } from "../src/provider/writes/slack-surfaces";
import type { SlackMethod } from "../src/transport/tiers";
import {
  type Caller,
  type Params,
  SlackApiError,
  SlackWire,
  type WireError,
} from "../src/transport/wire";

const workspaceId = ChatWorkspaceId.make("chws_1");
const user = ExternalId.make("U1");
const token = Redacted.make("xoxb-1");
const caller: Caller = { token, teamId: "T1" };

const RESPONSES: Partial<Record<SlackMethod, unknown>> = {
  "views.publish": {},
  "views.open": { view: { id: "V1" } },
  "views.update": { view: { id: "V1" } },
  "conversations.open": { channel: { id: "D1" } },
  "chat.postMessage": { channel: "D1", ts: "1.2" },
  "chat.update": { channel: "D1", ts: "1.2" },
  "chat.unfurl": {},
};

interface Call {
  readonly caller: Caller;
  readonly method: SlackMethod;
  readonly params: Params;
}

const harness = (failure?: WireError) => {
  const calls: Call[] = [];
  const wire = Layer.succeed(
    SlackWire,
    SlackWire.of({
      call: (method, params, schema, who) =>
        Effect.suspend(() => {
          calls.push({ caller: who, method, params });
          return failure === undefined
            ? Schema.decodeUnknown(schema)(RESPONSES[method]).pipe(Effect.orDie)
            : Effect.fail(failure);
        }),
    })
  );
  const surfaces = makeSlackSurfaces((id) =>
    id === workspaceId
      ? Effect.succeed({ grant: { providerAccountId: "T1:B1" }, token })
      : Effect.fail(
          new Rejected({
            reason: "Install Slack Connect for this workspace to continue",
            recovery: "installSlackConnect",
          })
        )
  ).pipe(Effect.provide(wire));
  const run = <A, E>(
    use: (surfaces: SlackSurfaces["Type"]) => Effect.Effect<A, E>
  ) => Effect.runPromise(Effect.flatMap(surfaces, use));
  return { calls, run };
};

const message: BotMessage = {
  text: "Ready for review",
  blocks: [{ type: "section", text: { type: "mrkdwn", text: "Ready" } }],
};

describe("SlackSurfaces", () => {
  test("publishes Home as the bot for the member", async () => {
    const { calls, run } = harness();
    await run((surfaces) =>
      surfaces.publishHome(
        { workspaceId, userExternalId: user },
        { type: "home", blocks: [{ type: "divider" }] }
      )
    );
    expect(calls).toEqual([
      {
        caller,
        method: "views.publish",
        params: {
          user_id: "U1",
          view: JSON.stringify({ type: "home", blocks: [{ type: "divider" }] }),
        },
      },
    ]);
  });

  test("opens a modal and returns its view id", async () => {
    const { calls, run } = harness();
    const viewId = await run((surfaces) =>
      surfaces.openModal(workspaceId, SlackTriggerId.make("trig-1"), {
        type: "modal",
        title: { type: "plain_text", text: "Claim" },
        blocks: [],
      })
    );
    expect(viewId).toBe(ViewId.make("V1"));
    expect(
      calls.map(({ method, params }) => [method, params.trigger_id])
    ).toEqual([["views.open", "trig-1"]]);
  });

  test("posts blocks into the member's DM and returns the ref", async () => {
    const { calls, run } = harness();
    const ref = await run((surfaces) =>
      surfaces.postBlocks({ workspaceId, userExternalId: user }, message)
    );
    expect(ref).toEqual({
      workspaceId,
      channel: ExternalId.make("D1"),
      ts: ExternalId.make("1.2"),
    });
    expect(calls.map(({ method, params }) => ({ method, params }))).toEqual([
      {
        method: "conversations.open",
        params: { users: "U1", return_im: true },
      },
      {
        method: "chat.postMessage",
        params: {
          channel: "D1",
          text: "Ready for review",
          blocks: JSON.stringify(message.blocks),
        },
      },
    ]);
  });

  test("updates a DM in place", async () => {
    const { calls, run } = harness();
    await run((surfaces) =>
      surfaces.updateBlocks(
        {
          workspaceId,
          channel: ExternalId.make("D1"),
          ts: ExternalId.make("1.2"),
        },
        message
      )
    );
    expect(calls[0]?.method).toBe("chat.update");
    expect(calls[0]?.params).toMatchObject({ channel: "D1", ts: "1.2" });
  });

  test("unfurls by unfurl id from the composer and by message otherwise", async () => {
    const { calls, run } = harness();
    const unfurls = { "https://avazal.com/o/x": { blocks: [] } };
    await run((surfaces) =>
      Effect.zipRight(
        surfaces.unfurl(
          workspaceId,
          {
            channel: ExternalId.make("C1"),
            messageTs: ExternalId.make("2.3"),
            unfurlId: "U-1",
            source: "composer",
            links: [],
          },
          unfurls
        ),
        surfaces.unfurl(
          workspaceId,
          {
            channel: ExternalId.make("C1"),
            messageTs: ExternalId.make("2.3"),
            links: [],
          },
          unfurls
        )
      )
    );
    expect(calls.map(({ params }) => params)).toEqual([
      {
        unfurl_id: "U-1",
        source: "composer",
        unfurls: JSON.stringify(unfurls),
      },
      { channel: "C1", ts: "2.3", unfurls: JSON.stringify(unfurls) },
    ]);
  });

  test("a workspace without the bot fails with installSlackConnect and calls nothing", async () => {
    const { calls, run } = harness();
    const error = await run((surfaces) =>
      surfaces
        .publishHome(
          { workspaceId: ChatWorkspaceId.make("chws_2"), userExternalId: user },
          { type: "home", blocks: [] }
        )
        .pipe(Effect.flip)
    );
    expect(error).toMatchObject({
      _tag: "Rejected",
      recovery: "installSlackConnect",
    });
    expect(calls).toEqual([]);
  });

  test("Slack errors map to chat write errors", async () => {
    const expired = harness(
      new SlackApiError({ method: "views.open", error: "expired_trigger_id" })
    );
    const error = await expired.run((surfaces) =>
      surfaces
        .openModal(workspaceId, SlackTriggerId.make("old"), {
          type: "modal",
          title: { type: "plain_text", text: "Claim" },
          blocks: [],
        })
        .pipe(Effect.flip)
    );
    expect(error).toMatchObject({
      _tag: "Rejected",
      reason: "That took too long in Slack. Try again",
    });
    const lost = harness(new OutcomeUnknown({ reason: "response lost" }));
    const unknown = await lost.run((surfaces) =>
      surfaces
        .postBlocks({ workspaceId, userExternalId: user }, message)
        .pipe(Effect.flip)
    );
    expect(unknown._tag).toBe("OutcomeUnknown");
    expect(lost.calls).toHaveLength(1);
  });
});
