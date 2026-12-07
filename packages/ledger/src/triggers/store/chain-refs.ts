import { Effect, Option } from "effect";
import type { PersonId, WorkId } from "../../schema/ids";
import type { ChainRef } from "../../schema/trigger-runs";
import type { LedgerReader } from "../../store/ledger-db";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { headlineOf } from "../../store/work-headline";
import { findWorkById } from "../../store/work-repository";

const LOOKUPS = 8;

export const chainRefs = (
  db: LedgerReader,
  orgId: string,
  person: PersonId,
  ids: readonly string[]
) =>
  Effect.gen(function* () {
    const scope = {
      ...audienceOf({ orgId, person }),
      asOfSeq: yield* readWatermark(db, orgId),
    };
    const refs = yield* Effect.forEach(
      [...new Set(ids)],
      (id) =>
        Effect.flatMap(findWorkById(db, scope, id), (row) =>
          Option.match(row, {
            onNone: () => Effect.succeed({ id, key: id, title: id }),
            onSome: (found) =>
              Effect.map(headlineOf(orgId, found), ({ key, title }) => ({
                id,
                key,
                title,
              })),
          })
        ),
      { concurrency: LOOKUPS }
    );
    return new Map(
      refs.map((ref): [string, ChainRef] => [
        ref.id,
        { ...ref, id: ref.id as WorkId },
      ])
    );
  });
