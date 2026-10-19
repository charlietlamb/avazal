import { Config, Context, Layer } from "effect";

export interface PostmasterConfigShape {
  readonly apiUrl: string;
}

export class PostmasterConfig extends Context.Tag(
  "@avazal/deliverability/PostmasterConfig"
)<PostmasterConfig, PostmasterConfigShape>() {}

export const PostmasterConfigLive = Layer.effect(
  PostmasterConfig,
  Config.all({
    apiUrl: Config.string("POSTMASTER_API_URL").pipe(
      Config.withDefault("https://gmailpostmastertools.googleapis.com")
    ),
  })
);
