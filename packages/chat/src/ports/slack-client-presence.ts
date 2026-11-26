import { Context, type Effect } from "effect";
import type { Viewer } from "../repositories/db/viewer";

export class SlackClientPresence extends Context.Tag(
  "@avazal/chat/SlackClientPresence"
)<
  SlackClientPresence,
  { readonly isOpen: (viewer: Viewer) => Effect.Effect<boolean> }
>() {}
