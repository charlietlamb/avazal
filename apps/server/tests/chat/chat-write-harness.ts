import { Auth } from "@avazal/auth";
import { ChatAccounts } from "@avazal/chat/repositories/accounts/chat-accounts";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatWorkspace,
  user,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import { id } from "@avazal/fixtures/chat-board-builders";
import type { ImportMode } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/testing/auth-session";
import { eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { makeFetch } from "../../src/app";
import { apiClient } from "../api-client";
import {
  API_ORIGIN,
  signUpWithSession,
  TEST_APP_ID,
  TEST_BOT_USER,
} from "../worker/worker-harness";

export const SLACK = DEFAULT_WORKSPACE;

const NOT_ID = /[^A-Z0-9]/g;

export const linkSlack = (session: Session) =>
  Effect.promise(async () => {
    const started = await session.post("/api/auth/oauth2/link", {
      providerId: "slack",
      callbackURL: "http://localhost:3005/chat",
    });
    const { url }: { readonly url: string } = await started.json();
    const consent = await fetch(url, { redirect: "manual" });
    const callback = new URL(consent.headers.get("location") ?? "");
    await session.get(`${callback.pathname}${callback.search}`);
  });

export const connectSlack = (
  slug: string,
  importMode: ImportMode | null = "all"
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sync = yield* ChatSync;
    const fake = yield* SlackFake;
    const memberId = `U0${slug.toUpperCase().replace(NOT_ID, "")}`;
    const dm = `D0${memberId.slice(2)}`;
    yield* fake.addUser({
      id: memberId,
      name: slug,
      realName: slug,
      email: `${slug}@acme.test`,
    });
    yield* fake.join({ channel: SLACK.general, user: memberId });
    yield* fake.addConversation({
      id: dm,
      kind: "im",
      members: [memberId, SLACK.bob],
    });
    yield* fake.consentAs(memberId);
    const session = yield* signUpWithSession(slug);
    yield* linkSlack(session);
    const [linked] = yield* Effect.promise(() =>
      db
        .select({
          workspaceId: chatWorkspace.id,
          organizationId: chatWorkspace.organizationId,
        })
        .from(chatAccount)
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
        .innerJoin(user, eq(user.id, chatAccount.userId))
        .where(eq(user.email, `${slug}@acme.test`))
    );
    if (linked === undefined) {
      return yield* Effect.dieMessage(`${slug} has no chat workspace`);
    }
    const workspaceId = toWorkspaceId(linked.workspaceId);
    if (importMode !== null) {
      yield* Effect.promise(() =>
        db
          .update(chatWorkspace)
          .set({ importMode })
          .where(eq(chatWorkspace.id, workspaceId))
      );
    }
    yield* sync.handle({ _tag: "ChatWorkspaceSync", workspaceId });
    const conversations = yield* Effect.promise(() =>
      db
        .select({
          id: chatConversation.id,
          externalId: chatConversation.externalId,
        })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
    );
    const ids = new Map(
      conversations.map(
        (row) => [row.externalId, toConversationId(row.id)] as const
      )
    );
    const conversationOf = (externalId: string) => {
      const found = ids.get(externalId);
      if (found === undefined) {
        throw new Error(`no conversation ${externalId}`);
      }
      return found;
    };
    const refresh = (externalId: string) =>
      sync.handle({
        _tag: "ChatReconcile",
        workspaceId,
        conversationId: conversationOf(externalId),
      });
    for (const conversation of conversations) {
      yield* refresh(conversation.externalId);
    }
    return {
      session,
      memberId,
      dm,
      workspaceId,
      organizationId: linked.organizationId,
      conversationOf,
      refresh,
      call: yield* apiClient(session),
    };
  });

export const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const connectWithChannel = (
  slug: string,
  kind: "public_channel" | "private_channel" = "public_channel"
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const channel = `C0${slug.toUpperCase().replace(NOT_ID, "")}`;
    yield* fake.addConversation({
      id: channel,
      kind,
      name: slug,
      members: [`U0${channel.slice(2)}`, SLACK.bob],
    });
    const connected = yield* connectSlack(slug);
    return {
      ...connected,
      channel,
      conversationId: connected.conversationOf(channel),
    };
  });

export const uploadForm = (
  session: Effect.Effect.Success<ReturnType<typeof signUpWithSession>>,
  workspaceId: string,
  form: FormData
) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    return yield* Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}/v1/chat/workspaces/${workspaceId}/files`, {
          method: "POST",
          headers: { cookie: session.jar.header() },
          body: form,
        })
      );
      const text = await response.text();
      return {
        status: response.status,
        body: text === "" ? undefined : JSON.parse(text),
      };
    });
  });

export const postAsOurApp = (channel: string, blocks: readonly unknown[]) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    return yield* fake.post({
      channel,
      user: TEST_BOT_USER,
      text: "Refund request",
      blocks,
      extra: {
        bot_id: "B0FAKEAPP",
        app_id: TEST_APP_ID,
        bot_profile: {
          id: "B0FAKEAPP",
          app_id: TEST_APP_ID,
          name: "Autumn Billing",
          icons: {},
          deleted: false,
        },
      },
    });
  });

export const teammate = (
  slug: string,
  owner: { readonly organizationId: string },
  workspaceId: ChatWorkspaceId,
  memberId: string,
  conversations: readonly string[]
) =>
  Effect.gen(function* () {
    const session = yield* signUpWithSession(slug);
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, `${slug}@acme.test`))
    );
    const userId = row?.id ?? "";
    const auth = yield* Auth;
    yield* Effect.promise(() =>
      auth.api.addMember({
        body: { userId, organizationId: owner.organizationId, role: "member" },
      })
    );
    yield* Effect.promise(() =>
      session.post("/api/auth/organization/set-active", {
        organizationId: owner.organizationId,
      })
    );
    yield* (yield* ChatAccounts).upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId,
      authAccountId: null,
      memberExternalId: id(memberId),
      scope: null,
    });
    const at = new Date(yield* Clock.currentTimeMillis);
    yield* (yield* ChatStore).apply(
      workspaceId,
      conversations.map((conversationId) => ({
        _tag: "MembershipSet" as const,
        conversationId: id(conversationId),
        memberId: id(memberId),
        state: "joined" as const,
        at,
      }))
    );
    return { session, call: yield* apiClient(session) };
  });
