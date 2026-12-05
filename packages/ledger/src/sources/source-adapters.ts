import { Context, Layer, Schema } from "effect";
import { genericAdapter } from "./generic/generic-adapter";
import type { SourceAdapterShape } from "./source-adapter";

export const SourceKind = Schema.Literal("generic");
export type SourceKind = typeof SourceKind.Type;

export class SourceAdapters extends Context.Tag(
  "@avazal/ledger/SourceAdapters"
)<SourceAdapters, Readonly<Record<SourceKind, SourceAdapterShape>>>() {}

export const SourceAdaptersLive = Layer.succeed(SourceAdapters, {
  generic: genericAdapter,
});
