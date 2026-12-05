import { describe, expect, test } from "bun:test";
import { LedgerApi } from "@avazal/ledger/api/ledger-api";
import type { HttpApi, HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Option, Schema } from "effect";
import {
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

type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

const SCHEMAS_MATCH_THE_SERVER: Same<Described, Served> = true;

const wire = (schema: Schema.Schema.Any | null) =>
  schema === null ? null : String(Schema.encodedSchema(schema).ast);

const described = Object.fromEntries(
  Object.entries(serverSchemas).map(([name, [payload, success]]) => [
    name,
    [wire(payload), wire(success)],
  ])
);

const served = Object.fromEntries(
  Object.values(LedgerApi.groups).flatMap((group) =>
    Object.values(group.endpoints).map((endpoint) => [
      `${group.identifier}.${endpoint.name}`,
      [
        wire(Option.getOrNull(endpoint.payloadSchema)),
        wire(endpoint.successSchema),
      ],
    ])
  )
);

describe("server schemas", () => {
  test("describe every operation the ledger API serves, with its own types", () => {
    expect(SCHEMAS_MATCH_THE_SERVER).toBe(true);
  });

  test("put the same payload and result on the wire as the ledger API", () => {
    expect(described).toEqual(served);
  });

  test("bundle for the browser", async () => {
    const { success } = await Bun.build({
      entrypoints: [`${import.meta.dir}/server-schemas.ts`],
      target: "browser",
      throw: false,
    });
    expect(success).toBe(true);
  });
});
