import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { DEFAULT_GITHUB_SCOPE } from "../../src/schema/github-scope";
import { intakeLayer } from "../support/test-intake";
import { sourcesApi, type TestCaller } from "../support/test-sources-api";
import { seedSource } from "../support/test-store";

const RUN = Date.now().toString(36);

const connected = (name: string) =>
  Effect.gen(function* () {
    const org = `org_connected_${name}_${RUN}`;
    yield* seedSource(org, "src_gh", "github_app");
    yield* seedSource(org, "src_lin", "linear_app");
    yield* seedSource(org, "src_slack", "slack");
    yield* seedSource(org, "src_hook", "generic");
    const api = yield* sourcesApi;
    const as = (caller: Partial<TestCaller>) => ({ org, ...caller });
    return {
      api,
      key: as({}),
      reader: as({ scopes: ["ledger:read"] }),
      admin: as({ credential: "session", principal: "user_admin" }),
      member: as({
        credential: "session",
        principal: "user_member",
        role: "member",
      }),
      outsider: { org: `org_outsider_${RUN}`, credential: "session" as const },
    };
  });

const outcome = (response: {
  status: number;
  body: Record<string, unknown>;
}) => [response.status, response.body._tag];

it.live(intakeLayer)("connected sources and targets", (test) => {
  test.effect(
    "list and get show every connection with its kind's details",
    () =>
      Effect.gen(function* () {
        const { api, reader, outsider } = yield* connected("read");
        const listed = yield* api("sources.list", reader);
        expect(
          (listed.body.items as { id: string; kind: string }[]).map(
            ({ id, kind }) => [id, kind]
          )
        ).toEqual([
          ["src_gh", "github"],
          ["src_lin", "linear"],
          ["src_slack", "slack"],
          ["src_hook", "webhook"],
        ]);
        const linear = yield* api("sources.list", reader, { kind: "linear" });
        expect(linear.body.items).toMatchObject([
          {
            id: "src_lin",
            linear: { organizationId: "lin_org", urlKey: "acme" },
          },
        ]);
        const github = yield* api("sources.get", reader, { id: "src_gh" });
        expect(github.body.github).toMatchObject({
          via: "app",
          account: "acme",
          scope: DEFAULT_GITHUB_SCOPE,
        });
        expect(
          outcome(yield* api("sources.get", outsider, { id: "src_gh" }))
        ).toEqual([404, "SourceNotFound"]);
        expect(
          (yield* api("sources.list", reader, { kind: "email" })).status
        ).toBe(400);
        expect((yield* api("sources.get", reader, { id: 5 })).status).toBe(400);
        expect((yield* api("sources.list", undefined)).status).toBe(401);
        expect(
          outcome(yield* api("sources.list", { ...reader, credential: "run" }))
        ).toEqual([403, "CredentialRefused"]);
      })
  );

  test.effect("connect and disconnect need a signed-in admin", () =>
    Effect.gen(function* () {
      const { api, key, admin, member, outsider } = yield* connected("connect");
      const connect = (caller: TestCaller, kind: string) =>
        api("sources.connect", caller, { kind });
      expect(outcome(yield* connect(key, "github"))).toEqual([
        403,
        "PersonRequired",
      ]);
      expect(outcome(yield* connect(member, "github"))).toEqual([
        403,
        "AdminRequired",
      ]);
      expect((yield* connect(admin, "github")).body).toEqual({
        url: "https://github.test/start",
      });
      expect(outcome(yield* connect(admin, "slack"))).toEqual([
        409,
        "ProviderNotConfigured",
      ]);
      expect((yield* connect(admin, "webhook")).status).toBe(400);
      const disconnect = (caller: TestCaller, id: string) =>
        api("sources.disconnect", caller, { id });
      expect(outcome(yield* disconnect(key, "src_gh"))).toEqual([
        403,
        "PersonRequired",
      ]);
      expect(outcome(yield* disconnect(member, "src_gh"))).toEqual([
        403,
        "AdminRequired",
      ]);
      expect(outcome(yield* disconnect(outsider, "src_gh"))).toEqual([
        404,
        "SourceNotFound",
      ]);
      expect(outcome(yield* disconnect(admin, "src_hook"))).toEqual([
        409,
        "KindUnsupported",
      ]);
      expect(outcome(yield* disconnect(admin, "src_slack"))).toEqual([
        409,
        "KindUnsupported",
      ]);
      expect((yield* disconnect(admin, "src_lin")).body).toEqual({
        id: "src_lin",
      });
      expect(
        (yield* api("sources.get", admin, { id: "src_lin" })).body.status
      ).toBe("revoked");
    })
  );

  test.effect(
    "targets list with a key and change by the rules of each kind",
    () =>
      Effect.gen(function* () {
        const { api, key, reader, admin, member, outsider } =
          yield* connected("targets");
        const list = (caller: TestCaller, sourceId: string) =>
          api("targets.list", caller, { sourceId });
        const set = (caller: TestCaller, sourceId: string, ids: unknown) =>
          api("targets.set", caller, { sourceId, ids });
        expect((yield* list(reader, "src_gh")).body).toEqual({
          items: [
            { id: "acme/api", name: "acme/api", recorded: false },
            { id: "acme/web", name: "acme/web", recorded: false },
          ],
          nextCursor: null,
        });
        expect(outcome(yield* list(reader, "src_hook"))).toEqual([
          409,
          "KindUnsupported",
        ]);
        expect(outcome(yield* list(outsider, "src_gh"))).toEqual([
          404,
          "SourceNotFound",
        ]);
        expect(outcome(yield* set(reader, "src_gh", ["acme/api"]))).toEqual([
          403,
          "ScopeRequired",
        ]);
        expect(outcome(yield* set(key, "src_gh", ["acme/api"]))).toEqual([
          403,
          "PersonRequired",
        ]);
        expect(outcome(yield* set(member, "src_gh", ["acme/api"]))).toEqual([
          403,
          "AdminRequired",
        ]);
        expect(outcome(yield* set(outsider, "src_gh", ["acme/api"]))).toEqual([
          404,
          "SourceNotFound",
        ]);
        expect(outcome(yield* set(admin, "src_gh", ["acme/gone"]))).toEqual([
          422,
          "NotChoosable",
        ]);
        expect((yield* set(admin, "src_gh", "acme/api")).status).toBe(400);
        expect((yield* set(admin, "src_gh", ["acme/api"])).body).toEqual({
          sourceId: "src_gh",
          ids: ["acme/api"],
        });
        expect((yield* set(key, "src_slack", ["C1"])).status).toBe(200);
        expect(
          (yield* list(reader, "src_gh")).body.items as { recorded: boolean }[]
        ).toMatchObject([{ recorded: true }, { recorded: false }]);
      })
  );

  test.effect(
    "only a GitHub App connection takes a scope, from a signed-in admin",
    () =>
      Effect.gen(function* () {
        const { api, key, admin, member } = yield* connected("scope");
        const quiet = { ...DEFAULT_GITHUB_SCOPE, recordNew: false };
        const update = (caller: TestCaller, id: string, scope: unknown) =>
          api("sources.update", caller, { id, scope });
        expect(outcome(yield* update(admin, "src_hook", quiet))).toEqual([
          409,
          "KindUnsupported",
        ]);
        expect(outcome(yield* update(key, "src_gh", quiet))).toEqual([
          403,
          "PersonRequired",
        ]);
        expect(outcome(yield* update(member, "src_gh", quiet))).toEqual([
          403,
          "AdminRequired",
        ]);
        expect((yield* update(admin, "src_gh", { recordNew: 1 })).status).toBe(
          400
        );
        expect(
          outcome(
            yield* api("sources.update", key, {
              id: "src_gh",
              name: "Renamed",
              scope: quiet,
            })
          )
        ).toEqual([403, "PersonRequired"]);
        expect(
          (yield* api("sources.get", key, { id: "src_gh" })).body.name
        ).not.toBe("Renamed");
        const updated = yield* update(admin, "src_gh", quiet);
        expect((updated.body.github as { scope: unknown }).scope).toEqual(
          quiet
        );
      })
  );

  test.effect(
    "another org's and unknown ids answer the same 404, malformed ones 400",
    () =>
      Effect.gen(function* () {
        const { api, outsider } = yield* connected("foreign");
        const calls = (id: string) =>
          [
            ["sources.get", { id }],
            ["sources.update", { id, name: "x" }],
            ["sources.update", { id, scope: DEFAULT_GITHUB_SCOPE }],
            ["sources.disconnect", { id }],
            ["sources.remove", { id }],
            ["sources.rotateSecret", { id }],
            ["sources.connect", { kind: "github", id }],
            ["targets.list", { sourceId: id }],
            ["targets.set", { sourceId: id, ids: [] }],
            ["deliveries.list", { sourceId: id }],
          ] as const;
        const expected = [
          ["src_gh", 404, "SourceNotFound"],
          ["src_missing", 404, "SourceNotFound"],
          ["not a source id", 400, "HttpApiDecodeError"],
        ] as const;
        for (const [id, status, tag] of expected) {
          for (const [operation, body] of calls(id)) {
            const response = yield* api(operation, outsider, body);
            expect([operation, id, ...outcome(response)]).toEqual([
              operation,
              id,
              status,
              tag,
            ]);
          }
        }
      })
  );

  test.effect("every listed source lists its deliveries", () =>
    Effect.gen(function* () {
      const { api, reader, outsider } = yield* connected("deliveries");
      const listed = (yield* api("sources.list", reader)).body.items as {
        id: string;
      }[];
      for (const { id } of listed) {
        const response = yield* api("deliveries.list", reader, {
          sourceId: id,
        });
        expect([id, response.status, response.body.items]).toEqual([
          id,
          200,
          [],
        ]);
      }
      expect(
        outcome(yield* api("deliveries.list", outsider, { sourceId: "src_gh" }))
      ).toEqual([404, "SourceNotFound"]);
      expect(
        (yield* api("deliveries.list", undefined, { sourceId: "src_gh" }))
          .status
      ).toBe(401);
    })
  );

  test.effect(
    "a disconnected connection refuses changes and says to reconnect",
    () =>
      Effect.gen(function* () {
        const { api, key, admin, member, outsider } =
          yield* connected("disconnected");
        for (const id of ["src_gh", "src_lin"]) {
          expect((yield* api("sources.disconnect", admin, { id })).status).toBe(
            200
          );
        }
        yield* api("sources.update", key, { id: "src_slack", enabled: false });
        const set = (caller: TestCaller, sourceId: string) =>
          api("targets.set", caller, { sourceId, ids: [] });
        const scope = (caller: TestCaller) =>
          api("sources.update", caller, {
            id: "src_gh",
            scope: DEFAULT_GITHUB_SCOPE,
          });
        const expected = [
          [set(admin, "src_gh"), 409, "SourceDisconnected"],
          [set(admin, "src_lin"), 409, "SourceDisconnected"],
          [set(key, "src_slack"), 409, "SourceDisconnected"],
          [scope(admin), 409, "SourceDisconnected"],
          [set(key, "src_gh"), 403, "PersonRequired"],
          [set(member, "src_gh"), 403, "AdminRequired"],
          [scope(key), 403, "PersonRequired"],
          [scope(member), 403, "AdminRequired"],
          [set(outsider, "src_gh"), 404, "SourceNotFound"],
          [scope(outsider), 404, "SourceNotFound"],
        ] as const;
        for (const [call, status, tag] of expected) {
          const response = yield* call;
          expect(outcome(response)).toEqual([status, tag]);
          if (tag === "SourceDisconnected") {
            expect(response.body.hint).toContain("sources.connect");
          }
        }
        expect(
          (yield* api("sources.get", key, { id: "src_gh" })).body.status
        ).toBe("revoked");
      })
  );

  test.effect(
    "only GitHub and Slack connect by id, and only admins connect Slack for the organization",
    () =>
      Effect.gen(function* () {
        const { api, admin, member } = yield* connected("reconnect");
        const connect = (caller: TestCaller, payload: object) =>
          Effect.map(api("sources.connect", caller, payload), outcome);
        for (const [kind, id] of [
          ["linear", "src_lin"],
          ["slack", "src_gh"],
        ]) {
          expect(yield* connect(admin, { kind, id })).toEqual([
            409,
            "KindUnsupported",
          ]);
        }
        expect(yield* connect(admin, { kind: "slack", id: "src_slack" })).toEqual(
          [409, "ProviderNotConfigured"]
        );
        expect(
          yield* connect(member, { kind: "slack", organization: true })
        ).toEqual([403, "AdminRequired"]);
      })
  );
});
