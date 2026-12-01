import { expect, test } from "bun:test";
import { Effect, Layer } from "effect";
import { provisionUserEntities } from "../../src/billing/user-entities";
import { UserEntityAutumn } from "../../src/billing/user-entities-autumn";
import {
  parseUserEntityOptions,
  selectEntityOrganizations,
} from "../../src/billing/user-entities-options";
import { UserEntityRepository } from "../../src/billing/user-entities-repository";
import { UserEntitiesFailed } from "../../src/billing/user-entities-schema";

const organizations = [
  { id: "org_1", name: "Example" },
  { id: "org_2", name: "Other" },
];

const fixture = (apply: boolean, failLookup = false, verifyCreation = true) => {
  const lookups: string[] = [];
  const created: string[] = [];
  const inspected: string[] = [];
  const effect = provisionUserEntities({
    selectors: ["Example"],
    feature: "users",
    apply,
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        Layer.succeed(UserEntityRepository, {
          organizations: () => Effect.succeed(organizations),
          members: (id) => {
            inspected.push(id);
            return Effect.succeed([
              { id: "existing", name: "Existing" },
              { id: "new", name: "New" },
            ]);
          },
        }),
        Layer.succeed(UserEntityAutumn, {
          validateFeature: () => Effect.void,
          exists: (customer, id) =>
            Effect.suspend(() => {
              lookups.push(`${customer}/${id}`);
              return failLookup
                ? Effect.fail(
                    new UserEntitiesFailed({ reason: "lookup failed" })
                  )
                : Effect.succeed(
                    id === "existing" ||
                      (verifyCreation && created.includes(`${customer}/${id}`))
                  );
            }),
          create: (customer, entity) =>
            Effect.sync(() => {
              created.push(`${customer}/${entity.id}`);
            }),
        })
      )
    )
  );
  return { effect, created, inspected, lookups };
};

test("dry run inspects only explicitly selected organizations and does not create", async () => {
  const f = fixture(false);
  const result = await Effect.runPromise(f.effect);
  expect(result.map((item) => item.status)).toEqual([
    "preserved",
    "would-create",
  ]);
  expect(f.created).toEqual([]);
  expect(f.inspected).toEqual(["org_1"]);
});

test("apply preserves existing entities and only creates missing members", async () => {
  const f = fixture(true);
  const result = await Effect.runPromise(f.effect);
  expect(result.map((item) => item.status)).toEqual(["preserved", "created"]);
  expect(f.created).toEqual(["org_1/new"]);
  expect(f.lookups).toEqual(["org_1/existing", "org_1/new", "org_1/new"]);
});

test("lookup failures stop provisioning rather than being treated as missing", async () => {
  const f = fixture(true, true);
  expect(await Effect.runPromise(Effect.flip(f.effect))).toMatchObject({
    reason: "lookup failed",
  });
  expect(f.created).toEqual([]);
});

test("selectors accept exact IDs and case-insensitive full names and deduplicate", async () => {
  expect(
    await Effect.runPromise(
      selectEntityOrganizations(["example", "org_1"], organizations)
    )
  ).toEqual([organizations[0]]);
});

test.each([
  [[]],
  [["missing"]],
  [["Exam"]],
  [["Duplicate"]],
])("selectors reject missing or ambiguous selections: %j", async (selectors) => {
  const candidates = [
    ...organizations,
    { id: "a", name: "Duplicate" },
    { id: "b", name: "Duplicate" },
  ];
  expect(
    await Effect.runPromise(
      Effect.flip(selectEntityOrganizations(selectors, candidates))
    )
  ).toBeInstanceOf(UserEntitiesFailed);
});

test.each([
  [[]],
  [["org_1"]],
  [["--feature=users"]],
  [["org_1", "--feature="]],
  [["org_1", "--feature=users", "--feature=seats"]],
  [["org_1", "--feature=users", "--all"]],
])("invalid CLI arguments fail closed: %j", async (args) => {
  expect(
    await Effect.runPromise(Effect.flip(parseUserEntityOptions(args)))
  ).toBeInstanceOf(UserEntitiesFailed);
});

test("CLI defaults to dry run and requires an explicit feature", async () => {
  expect(
    await Effect.runPromise(
      parseUserEntityOptions(["org_1", "--feature=users"])
    )
  ).toEqual({ selectors: ["org_1"], feature: "users", apply: false });
  expect(
    await Effect.runPromise(
      parseUserEntityOptions(["Example", "--apply", "--feature=users"])
    )
  ).toMatchObject({ apply: true });
});

test("apply does not report creation unless the following lookup confirms it", async () => {
  const f = fixture(true, false, false);
  expect(await Effect.runPromise(Effect.flip(f.effect))).toMatchObject({
    _tag: "UserEntitiesFailed",
    reason:
      "Creation could not be confirmed for org_1/new; inspect Autumn before rerunning",
  });
  expect(f.created).toEqual(["org_1/new"]);
  expect(f.lookups).toEqual(["org_1/existing", "org_1/new", "org_1/new"]);
});
