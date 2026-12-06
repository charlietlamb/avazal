import { Effect, Schema } from "effect";
import { post } from "./post";

const Me = Schema.Struct({
  people: Schema.NonEmptyArray(Schema.Struct({ personId: Schema.String })),
});

export const stackApi = (webUrl: string, cookie: string) => {
  const call = (operation: string, body: unknown) =>
    Effect.tryPromise(async () => {
      const response = await post(
        `${webUrl}/api/ledger/v1/${operation}`,
        JSON.stringify(body),
        { cookie }
      );
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`${operation} ${response.status}: ${text}`);
      }
      return text === "" ? undefined : (JSON.parse(text) as unknown);
    }).pipe(Effect.orDie);
  const read = <A, I>(
    operation: string,
    body: unknown,
    schema: Schema.Schema<A, I>
  ) =>
    call(operation, body).pipe(
      Effect.flatMap(Schema.decodeUnknown(schema)),
      Effect.orDie
    );
  return {
    call,
    read,
    me: Effect.map(
      read("people.find", { me: true }, Me),
      ({ people }) => people[0].personId
    ),
  };
};

export type StackApi = ReturnType<typeof stackApi>;
