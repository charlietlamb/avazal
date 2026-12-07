import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { personOf } from "../../src/schema/person-of";
import { intakeLayer } from "../support/test-intake";
import { sourcesApi, type TestCaller } from "../support/test-sources-api";
import { execute, seedSource } from "../support/test-store";

const RUN = Date.now().toString(36);

const outcome = (response: {
  status: number;
  body: Record<string, unknown>;
}) => [response.status, response.body._tag];

const mailbox = (name: string) =>
  Effect.gen(function* () {
    const org = `org_private_${name}_${RUN}`;
    yield* seedSource(org, "src_mail", "gmail");
    yield* execute(
      sql`update ledger.sources set private_to = ${personOf("user_owner")} where org_id = ${org} and id = 'src_mail'`
    );
    const as = (principal: string, role: TestCaller["role"]) => ({
      org,
      credential: "session" as const,
      principal,
      role,
    });
    return {
      api: yield* sourcesApi,
      owner: as("user_owner", "member"),
      admin: as("user_admin", "admin"),
      key: { org },
    };
  });

const readsOf = (sourceId: string) =>
  [
    ["sources.get", { id: sourceId }],
    ["sources.update", { id: sourceId, name: "x" }],
    ["sources.disconnect", { id: sourceId }],
    ["sources.remove", { id: sourceId }],
    ["deliveries.list", { sourceId }],
    ["targets.list", { sourceId }],
    ["targets.set", { sourceId, ids: ["INBOX"] }],
  ] as const;

it.live(intakeLayer)("a personal Gmail source", (test) => {
  test.effect("only its owner sees or manages it, admins included", () =>
    Effect.gen(function* () {
      const { api, owner, admin, key } = yield* mailbox("hidden");
      const listed = (caller: TestCaller) =>
        Effect.map(api("sources.list", caller), (response) =>
          (response.body.items as { id: string }[]).map(({ id }) => id)
        );
      expect(yield* listed(owner)).toEqual(["src_mail"]);
      expect(yield* listed(admin)).toEqual([]);
      expect(yield* listed(key)).toEqual([]);
      for (const [operation, body] of readsOf("src_mail")) {
        expect([
          operation,
          ...outcome(yield* api(operation, admin, body)),
        ]).toEqual([operation, 404, "SourceNotFound"]);
      }
      const mine = yield* api("sources.get", owner, { id: "src_mail" });
      expect(mine.body).toMatchObject({
        kind: "gmail",
        visibility: "private",
        gmail: { email: "owner@acme.test", labels: ["INBOX"] },
      });
    })
  );

  test.effect(
    "a member connects, labels and disconnects their own mailbox",
    () =>
      Effect.gen(function* () {
        const { api, owner, key } = yield* mailbox("owned");
        expect(
          (yield* api("sources.connect", owner, { kind: "gmail" })).body
        ).toEqual({ url: "https://gmail.test/start" });
        expect(
          (yield* api("targets.set", owner, {
            sourceId: "src_mail",
            ids: ["IMPORTANT"],
          })).body
        ).toEqual({ sourceId: "src_mail", ids: ["IMPORTANT"] });
        expect(
          (yield* api("sources.disconnect", owner, { id: "src_mail" })).body
        ).toEqual({ id: "src_mail" });
        expect(
          outcome(yield* api("sources.disconnect", key, { id: "src_mail" }))
        ).toEqual([403, "PersonRequired"]);
      })
  );
});
