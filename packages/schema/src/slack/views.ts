import { Schema } from "effect";
import { ModalBlocks, plainText, ViewBlocks } from "./blocks";

const BlockId = Schema.String.pipe(Schema.maxLength(255));
const PrivateMetadata = Schema.String.pipe(Schema.maxLength(3000));
const ViewLabel = plainText(24);

export const HomeView = Schema.Struct({
  type: Schema.Literal("home"),
  blocks: ViewBlocks,
  callback_id: Schema.optional(BlockId),
  private_metadata: Schema.optional(PrivateMetadata),
});
export type HomeView = typeof HomeView.Type;

export const ModalView = Schema.Struct({
  type: Schema.Literal("modal"),
  title: ViewLabel,
  submit: Schema.optional(ViewLabel),
  close: Schema.optional(ViewLabel),
  callback_id: Schema.optional(BlockId),
  private_metadata: Schema.optional(PrivateMetadata),
  blocks: ModalBlocks,
});
export type ModalView = typeof ModalView.Type;
