import type { OwedQuery } from "@avazal/schema/assistant/api";
import type { OwedMark, OwedPage } from "@avazal/schema/assistant/owed";
import { Effect } from "effect";

export const listOwed = (_query: OwedQuery) =>
  Effect.succeed<OwedPage>({ items: [] }).pipe(
    Effect.withSpan("AssistantApi.owed")
  );

export const markOwed = (_mark: OwedMark) =>
  Effect.void.pipe(Effect.withSpan("AssistantApi.markOwed"));
