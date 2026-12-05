import { Config, Context, Layer } from "effect";

export class PublicOrigin extends Context.Tag("@avazal/ledger/PublicOrigin")<
  PublicOrigin,
  string
>() {}

export const PublicOriginLive = Layer.effect(
  PublicOrigin,
  Config.url("API_ORIGIN").pipe(Config.map((url) => url.origin))
);
