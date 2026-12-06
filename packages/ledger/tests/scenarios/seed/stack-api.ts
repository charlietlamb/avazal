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
  return {
    call,
    me: call("people.find", { me: true }).pipe(
      Effect.flatMap(Schema.decodeUnknown(Me)),
      Effect.map(({ people }) => people[0].personId),
      Effect.orDie
    ),
  };
};

export type StackApi = ReturnType<typeof stackApi>;
