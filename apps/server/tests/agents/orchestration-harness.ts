import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import type { IdentityDraft } from "@avazal/schema/agents/identity";
import { ConfigProvider, Effect, Layer } from "effect";
import type { ApiCall } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectSlack, SLACK, teammate } from "../chat/chat-write-harness";
import { mcpClient, rpcClient } from "./orchestration-clients";

const config = ConfigProvider.fromMap(
  new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
).pipe(ConfigProvider.orElse(() => ConfigProvider.fromEnv()));

export const OrchestrationHarness = ChatApiHarness.pipe(
  Layer.provide(Layer.setConfigProvider(config))
);
export const ORCHESTRATION_SCOPES: readonly AgentScope[] = [
  "runs:read",
  "runs:write",
  "chat:read",
  "chat:write",
];

export const createKey = (
  call: ApiCall,
  scopes: readonly AgentScope[] = ORCHESTRATION_SCOPES,
  identityId?: string
) =>
  Effect.gen(function* () {
    const result = yield* call(
      identityId === undefined
        ? "/v1/agents/keys"
        : `/v1/agents/identities/${identityId}/keys`,
      {
        method: "POST",
        body: JSON.stringify({ name: "Orchestrator", scopes }),
      }
    );
    expect(result.status).toBe(201);
    return result.body.secret as string;
  });

export const createIdentity = (
  call: ApiCall,
  draft: Partial<IdentityDraft> & Pick<IdentityDraft, "name" | "handle">
) =>
  Effect.gen(function* () {
    const result = yield* call("/v1/agents/identities", {
      method: "POST",
      body: JSON.stringify({
        instructions: "private identity instructions",
        permissions: ORCHESTRATION_SCOPES,
        reach: { _tag: "Owner" },
        audience: "org",
        ...draft,
      }),
    });
    expect(result.status).toBe(201);
    return result.body;
  });

export const orchestration = (slug: string) =>
  Effect.gen(function* () {
    const alice = yield* connectSlack(`${slug}-alice`);
    const fake = yield* SlackFake;
    yield* fake.addUser({
      id: alice.memberId,
      name: `${slug}-alice`,
      realName: `${slug} Alice`,
      email: `${slug}-alice@acme.test`,
      isAdmin: true,
    });
    yield* Effect.promise(async () => {
      const started = await alice.session.post("/api/auth/oauth2/link", {
        providerId: "slack-connect",
        callbackURL: "http://localhost:3005/chat",
      });
      const { url } = await started.json();
      const consent = await fetch(url, { redirect: "manual" });
      const callback = new URL(consent.headers.get("location") ?? "");
      await alice.session.get(`${callback.pathname}${callback.search}`);
    });
    const bob = yield* teammate(
      `${slug}-bob`,
      alice,
      alice.workspaceId,
      SLACK.bob,
      [SLACK.general]
    );
    const conversationId = alice.conversationOf(SLACK.general);
    const outsideId = alice.conversationOf(alice.dm);
    const ownerKey = yield* createKey(alice.call);
    const ownerRpc = yield* rpcClient(ownerKey);
    const root = yield* ownerRpc("/v1/messages.send", {
      conversationId,
      text: "Please coordinate here",
    });
    expect(root.status).toBe(201);
    const source = {
      _tag: "ChatThread" as const,
      conversationId,
      threadRootId: root.body.id,
      label: "general",
    };
    const identity = yield* createIdentity(alice.call, {
      name: `${slug} Alice`,
      handle: `${slug}-alice`,
      reach: { _tag: "Channels", conversationIds: [conversationId] },
    });
    const secret = yield* createKey(
      alice.call,
      ORCHESTRATION_SCOPES,
      identity.id
    );
    const rpc = yield* rpcClient(secret);
    const target = yield* createIdentity(bob.call, {
      name: `${slug} Bob`,
      handle: `${slug}-bob`,
    });
    const credentials = yield* alice.call("/v1/agents/credentials", {
      method: "POST",
      body: JSON.stringify({ key: "fake_secret_value_123", shared: false }),
    });
    expect(credentials.status).toBe(201);
    const draft = {
      credentialId: credentials.body.id,
      targetId: "demo",
      prompt: "Coordinate the work",
      source,
      bound: true,
    };
    return {
      alice,
      bob,
      conversationId,
      outsideId,
      ownerRpc,
      ownerKey,
      identity,
      secret,
      rpc,
      target,
      draft,
      mcp: mcpClient(rpc),
    };
  });
