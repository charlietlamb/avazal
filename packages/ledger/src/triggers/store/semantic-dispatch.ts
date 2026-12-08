import type { Context } from "effect";
import { Duration, Effect } from "effect";
import { later, now } from "../../db/lease-clock";
import type { LedgerDb } from "../../store/ledger-db";
import { storeCall } from "../../store/store-call";
import type { Facts } from "../decide";
import type { SemanticTrigger } from "../semantic-trigger";
import type { ClaimedFire } from "./fires-repository";
import {
  finishEvaluation,
  postponeEvaluation,
  promoteEvaluation,
} from "./semantic-fires-repository";
import type { StoredTrigger } from "./trigger-repository";

const EVALUATION_RETRY = Duration.seconds(30);

export const endEvaluation = (
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  reason: string
) =>
  Effect.flatMap(now, (at) =>
    storeCall(() => finishEvaluation(db, fire, token, at, reason))
  );

export const evaluateFire = (
  judge: Context.Tag.Service<typeof SemanticTrigger>,
  db: LedgerDb,
  fire: ClaimedFire,
  token: string,
  maxAttempts: number,
  trigger: StoredTrigger,
  facts: Facts
) => {
  const { condition } = trigger.draft;
  if (condition === undefined) {
    return endEvaluation(db, fire, token, "rule_changed").pipe(Effect.asVoid);
  }
  const { type, title, text, slack } = facts;
  return judge
    .evaluate({
      orgId: fire.orgId,
      condition,
      event: {
        type,
        ...(slack === undefined
          ? {}
          : { slack: { reply: slack.reply, bot: slack.bot } }),
        ...(title === undefined ? {} : { title }),
        ...(text === undefined ? {} : { text }),
      },
    })
    .pipe(
      Effect.matchEffect({
        onSuccess: (matched) =>
          matched
            ? Effect.flatMap(now, (at) =>
                storeCall(() => promoteEvaluation(db, fire, token, at, trigger))
              )
            : endEvaluation(db, fire, token, "semantic_no_match"),
        onFailure: () =>
          Effect.gen(function* () {
            const at = yield* now;
            yield* storeCall(() =>
              postponeEvaluation(
                db,
                fire,
                token,
                later(at, EVALUATION_RETRY),
                fire.attempts >= maxAttempts ? at : undefined
              )
            );
          }),
      }),
      Effect.asVoid,
      Effect.withSpan("FireDispatch.evaluate")
    );
};
