import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import {
  AgentCredentials,
  AgentCredentialsLive,
} from "@avazal/auth/agents/agent-credentials";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMembership,
  chatMessage,
  trigger,
} from "@avazal/db/schema";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  OrganizationId,
  type RunApprovals,
  type Session,
  UserId,
} from "@avazal/schema/principal";
import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { it } from "@avazal/testing/effect-test";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { makeFetch } from "../../src/app";
import {
  ChatSandboxHarness,
  conversationNamed,
  signedInWithBoard,
} from "../chat/chat-read-harness";
import { API_ORIGIN } from "../worker/worker-harness";

const ROOT = ExternalId.make("1700000000.000100");

const seal = (text: string) => new TextEncoder().encode(text);

const post = Effect.map(
  makeFetch,
  (fetch) => (path: string, headers: Record<string, string>, body: unknown) =>
    Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            ...headers,
          },
          body: JSON.stringify(body),
        })
      );
      const text = await response.text();
      return {
        status: response.status,
        body: text === "" ? undefined : JSON.parse(text),
      };
    })
);

const startRun = (
  owner: Session,
  slug: string,
  conversationId: ConversationId,
  approvals: RunApprovals
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* RunStore;
    const triggerId = TriggerId.make(`trg_${slug}`);
    yield* Effect.promise(() =>
      db.insert(trigger).values({
        id: triggerId,
        organizationId: owner.organizationId,
        ownerUserId: owner.userId,
        scope: "personal",
        name: seal("Checkout bugs"),
        when: seal("[]"),
        prompt: seal("Find the cause."),
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    );
    const run = {
      id: AgentRunId.make(`arun_${slug}`),
      organizationId: owner.organizationId,
      requesterUserId: owner.userId,
      connectionId: null,
      access: "key",
      harness: "claude",
      title: "Checkout fails",
      target: null,
      state: "working",
      externalId: null,
      externalUrl: null,
      source: {
        _tag: "ChatThread" as const,
        conversationId,
        threadRootId: ROOT,
        label: "#design",
      },
      bound: false,
      cursor: null,
    };
    yield* store.createWithin(
      run,
      { cause: "message", limit: 5, since: new Date(0), triggerId },
      approvals
    );
    return run.id;
  });

const runKey = (owner: Session, runId: AgentRunId) =>
  Effect.gen(function* () {
    const membership = yield* Membership;
    const credentials = yield* AgentCredentials;
    const member = yield* membership
      .lookup(
        UserId.make(owner.userId),
        OrganizationId.make(owner.organizationId)
      )
      .pipe(Effect.flatten, Effect.orDie);
    const created = yield* credentials.create(
      member,
      { name: "Run key", scopes: [...AGENT_SCOPES] },
      { runId }
    );
    return created.secret;
  }).pipe(Effect.provide(Layer.merge(MembershipLive, AgentCredentialsLive)));

const runAs = (
  board: { readonly owner: Session; readonly design: ConversationId },
  slug: string,
  approvals: RunApprovals
) =>
  Effect.gen(function* () {
    const runId = yield* startRun(board.owner, slug, board.design, approvals);
    const secret = yield* runKey(board.owner, runId);
    const rpc = yield* post;
    return (tool: string, body: unknown) =>
      rpc(
        `/workspace/v1/${tool.replace("_", ".")}`,
        { "x-api-key": secret, [RUN_HEADER]: runId },
        body
      );
  });

const openBoard = (slug: string) =>
  Effect.gen(function* () {
    const board = yield* signedInWithBoard(slug);
    const design = (yield* conversationNamed(
      board.call,
      board.workspaceId,
      "design"
    )) as ConversationId;
    return { ...board, design };
  });

const leave = (owner: Session, conversationId: ConversationId) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [account] = yield* Effect.promise(() =>
      db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .where(eq(chatAccount.userId, owner.userId))
    );
    yield* Effect.promise(() =>
      db
        .update(chatMembership)
        .set({ leftAt: new Date() })
        .where(
          and(
            eq(chatMembership.conversationId, conversationId),
            eq(chatMembership.accountId, account?.id ?? "")
          )
        )
    );
  });

const privateRoomWithoutOwner = (
  owner: Session,
  workspaceId: ChatWorkspaceId
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const id = `chcv_${owner.organizationId}_triage` as ConversationId;
    yield* Effect.promise(() =>
      db.insert(chatConversation).values({
        id,
        organizationId: owner.organizationId,
        workspaceId,
        externalId: "C0TRIAGE",
        kind: "private",
        shared: "none",
        properties: Buffer.from("{}"),
        syncedAt: new Date(),
      })
    );
    return id;
  });

const messagesIn = (conversationId: ConversationId) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ id: chatMessage.externalId })
        .from(chatMessage)
        .where(eq(chatMessage.conversationId, conversationId))
    );
    return rows.length;
  });

it.live(ChatSandboxHarness, 120_000)(
  "a run outlives its owner's access",
  (it) => {
    it.effect(
      "PD-01 the owner removed from the destination mid-run: messages_create is refused, posts nothing, and the run still reports",
      () =>
        Effect.gen(function* () {
          const board = yield* openBoard("pd01-removed");
          const as = yield* runAs(board, "pd01", {
            preapproved: ["messages_create"],
            places: [{ conversationId: board.design }],
            reads: [board.design],
          });
          const reply = { conversation: board.design, text: "Fixed" };

          const before = yield* as("messages_create", reply);
          expect(before.status).toBe(200);

          const posted = yield* messagesIn(board.design);
          yield* leave(board.owner, board.design);
          const after = yield* as("messages_create", {
            ...reply,
            text: "Fixed again",
          });
          const report = yield* as("runs_update", {
            summary: "Could not post the reply",
            status: "done",
            outcomes: [],
          });

          expect(after.status).toBe(404);
          expect(yield* messagesIn(board.design)).toBe(posted);
          expect(report.status).toBe(200);
        }).pipe(Effect.scoped)
    );

    it.effect(
      "RD-10 a run granted a private channel its owner isn't in reads nothing from it, while a channel the owner is in still reads",
      () =>
        Effect.gen(function* () {
          const board = yield* openBoard("rd10-hidden");
          const triage = yield* privateRoomWithoutOwner(
            board.owner,
            board.workspaceId
          );
          const as = yield* runAs(board, "rd10", {
            preapproved: [],
            places: [],
            reads: [board.design, triage],
          });

          const visible = yield* as("messages_list", {
            conversation: board.design,
          });
          const hidden = yield* as("messages_list", { conversation: triage });

          expect(visible.status).toBe(200);
          expect(hidden.status).toBe(404);
        }).pipe(Effect.scoped)
    );
  }
);
