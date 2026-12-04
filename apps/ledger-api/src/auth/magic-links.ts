import type { MagicLink } from "@avazal/accounts/create-accounts";
import { Context, Effect, Layer } from "effect";

export class MagicLinks extends Context.Tag("@avazal/ledger-api/MagicLinks")<
  MagicLinks,
  { readonly send: (link: MagicLink) => Effect.Effect<void> }
>() {}

export const MagicLinksLive = Layer.succeed(MagicLinks, {
  send: ({ email }) =>
    Effect.logWarning("ledger magic link delivery is not configured").pipe(
      Effect.annotateLogs({ email }),
      Effect.withSpan("MagicLinks.send")
    ),
});
