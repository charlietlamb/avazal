import { Context, type Redacted } from "effect";

export class SlackApp extends Context.Tag("@avazal/ledger/SlackApp")<
  SlackApp,
  {
    readonly clientId: string;
    readonly clientSecret: Redacted.Redacted;
    readonly redirectUri: string;
    readonly signingSecrets: readonly Redacted.Redacted[];
  }
>() {}
