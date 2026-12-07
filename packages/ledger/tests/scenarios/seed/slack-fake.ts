import { Effect } from "effect";
import { cast, channels, everyone } from "../org/cast";
import { post } from "./post";

const control = (controlUrl: string, path: string, body: object) =>
  Effect.tryPromise(() =>
    post(`${controlUrl}${path}`, JSON.stringify(body), {})
  ).pipe(
    Effect.filterOrFail(
      (response) => response.ok,
      (response) => new Error(`slack fake ${path} answered ${response.status}`)
    ),
    Effect.orDie
  );

export const castInSlack = (controlUrl: string, installer: string) =>
  Effect.gen(function* () {
    yield* Effect.forEach(everyone, (who) =>
      control(controlUrl, "/user", {
        id: cast[who].slack,
        name: who,
        displayName: "",
        realName: cast[who].name,
      })
    );
    yield* Effect.forEach(Object.values(channels), ({ id, name, topic }) =>
      control(controlUrl, "/conversation", {
        id,
        name,
        topic,
        kind: "public_channel",
        members: [...everyone.map((who) => cast[who].slack), installer],
      })
    );
  });
