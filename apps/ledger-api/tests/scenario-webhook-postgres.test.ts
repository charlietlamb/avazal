import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { LocalPostgresLive } from "@avazal/ledger/postgres/local";
import { EventStoreLive } from "@avazal/ledger/postgres/store";
import { WriteResult } from "@avazal/ledger/read";
import { Viewer } from "@avazal/ledger/store";
import { ConfigProvider, Layer, Schema } from "effect";
import { ORIGIN } from "./contract-server";
import {
  fixture,
  labSource,
  signedRequest,
  sourceId,
  withScenarioApp,
} from "./scenario-webhook-fixture";

const postgres = process.env.LEDGER_TEST_POSTGRES === "1" ? test : test.skip;
const decodeWriteResult = Schema.decodeUnknownSync(WriteResult);

postgres(
  "webhook intake returns real ledger create, replay and conflict results",
  () => {
    const orgId = `ledger-test-${randomUUID()}`;
    const live = Layer.merge(
      EventStoreLive.pipe(Layer.provide(LocalPostgresLive)),
      Layer.succeed(Viewer, { orgId })
    ).pipe(
      Layer.provide(
        Layer.setConfigProvider(
          ConfigProvider.fromEnv().pipe(
            ConfigProvider.orElse(() =>
              ConfigProvider.fromMap(
                new Map([["LEDGER_SEARCH_KEY", "ledger-test-key"]])
              )
            )
          )
        )
      )
    );

    return withScenarioApp(
      live,
      async (fetch) => {
        const body = JSON.stringify(fixture);
        const signed = await fetch(signedRequest(body));
        expect(signed.status).toBe(202);
        const created = decodeWriteResult(await signed.json()).items[0];
        expect(created?.status).toBe("created");
        if (created?.status !== "created") {
          throw new Error("Expected an event from the real EventStore");
        }
        expect(created.event).toMatchObject({
          organizationId: orgId,
          sourceId,
          dedupeKey: fixture.data.id,
          data: fixture.data.metadata,
        });

        const retry = await fetch(
          signedRequest(body, { messageId: "msg_retry" })
        );
        expect(retry.status).toBe(202);
        expect(decodeWriteResult(await retry.json()).items).toEqual([
          { status: "duplicate", event: created.event },
        ]);

        const conflict = await fetch(
          signedRequest(
            JSON.stringify({
              ...fixture,
              data: { ...fixture.data, title: "Conflicting title" },
            })
          )
        );
        expect(conflict.status).toBe(202);
        expect(decodeWriteResult(await conflict.json()).items).toEqual([
          {
            status: "rejected",
            reason: "Idempotency key conflicts with an existing event",
          },
        ]);

        const search = await fetch(
          new Request(`${ORIGIN}/v1/search`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ source: sourceId, format: "detailed" }),
          })
        );
        expect(search.status).toBe(200);
        expect(await search.json()).toEqual({
          items: [created.event],
          nextCursor: null,
        });
      },
      [labSource]
    );
  }
);
