import { Context, type Effect } from "effect";
import type { HeardMessage } from "./app-replies";

export class IdentityWakes extends Context.Tag(
  "@avazal/chat-sync/IdentityWakes"
)<
  IdentityWakes,
  { readonly heard: (message: HeardMessage) => Effect.Effect<void> }
>() {}
