import { LinearFake, LinearFakeLive } from "@avazal/fakes/linear/linear-fake";
import {
  LINEAR_OPERATIONS,
  type LinearOperation,
} from "@avazal/linear/graphql/operations";
import { Effect, type Schema } from "effect";

export interface LinearSide {
  readonly api: string;
  readonly authorization: string;
}

type AnyOperation = LinearOperation<unknown, unknown>;

export const LINEAR_CALLS: readonly (readonly [
  AnyOperation,
  Record<string, unknown>,
])[] = [
  [LINEAR_OPERATIONS.Workspace, {}],
  [LINEAR_OPERATIONS.Teams, {}],
  [LINEAR_OPERATIONS.Views, {}],
  [
    LINEAR_OPERATIONS.Issues,
    { filter: {}, after: null, includeArchived: false },
  ],
].map(([operation, variables]) => [
  operation as AnyOperation,
  variables as Record<string, unknown>,
]);

export const dataSchema = (operation: AnyOperation) =>
  operation.data as Schema.Schema<unknown, unknown>;

export const runLinear = async (
  side: LinearSide,
  { name, query }: AnyOperation,
  variables: Record<string, unknown>
) => {
  const response = await fetch(`${side.api}/graphql`, {
    method: "POST",
    headers: {
      authorization: side.authorization,
      "content-type": "application/json",
    },
    body: JSON.stringify({ query, operationName: name, variables }),
  });
  const body = (await response.json()) as { data?: unknown; errors?: unknown };
  if (body.errors !== undefined) {
    throw new Error(`${name} failed: ${JSON.stringify(body.errors)}`);
  }
  return body.data;
};

export const withFakeLinear = <A>(use: (side: LinearSide) => Promise<A>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const fake = yield* LinearFake;
      const side = {
        api: fake.baseUrl,
        authorization: `Bearer ${fake.grantToken()}`,
      };
      return yield* Effect.promise(() => use(side));
    }).pipe(Effect.provide(LinearFakeLive), Effect.scoped)
  );
