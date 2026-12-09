import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { workItemAgentClaim } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { AGENT_CHOICES_PATH } from "@avazal/schema/agents/connections/connections-api";
import { IDENTITIES_PATH } from "@avazal/schema/agents/identity-api";
import { CLIENT_HEADER } from "@avazal/schema/public/agent-authentication";
import { operationPath } from "@avazal/schema/public/endpoints";
import { itemId } from "@avazal/schema/public/ids";
import { it } from "@avazal/testing/effect-test";
import { isNull } from "drizzle-orm";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { API_ORIGIN } from "../worker/worker-harness";
import { ChatApiHarness } from "./chat-read-harness";
import { connectWithChannel, json, SLACK } from "./chat-write-harness";

const SCOPES = ["tasks:read", "tasks:write"];

type Call = Effect.Effect.Success<
  ReturnType<typeof connectWithChannel>
>["call"];

const identityKey = (call: Call, name: string) =>
  Effect.gen(function* () {
    const identity = yield* call(
      IDENTITIES_PATH,
      json("POST", {
        name,
        handle: name.toLowerCase(),
        instructions: "",
        permissions: SCOPES,
        reach: { _tag: "Owner" },
        audience: "owner",
        posting: { _tag: "AsOwner" },
      })
    );
    expect(identity.status).toBe(201);
    const key = yield* call(
      `${IDENTITIES_PATH}/${identity.body.id}/keys`,
      json("POST", { name, scopes: SCOPES })
    );
    expect(key.status).toBe(201);
    return {
      id: identity.body.id as string,
      secret: key.body.secret as string,
    };
  });

const tasksUpdate = Effect.map(
  makeFetch,
  (fetch) =>
    (secret: string, body: unknown, headers: Record<string, string> = {}) =>
      Effect.promise(async () => {
        const response = await fetch(
          new Request(`${API_ORIGIN}${operationPath("tasks.update")}`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-api-key": secret,
              ...headers,
            },
            body: JSON.stringify(body),
          })
        );
        return { status: response.status, body: await response.json() };
      })
);

it.live(ChatApiHarness, 180_000)("agent claims", (it) => {
  it.effect(
    "agents claim, renew and end their own claim; a manual pick and a live claim hold; a stale one is replaced",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const db = yield* Database;
        const { call, conversationId } = yield* connectWithChannel("claims");
        const list = yield* fake.surfaces.addList({
          title: "Launch",
          user: SLACK.bob,
          schema: [
            { id: "Col0", name: "Item", type: "text", is_primary_column: true },
          ],
          items: [{ fields: { Col0: { text: "Rate card" } } }],
        });
        const [item] = list.itemIds;
        const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
        const agentRoute = `${path}/items/${item}/agent`;
        const created = yield* call(
          `${path}/fields`,
          json("POST", { name: "Agent", kind: "agent" })
        );
        const fieldId: string = created.body.id;
        const scout = yield* identityKey(call, "Scout");
        const ranger = yield* identityKey(call, "Ranger");
        const update = yield* tasksUpdate;
        const task = itemId(conversationId, list.id, item ?? "");
        const claimWith = (value: "me" | null) => ({
          id: task,
          fields: { [fieldId]: value },
        });
        const claimIn = Effect.map(
          call(path, json("GET")),
          (read) => read.body.tasks[0].values[fieldId]?.claim
        );

        const claimed = yield* update(scout.secret, claimWith("me"), {
          [CLIENT_HEADER]: "mcp",
        });
        expect(claimed.body.fields?.[fieldId]?.claim).toMatchObject({
          agent: { _tag: "Identity", identityId: scout.id },
          profile: { name: "Scout" },
          state: "working",
          linkedFrom: "mcp",
        });

        expect(yield* update(ranger.secret, claimWith("me"))).toEqual({
          status: 409,
          body: { _tag: "ClaimHeld", holder: "Scout" },
        });
        expect(yield* update(ranger.secret, claimWith(null))).toEqual({
          status: 409,
          body: { _tag: "ClaimHeld", holder: "Scout" },
        });

        const lapsed = new Date(Date.now() - 31 * 60_000);
        yield* Effect.promise(() =>
          db
            .update(workItemAgentClaim)
            .set({ createdAt: lapsed, heartbeatAt: lapsed })
            .where(isNull(workItemAgentClaim.endedAt))
        );
        expect((yield* claimIn).state).toBe("stale");
        const renewed = yield* update(scout.secret, claimWith("me"));
        expect(renewed.body.fields[fieldId].claim.state).toBe("working");

        yield* Effect.promise(() =>
          db
            .update(workItemAgentClaim)
            .set({ createdAt: lapsed, heartbeatAt: lapsed })
            .where(isNull(workItemAgentClaim.endedAt))
        );
        const replaced = yield* update(ranger.secret, claimWith("me"));
        expect(replaced.status).toBe(200);
        expect(replaced.body.fields[fieldId].claim).toMatchObject({
          agent: { _tag: "Identity", identityId: ranger.id },
          linkedFrom: "api",
          history: [{ agent: { _tag: "Identity", identityId: scout.id } }],
        });

        const ended = yield* update(ranger.secret, claimWith(null));
        expect(ended.status).toBe(200);
        expect(ended.body.fields[fieldId]).toBeUndefined();

        const choices = yield* call(AGENT_CHOICES_PATH, json("GET"));
        const pick = choices.body.find(
          (choice: { profile: { name: string } }) =>
            choice.profile.name === "Ranger"
        );
        const picked = yield* call(
          agentRoute,
          json("PUT", { agent: pick.agent, target: null })
        );
        expect(picked.body.values[fieldId].claim).toMatchObject({
          agent: { _tag: "Identity", identityId: ranger.id },
          linkedFrom: "manual",
          state: "pending",
          runId: null,
        });
        yield* Effect.promise(() =>
          db
            .update(workItemAgentClaim)
            .set({ createdAt: lapsed })
            .where(isNull(workItemAgentClaim.endedAt))
        );
        expect(yield* update(scout.secret, claimWith("me"))).toEqual({
          status: 409,
          body: { _tag: "ClaimHeld", holder: "Ranger" },
        });
        const cleared = yield* call(agentRoute, json("PUT", { agent: null }));
        expect(cleared.body.values[fieldId]).toBeUndefined();
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a person and a key without an identity can't claim as an agent",
    () =>
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const { call, conversationId } =
          yield* connectWithChannel("claim-rules");
        const list = yield* fake.surfaces.addList({
          title: "Rules",
          user: SLACK.bob,
          schema: [
            { id: "Col0", name: "Item", type: "text", is_primary_column: true },
          ],
          items: [{ fields: { Col0: { text: "Brief" } } }],
        });
        const [item] = list.itemIds;
        const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
        const created = yield* call(
          `${path}/fields`,
          json("POST", { name: "Agent", kind: "agent" })
        );
        const fieldId: string = created.body.id;
        const personal = yield* call(
          "/v1/agents/keys",
          json("POST", { name: "Personal", scopes: SCOPES })
        );
        const update = yield* tasksUpdate;
        const task = itemId(conversationId, list.id, item ?? "");

        expect(
          yield* call(
            `${path}/items/${item}/agent`,
            json("PUT", { agent: "me" })
          )
        ).toMatchObject({ status: 403, body: { _tag: "IdentityRequired" } });
        expect(
          yield* update(personal.body.secret, {
            id: task,
            fields: { [fieldId]: "me" },
          })
        ).toMatchObject({ status: 403, body: { _tag: "IdentityRequired" } });
        expect(
          yield* call(
            `${path}/items/${item}`,
            json("PATCH", { fieldId, value: { _tag: "Empty" } })
          )
        ).toEqual({ status: 400, body: { _tag: "FieldReadOnly" } });
      }).pipe(Effect.scoped)
  );
});
