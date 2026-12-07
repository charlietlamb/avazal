import { Config, Context, Effect, Layer, Option } from "effect";
import { genericAdapter } from "./generic/generic-adapter";
import { githubAdapter } from "./github/github-adapter";
import { gmailAdapter } from "./gmail/gmail-adapter";
import { slackAdapter } from "./slack/mapping/slack-adapter";
import type { SourceAdapterShape } from "./source-adapter";
import type { SourceKind } from "./source-kind";

export class SourceAdapters extends Context.Tag(
  "@avazal/ledger/SourceAdapters"
)<SourceAdapters, Readonly<Record<SourceKind, SourceAdapterShape>>>() {}

const ownLogin = Config.option(Config.nonEmptyString("GITHUB_APP_SLUG")).pipe(
  Config.map(Option.map((slug) => `${slug}[bot]`))
);

export const SourceAdaptersLive = Layer.effect(
  SourceAdapters,
  Effect.map(ownLogin, (own) => ({
    generic: genericAdapter,
    github: githubAdapter(own),
    gmail: gmailAdapter,
    slack: slackAdapter,
  }))
);
