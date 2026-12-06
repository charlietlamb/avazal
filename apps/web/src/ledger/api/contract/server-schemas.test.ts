import { describe, expect, test } from "bun:test";
import { isBuiltin } from "node:module";
import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import type { HttpApi, HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { JSONSchema, Option, Schema } from "effect";
import {
  pendingInboxSchemas,
  type ServerSchemas,
  serverSchemas,
} from "@/ledger/api/contract/server-schemas";

type Received<Payload> = Payload extends Schema.Schema.Any
  ? Schema.Schema.Type<Payload>
  : never;

type Described = {
  -readonly [Name in keyof ServerSchemas]: [
    Received<ServerSchemas[Name][0]>,
    Schema.Schema.Type<ServerSchemas[Name][1]>,
  ];
};

type GroupsOf<Api> =
  Api extends HttpApi.HttpApi<string, infer Groups, infer _E, infer _R>
    ? Groups
    : never;

type ServedBy<Group> =
  Group extends HttpApiGroup.HttpApiGroup<
    infer Resource,
    infer Endpoints,
    infer _E,
    infer _R,
    infer _TopLevel
  >
    ? {
        [Endpoint in Endpoints as `${Resource}.${HttpApiEndpoint.HttpApiEndpoint.Name<Endpoint>}`]: [
          HttpApiEndpoint.HttpApiEndpoint.Payload<Endpoint>,
          HttpApiEndpoint.HttpApiEndpoint.Success<Endpoint>,
        ];
      }
    : never;

type Merged<Union> = (
  Union extends unknown
    ? (served: Union) => void
    : never
) extends (served: infer All) => void
  ? { [Name in keyof All]: All[Name] }
  : never;

type Served = Merged<ServedBy<GroupsOf<typeof LedgerApi>>>;
const agentOnlyOperations = [
  "entities.get",
] as const satisfies readonly (keyof Served)[];
const agentOnly: ReadonlySet<string> = new Set(agentOnlyOperations);

type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

const SCHEMAS_MATCH_THE_SERVER: Same<
  Described,
  Omit<Served, (typeof agentOnlyOperations)[number]>
> = true;

type View = (schema: Schema.Schema.Any) => unknown;

const wire: View = (schema) => String(Schema.encodedSchema(schema).ast);

const described = (view: View) =>
  Object.fromEntries(
    Object.entries(serverSchemas).map(([name, [payload, success]]) => [
      name,
      [payload && view(payload), view(success)],
    ])
  );

const served = (view: View) =>
  Object.fromEntries(
    Object.values(LedgerApi.groups)
      .flatMap((group) =>
        Object.values(group.endpoints).map((endpoint): [string, unknown[]] => [
          `${group.identifier}.${endpoint.name}`,
          [
            Option.getOrNull(Option.map(endpoint.payloadSchema, view)),
            view(endpoint.successSchema),
          ],
        ])
      )
      .filter(([name]) => !agentOnly.has(name))
  );

const ANY_IMPORT = /./;
const SERVER_ONLY = /^(?:@effect\/platform|drizzle-orm|pg)(?:\/|-|$)|adapter/;

const isServerOnly = (specifier: string) =>
  isBuiltin(specifier) || SERVER_ONLY.test(specifier);

const bundled = async (entrypoint: string) => {
  const imports = new Set<string>();
  const { success } = await Bun.build({
    entrypoints: [entrypoint],
    plugins: [
      {
        name: "imports",
        setup: (build) => {
          build.onResolve({ filter: ANY_IMPORT }, ({ path }) => {
            imports.add(path);
            return;
          });
        },
      },
    ],
    target: "browser",
    throw: false,
  });
  return { success, imports: [...imports] };
};

describe("server schemas", () => {
  test("describe every browser-facing Ledger operation, with its own types", () => {
    expect(SCHEMAS_MATCH_THE_SERVER).toBe(true);
  });

  test("put the same payload and result on the wire as the ledger API", () => {
    expect(described(wire)).toEqual(served(wire));
  });

  test("hold every payload and result to the same limits as the ledger API", () => {
    expect(described(JSONSchema.make)).toEqual(served(JSONSchema.make));
  });

  test("move the inbox operations into the served schemas once served", () => {
    const pending = Object.keys(pendingInboxSchemas);
    expect(pending.filter((name) => name in served(wire))).toEqual([]);
  });

  test("tell a tightened limit from the same wire shape", () => {
    const loose = Schema.Struct({ name: Schema.String });
    const tight = Schema.Struct({ name: Schema.NonEmptyString });
    expect(wire(tight)).toBe(wire(loose));
    expect(JSONSchema.make(tight)).not.toEqual(JSONSchema.make(loose));
  });

  test("bundle for the browser without server code", async () => {
    const { success, imports } = await bundled(
      `${import.meta.dir}/server-schemas.ts`
    );
    expect(success).toBe(true);
    expect(imports.filter(isServerOnly)).toEqual([]);
  });

  test("see the server code behind the ledger API itself", async () => {
    const { imports } = await bundled(
      Bun.resolveSync("@avazal/ledger/api/ledger-api", import.meta.dir)
    );
    expect(imports.filter(isServerOnly)).toContain("@effect/platform");
    expect(isServerOnly("node:crypto")).toBe(true);
    expect(isServerOnly("fs")).toBe(true);
  });
});
