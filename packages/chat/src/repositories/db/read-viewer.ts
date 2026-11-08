import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Effect, Option } from "effect";
import { ChatConversations } from "../sealing/sealed-tables";
import { type ConversationRow, conversationFromRow } from "./rows";
import type { Viewer } from "./viewer";

export const forViewer =
  (name: string) =>
  <V extends Viewer, A>(
    find: () => Promise<V | undefined>,
    run: (viewer: V) => Effect.Effect<Option.Option<A>>
  ) =>
    Effect.gen(function* () {
      const viewer = yield* Effect.promise(find);
      return viewer === undefined ? Option.none<A>() : yield* run(viewer);
    }).pipe(Effect.withSpan(`ChatReads.${name}`));

export const openConversations =
  (sealed: typeof SealedTables.Service) => (rows: readonly ConversationRow[]) =>
    Effect.map(sealed.open(ChatConversations, rows), (opened) =>
      opened.map(conversationFromRow)
    );
