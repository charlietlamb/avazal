import { expect } from "bun:test";
import { createHmac, randomUUID } from "node:crypto";
import { Database } from "@avazal/db/client";
import { linearDelivery } from "@avazal/db/schema";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import { LinearConnections } from "@avazal/linear/repositories/linear-connections";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { linearIssueUrl } from "@avazal/schema/refs/parsers/linear";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { linearCompletion } from "../src/routes/webhooks/linear-completion";
import { ApiHarness, apiClient } from "./api-client";
import { recordingShipments } from "./recording-shipments";
import {
  signUpAsOwner,
  TEST_LINEAR_WEBHOOK_SECRET,
} from "./worker/worker-harness";

const SLUG = "linear-owner";

const priorityOf = (id: string) => ({ _tag: "Choices", ids: [id] });

const webhookBody = (payload: Record<string, unknown>) =>
  JSON.stringify({ webhookTimestamp: Date.now(), ...payload });

const signed = (body: string, secret = TEST_LINEAR_WEBHOOK_SECRET) => ({
  "linear-delivery": randomUUID(),
  "linear-signature": createHmac("sha256", secret).update(body).digest("hex"),
});

it.live(ApiHarness, 90_000)("linear api", (it) => {
  it.effect(
    "connects a workspace, reads issues and refs, and drops it on revoke",
    () =>
      Effect.gen(function* () {
        const fake = yield* LinearFake;
        const { session, owner } = yield* signUpAsOwner(SLUG);
        const db = yield* Database;
        const connections = yield* LinearConnections;
        const call = yield* apiClient(session);

        expect((yield* call("/v1/linear/connection")).body).toEqual({
          configured: true,
          workspace: null,
        });
        expect((yield* call("/v1/linear/issues")).status).toBe(404);

        const { body } = yield* call("/v1/linear/connection", {
          method: "POST",
        });
        const authorized = yield* Effect.promise(() =>
          fetch((body as { next: string }).next, { redirect: "manual" })
        );
        const callback = new URL(authorized.headers.get("location") ?? "");
        const forged = new URL(callback);
        forged.searchParams.set("state", randomUUID());
        expect((yield* call(`${forged.pathname}${forged.search}`)).status).toBe(
          403
        );
        expect(
          (yield* call(`${callback.pathname}${callback.search}`)).status
        ).toBe(302);
        expect(
          (yield* call(`${callback.pathname}${callback.search}`)).status
        ).toBe(403);
        expect((yield* call("/v1/linear/connection")).body).toEqual({
          configured: true,
          workspace: {
            name: fake.workspace.name,
            urlKey: fake.workspace.urlKey,
          },
        });

        const { identifier } = fake.addIssue({
          title: "Ship the Linear foundation",
          assignee: {
            id: "fake-owner",
            name: "Owner",
            email: `${SLUG}@acme.test`,
            avatarUrl: null,
          },
        });
        const mine = yield* call("/v1/linear/issues");
        expect(
          (mine.body as { issues: { identifier: string }[] }).issues.map(
            (issue) => issue.identifier
          )
        ).toEqual([identifier]);
        const [team] = (yield* call("/v1/linear/teams")).body as {
          id: string;
          key: string;
        }[];
        expect(team?.key).toBe("ENG");
        const teamIssues = yield* call(`/v1/linear/issues?team=${team?.id}`);
        expect(
          (teamIssues.body as { issues: unknown[] }).issues.length
        ).toBeGreaterThan(1);
        const issue = yield* call(`/v1/linear/issues/${identifier}`);
        expect(issue.body).toMatchObject({
          identifier,
          title: "Ship the Linear foundation",
          assignee: { email: `${SLUG}@acme.test` },
        });
        expect((yield* call("/v1/linear/issues/ENG-999")).status).toBe(404);

        const edit = (body: unknown, key: string = identifier) =>
          call(`/v1/linear/issues/${key}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          });
        const edited = yield* edit({ title: "Ship writes", priority: 2 });
        expect(edited.body).toMatchObject({
          title: "Ship writes",
          priority: 2,
        });
        expect((yield* edit({})).status).toBe(400);
        expect((yield* edit({ stateId: "elsewhere" })).status).toBe(400);
        expect((yield* edit({ priority: 1 }, "ENG-999")).status).toBe(404);

        const comments = `/v1/linear/issues/${identifier}/comments`;
        const posted = yield* call(comments, {
          method: "POST",
          body: JSON.stringify({ body: "Picking this up" }),
        });
        expect(posted.body).toMatchObject({
          body: "Picking this up",
          author: { name: expect.any(String), via: "Avazal" },
        });
        expect((yield* call(comments)).body).toMatchObject({
          comments: [{ body: "Picking this up" }],
          nextCursor: null,
        });

        const refs = yield* call("/v1/refs/resolve", {
          method: "POST",
          body: JSON.stringify({
            urls: [linearIssueUrl(fake.workspace.urlKey, identifier)],
          }),
        });
        expect(Object.values(refs.body as object)).toMatchObject([
          {
            _tag: "LinearIssue",
            identifier,
            title: "Ship writes",
          },
        ]);

        const sources = (yield* call("/v1/linear/sources")).body as {
          title: string;
        }[];
        expect(sources.map(({ title }) => title)).toEqual([
          "My issues",
          "Engineering",
          "Bugs",
        ]);
        const source = (yield* call(`/v1/linear/tasks?team=${team?.id}`))
          .body as {
          ref: unknown;
          tasks: { id: string }[];
          truncated: boolean;
        };
        expect(source).toMatchObject({
          ref: { _tag: "LinearTeam", teamId: team?.id },
          truncated: false,
        });
        expect(source.tasks.length).toBeGreaterThan(1);
        expect((yield* call("/v1/linear/tasks?team=nope")).status).toBe(404);

        const title = (value: string) => ({
          _tag: "Text",
          rich: plainRichText(value),
        });
        const created = yield* call("/v1/linear/tasks", {
          method: "POST",
          body: JSON.stringify({
            teamId: team?.id,
            values: { title: title("From a task"), priority: priorityOf("3") },
          }),
        });
        expect(created.body).toMatchObject({
          values: { title: title("From a task"), priority: priorityOf("3") },
        });
        expect(
          (yield* call("/v1/linear/tasks", {
            method: "POST",
            body: JSON.stringify({ teamId: team?.id, values: {} }),
          })).status
        ).toBe(400);

        const task = `/v1/linear/tasks/${identifier}`;
        const retitled = yield* call(task, {
          method: "PATCH",
          body: JSON.stringify({ fieldId: "title", value: title("Retitled") }),
        });
        expect(retitled.body).toMatchObject({
          values: { title: title("Retitled") },
        });
        expect(
          (yield* call(task, {
            method: "PATCH",
            body: JSON.stringify({ fieldId: "identifier", value: title("X") }),
          })).status
        ).toBe(400);

        expect(
          (yield* call(`${task}/comments`, {
            method: "POST",
            body: JSON.stringify({ content: plainRichText("From the sheet") }),
          })).body
        ).toMatchObject({ author: { _tag: "App" } });
        const thread = (yield* call(`${task}/comments`)).body as {
          messages: unknown[];
        };
        expect(thread.messages).toHaveLength(2);

        const update = webhookBody({
          type: "Issue",
          action: "update",
          organizationId: fake.workspace.id,
          data: { id: "issue-1" },
        });
        const headers = signed(update);
        const deliver = (text: string, sent: Record<string, string>) =>
          call("/webhooks/linear/events", {
            method: "POST",
            body: text,
            headers: sent,
          });
        expect((yield* deliver(update, headers)).status).toBe(200);
        expect((yield* deliver(update, headers)).status).toBe(200);
        expect((yield* deliver(update, signed(update, "wrong"))).status).toBe(
          401
        );

        const handledAtOf = (deliveryId: string) =>
          Effect.promise(() =>
            db
              .select({ handledAt: linearDelivery.handledAt })
              .from(linearDelivery)
              .where(eq(linearDelivery.id, deliveryId))
          ).pipe(Effect.map(([row]) => row?.handledAt));
        const issueUpdate = (state: string) =>
          webhookBody({
            type: "Issue",
            action: "update",
            organizationId: fake.workspace.id,
            data: {
              id: "issue-2",
              title: "Fix export",
              state: { type: state },
            },
            updatedFrom: { stateId: "state-before" },
          });
        const started = issueUpdate("started");
        const startedHeaders = signed(started);
        expect((yield* deliver(started, startedHeaders)).status).toBe(200);
        expect(
          yield* handledAtOf(startedHeaders["linear-delivery"])
        ).toBeNull();
        const completed = issueUpdate("completed");
        const completedHeaders = signed(completed);
        expect((yield* deliver(completed, completedHeaders)).status).toBe(200);
        expect(
          yield* handledAtOf(completedHeaders["linear-delivery"])
        ).toBeInstanceOf(Date);

        const { shipments, recorded } = yield* recordingShipments;
        const complete = linearCompletion(db, connections, shipments);
        const closed = {
          linearOrganizationId: fake.workspace.id,
          issueId: "issue-2",
          title: "Fix export",
        };
        const pendingId = randomUUID();
        yield* Effect.promise(() =>
          db.insert(linearDelivery).values({
            id: pendingId,
            linearOrganizationId: fake.workspace.id,
            type: "Issue",
            action: "update",
            entityId: closed.issueId,
            issueId: closed.issueId,
            receivedAt: new Date(),
          })
        );
        yield* complete(
          completedHeaders["linear-delivery"],
          closed,
          new Date()
        );
        expect(yield* recorded).toEqual([]);
        yield* complete(pendingId, closed, new Date());
        yield* complete(pendingId, closed, new Date());
        expect(yield* recorded).toEqual([
          {
            organizationId: owner.organizationId,
            shipment: {
              _tag: "IssueClosed",
              issueId: "issue-2",
              title: "Fix export",
            },
          },
        ]);
        expect(yield* handledAtOf(pendingId)).toBeInstanceOf(Date);

        const revoked = webhookBody({
          type: "OAuthApp",
          action: "revoked",
          organizationId: fake.workspace.id,
        });
        expect((yield* deliver(revoked, signed(revoked))).status).toBe(200);
        expect((yield* call("/v1/linear/connection")).body).toEqual({
          configured: true,
          workspace: null,
        });
      }).pipe(Effect.scoped)
  );
});
