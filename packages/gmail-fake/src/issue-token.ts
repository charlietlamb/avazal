import { Effect, Schema } from "effect";

const TokenResponse = Schema.Struct({ access_token: Schema.String });

export const issueFakeToken = (tokenUrl: string) =>
  Effect.promise(async () => {
    const response = await fetch(tokenUrl, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "authorization_code" }),
    });
    return response.json();
  }).pipe(
    Effect.flatMap(Schema.decodeUnknown(TokenResponse)),
    Effect.map(({ access_token }) => access_token),
    Effect.orDie
  );
