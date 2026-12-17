import { Effect, Ref } from "effect";
import type { Viewer } from "../repositories/db/viewer";
import { messageNotices, type NoticeStepDeps } from "./notice-steps";

export const catchUpNotices = (
  deps: NoticeStepDeps,
  known: readonly Viewer[]
) =>
  Effect.gen(function* () {
    if (known.length === 0) {
      return [];
    }
    const cursor = yield* Ref.get(deps.cursor);
    const tracked = new Set(known.map(({ accountId }) => accountId));
    const current = yield* deps.reads.viewers(deps.session);
    const behind = current.filter(
      ({ accountId, workspace: { id, eventSeq } }) =>
        tracked.has(accountId) && (cursor.seqs[id] ?? eventSeq) < eventSeq
    );
    const frames = yield* Effect.forEach(behind, (viewer) =>
      messageNotices(deps, viewer)
    );
    return frames.flat();
  }).pipe(Effect.withSpan("Notices.catchUp"));
