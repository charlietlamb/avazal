import { describe, expect, test } from "bun:test";
import { publicOperations } from "@avazal/ledger/api/catalog";
import type { LedgerApi } from "@avazal/ledger/api/ledger-api";
import type { HttpApi, HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import type { Schema } from "effect";
import type { ServerSchemas } from "@/ledger/api/contract/server-schemas";

type Received<Payload> = Payload extends Schema.Schema.Any
  ? Schema.Schema.Type<Payload>
  : never;

type Described = {
  [Name in keyof ServerSchemas]: [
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

const DESCRIBED: Readonly<Record<keyof ServerSchemas, true>> = {
  "apps.list": true,
  "deliveries.list": true,
  "events.get": true,
  "events.search": true,
  "keys.create": true,
  "keys.list": true,
  "keys.revoke": true,
  "links.decide": true,
  "links.list": true,
  "members.list": true,
  "people.decide": true,
  "people.find": true,
  "people.link": true,
  "people.list": true,
  "people.merge": true,
  "people.suggestions": true,
  "people.unlink": true,
  "settings.get": true,
  "sources.catalog": true,
  "sources.create": true,
  "sources.get": true,
  "sources.list": true,
  "sources.rotateSecret": true,
  "sources.update": true,
  "timeline.get": true,
  "usage.get": true,
  "work.get": true,
};

describe("server schemas", () => {
  test("describe every operation the ledger API serves, with its own schemas", () => {
    expect(SCHEMAS_MATCH_THE_SERVER).toBe(true);
    expect(Object.keys(DESCRIBED).toSorted()).toEqual(
      publicOperations()
        .map(({ path }) => path.slice(path.lastIndexOf("/") + 1))
        .toSorted()
    );
  });
});
