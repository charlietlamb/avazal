import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { replaceTaskRows } from "@avazal/chat/repositories/tasks/task-rows";
import { ingestPayloads } from "@avazal/chat-sync/repositories/ingest-payload";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatWorkspace,
} from "@avazal/db/schema";
import { type Envelope, SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  type ChatWorkspaceId,
  ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { ApiCall } from "../api-client";
import { connectSlack, linkSlack, SLACK } from "../chat/chat-write-harness";
import { openWorkspace } from "../worker/worker-harness";
import { signedInWithSlack } from "./slack-signin-harness";

export const row = (itemId: string, title: string): TaskRow => ({
  itemId,
  title,
  assigneeIds: [SLACK.bob],
  creatorId: null,
  status: null,
  done: false,
  commentCount: 0,
  updatedAt: new Date(0),
});

export const sharedWorkspace = (slug: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const upper = slug.toUpperCase();
    const owner = `U0${upper}OWNER`;
    const teammate = `U0${upper}MATE`;
    const team = `C0${upper}TEAM`;
    const launch = `C0${upper}PRIV`;
    const partner = `U0${upper}PARTNER`;
    const partnerTeam = `T0${upper}PARTNER`;
    const slackGuest = `U0${upper}GUEST`;
    yield* fake.addUser({
      id: teammate,
      name: `${slug}mate`,
      realName: `${slug} mate`,
      email: `${slug}mate@acme.test`,
    });
    yield* fake.addUser({
      id: partner,
      team: partnerTeam,
      name: `${slug}partner`,
      realName: `${slug} partner`,
      email: `${slug}partner@partner.test`,
    });
    yield* fake.addUser({
      id: slackGuest,
      isGuest: true,
      name: `${slug}guest`,
      realName: `${slug} guest`,
      email: `${slug}guest@contractor.test`,
    });
    const list = yield* fake.surfaces.addList({
      title: "Launch todo",
      user: SLACK.bob,
      schema: [
        { id: "Col0", name: "Item", type: "text", is_primary_column: true },
        { id: "Col1", name: "Done", type: "todo_completed" },
        { id: "Col2", name: "Assignee", type: "todo_assignee" },
      ],
      items: [
        {
          fields: {
            Col0: { text: "Fix sync retry" },
            Col1: { checkbox: false },
            Col2: { user: [SLACK.bob] },
          },
        },
      ],
    });
    const [item = ""] = list.itemIds;
    const secret = yield* fake.surfaces.addList({
      title: "Layoff plan",
      user: SLACK.bob,
      schema: [],
      items: [],
    });
    yield* fake.addConversation({
      id: team,
      kind: "public_channel",
      name: `${slug}-team`,
      members: [owner, SLACK.bob],
      tabs: [{ type: "list", fileId: list.id, label: "Todo" }],
    });
    yield* fake.addConversation({
      id: launch,
      kind: "private_channel",
      name: `${slug}-launch`,
      members: [owner, SLACK.bob],
      tabs: [{ type: "list", fileId: secret.id, label: "Plan" }],
    });
    yield* fake.shareFile(fake.baseUrl, {
      channel: team,
      fileId: list.id,
      user: SLACK.bob,
    });
    yield* fake.shareFile(fake.baseUrl, {
      channel: launch,
      fileId: secret.id,
      user: SLACK.bob,
    });
    const connected = yield* connectSlack(`${slug}owner`);
    yield* replaceTaskRows(
      db,
      sealed,
      {
        organizationId: connected.organizationId,
        workspaceId: connected.workspaceId,
      },
      list.id,
      () =>
        Option.some({
          change: { before: [], after: [row(item, "Fix sync retry")] },
          events: [],
        }),
      new Date()
    );
    const mate = yield* signedInWithSlack(
      `${slug}mate`,
      teammate,
      DEFAULT_WORKSPACE.team
    );
    return {
      ...connected,
      fake,
      db,
      list: list.id,
      item,
      secret: secret.id,
      team,
      launch,
      teammate,
      partner,
      partnerTeam,
      slackGuest,
      mate: mate.call,
      mateId: mate.id,
    };
  });

export type Setup = Effect.Effect.Success<ReturnType<typeof sharedWorkspace>>;

export const resolve = (call: ApiCall, id: string) =>
  call(`/v1/shared/objects/${id}`);

export const ingested = (
  workspaceId: ChatWorkspaceId,
  deliveryId: string,
  envelope: Envelope
) =>
  Effect.gen(function* () {
    const sealedPayload = yield* (yield* ingestPayloads).seal(
      { workspaceId, deliveryId },
      JSON.stringify(envelope)
    );
    yield* (yield* ChatSync).handle({
      _tag: "ChatIngest",
      workspaceId,
      provider: "slack",
      deliveryId,
      sealedPayload,
    });
  });

export const joinedChannel = (
  setup: Setup,
  channel: string,
  ...users: readonly string[]
) =>
  Effect.gen(function* () {
    yield* Effect.forEach(users, (user) =>
      Effect.flatMap(setup.fake.join({ channel, user }), (envelope) =>
        ingested(setup.workspaceId, `Ev0JOIN${channel}${user}`, envelope)
      )
    );
    yield* (yield* ChatSync).handle({
      _tag: "ChatResolveMembers",
      workspaceId: setup.workspaceId,
      memberIds: users.map((user) => ExternalId.make(user)),
    });
  });

export const joinedLaunch = (setup: Setup, ...users: readonly string[]) =>
  joinedChannel(setup, setup.launch, ...users);

export const leaks = (body: unknown, ...titles: readonly string[]) =>
  titles.filter((title) => JSON.stringify(body ?? null).includes(title));

export const snapshotRows = (
  setup: Setup,
  fileId: string,
  rows: readonly TaskRow[]
) =>
  Effect.gen(function* () {
    const sealed = yield* SealedTables;
    const scope = {
      organizationId: setup.organizationId,
      workspaceId: setup.workspaceId,
    };
    yield* replaceTaskRows(
      setup.db,
      sealed,
      scope,
      fileId,
      (before) => Option.some({ change: { before, after: rows }, events: [] }),
      new Date()
    );
  });

export const partnerOf = (setup: Setup, slug: string) =>
  Effect.gen(function* () {
    yield* (yield* ChatStore).apply(setup.workspaceId, [
      {
        _tag: "OrgUpserted",
        org: {
          externalId: ExternalId.make(setup.partnerTeam),
          name: "Mintlify",
          domain: null,
          iconUrl: null,
          isHome: false,
        },
      },
    ]);
    yield* joinedLaunch(setup, setup.partner);
    return yield* signedInWithSlack(slug, setup.partner, setup.partnerTeam);
  });

export const partnerInstall = (
  setup: Setup,
  slug: string,
  team: string = setup.partnerTeam
) =>
  Effect.gen(function* () {
    const partner = yield* partnerOf(setup, slug);
    yield* openWorkspace(`${slug}@personal-mail.test`);
    yield* setup.fake.consentAs(setup.partner);
    yield* linkSlack(partner.browser);
    const [installed] = yield* Effect.promise(() =>
      setup.db
        .select({
          workspaceId: chatAccount.workspaceId,
          accountId: chatAccount.id,
        })
        .from(chatAccount)
        .where(eq(chatAccount.userId, partner.id))
    );
    if (installed === undefined) {
      return yield* Effect.dieMessage(`${slug} has no partner install`);
    }
    const workspaceId = toWorkspaceId(installed.workspaceId);
    const sync = yield* ChatSync;
    yield* Effect.promise(() =>
      setup.db
        .update(chatWorkspace)
        .set({ importMode: "all" })
        .where(eq(chatWorkspace.id, workspaceId))
    );
    yield* sync.handle({ _tag: "ChatWorkspaceSync", workspaceId });
    const conversations = yield* Effect.promise(() =>
      setup.db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
    );
    yield* Effect.forEach(conversations, (conversation) =>
      sync.handle({
        _tag: "ChatReconcile",
        workspaceId,
        conversationId: toConversationId(conversation.id),
      })
    );
    yield* Effect.promise(() =>
      setup.db
        .update(chatWorkspace)
        .set({ externalId: team })
        .where(eq(chatWorkspace.id, workspaceId))
    );
    return { ...partner, workspaceId, accountId: installed.accountId };
  });
