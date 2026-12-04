import { Context, Layer, Schema } from "effect";
import { genericAdapter } from "./generic/generic-adapter";
import { slackAdapter } from "./slack/mapping/slack-adapter";
import type { SourceAdapterShape } from "./source-adapter";

export const SourceKind = Schema.Literal("generic", "slack");
export type SourceKind = typeof SourceKind.Type;

export class SourceAdapters extends Context.Tag(
  "@avazal/ledger/SourceAdapters"
)<SourceAdapters, Readonly<Record<SourceKind, SourceAdapterShape>>>() {}

export const SourceAdaptersLive = Layer.succeed(SourceAdapters, {
  generic: genericAdapter,
  slack: slackAdapter,
});
