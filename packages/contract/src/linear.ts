import { LinearFake, LinearFakeLive } from "@avazal/fakes/linear/linear-fake";
import {
  LINEAR_OPERATIONS,
  type LinearOperation,
} from "@avazal/linear/graphql/operations";
import { Data, Effect, Schema } from "effect";

export interface LinearSide {
  readonly api: string;
  readonly authorization: string;
}

type AnyOperation = (typeof LINEAR_OPERATIONS)[keyof typeof LINEAR_OPERATIONS];
type Variables = Record<string, unknown>;

class LinearContractFailed extends Data.TaggedError("LinearContractFailed")<{
  readonly message: string;
  readonly operation: string;
}> {}

const LinearResponse = Schema.Struct({
  data: Schema.optional(Schema.Unknown),
  errors: Schema.optional(Schema.Unknown),
});

const ANY_ISSUE = { filter: {}, after: null, includeArchived: false };

export const LINEAR_CALLS: readonly (readonly [
  AnyOperation,
  (side: LinearSide) => Promise<Variables>,
])[] = [
  [LINEAR_OPERATIONS.Workspace, () => Promise.resolve({})],
  [LINEAR_OPERATIONS.Teams, () => Promise.resolve({})],
  [LINEAR_OPERATIONS.Views, () => Promise.resolve({})],
  [LINEAR_OPERATIONS.Issues, () => Promise.resolve(ANY_ISSUE)],
  [
    LINEAR_OPERATIONS.Comments,
    async (side: LinearSide) => {
      const operation = LINEAR_OPERATIONS.Issues;
      const { issues } = Schema.decodeUnknownSync(operation.data)(
        await runLinear(side, operation, ANY_ISSUE)
      );
      return { id: issues.issues[0]?.id, after: null };
    },
  ],
];

export const dataSchema = (operation: AnyOperation) =>
  Schema.make<unknown>(operation.data.ast);

export const runLinear = async (
  side: LinearSide,
  { name, query }: Pick<LinearOperation<never, never>, "name" | "query">,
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
  const body = Schema.decodeUnknownSync(LinearResponse)(await response.json());
  if (body.errors !== undefined) {
    throw new LinearContractFailed({
      message: `${name} failed: ${JSON.stringify(body.errors)}`,
      operation: name,
    });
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
