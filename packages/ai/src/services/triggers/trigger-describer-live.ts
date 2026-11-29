import { HarnessKeys } from "@avazal/agents/repositories/harness-keys";
import { TriggerDescriber } from "@avazal/ambient/ports/trigger-describer";
import {
  Clarify,
  DESCRIBE_TEXT_MAX,
  type Described,
  type DescribeReply,
} from "@avazal/schema/ambient/triggers/describe";
import type { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import {
  Array as Arr,
  Effect,
  Either,
  identity,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  describeCurrent,
  senderIdsOf,
} from "../../domain/triggers/describe-current";
import {
  DescribeOutput,
  describePrompt,
} from "../../domain/triggers/describe-prompt";
import type { Directory } from "../../domain/triggers/directory";
import { clarify } from "../../domain/triggers/pick-named";
import { sendersAsked } from "../../domain/triggers/resolve-conditions";
import { resolveDescribed } from "../../domain/triggers/resolve-draft";
import { DraftModel } from "../drafts/draft-model";
import { retryOnce } from "../drafts/retry-once";
import { type SenderQuery, TriggerLookups } from "./trigger-lookups";

const MODEL_FAILED = clarify(
  "I couldn't turn that into a rule just now. Try again, or set it up by hand."
);

const TOO_LONG = clarify(
  `That's more than I can read at once. Describe the rule in under ${DESCRIBE_TEXT_MAX.toLocaleString("en")} characters.`
);

const isClarify = Schema.is(Clarify);

export const TriggerDescriberLive = Layer.effect(
  TriggerDescriber,
  Effect.gen(function* () {
    const model = yield* DraftModel;
    const keys = yield* HarnessKeys;
    const lookups = yield* TriggerLookups;

    const directoryFor = (member: Member, query: SenderQuery) =>
      Effect.all(
        {
          channels: lookups.channels(member),
          lists: lookups.lists(member),
          keys: keys.list(member),
          senders: lookups.senders(member, query),
        },
        { concurrency: "unbounded" }
      );

    const ask = (text: string, current: Option.Option<Described>) =>
      retryOnce(
        model.object({
          task: "describe",
          name: "trigger_describe",
          prompt: describePrompt(text, current),
          schema: DescribeOutput,
        }),
        (error) => error._tag === "DraftMalformed"
      );

    const describe = (
      member: Member,
      text: string,
      current: Option.Option<TriggerDraft>
    ) =>
      Effect.gen(function* () {
        if (text.trim().length > DESCRIBE_TEXT_MAX) {
          return TOO_LONG;
        }
        const known = yield* directoryFor(member, {
          ids: Option.match(current, { onNone: () => [], onSome: senderIdsOf }),
          words: [],
        });
        const { answer } = yield* ask(
          text,
          Option.map(current, (draft) => describeCurrent(draft, known))
        );
        if (isClarify(answer)) {
          return answer;
        }
        const asked = yield* lookups.senders(member, {
          ids: [],
          words: sendersAsked(answer.when),
        });
        const directory: Directory = {
          ...known,
          senders: Arr.dedupeWith(
            [...known.senders, ...asked],
            (left, right) => left.id === right.id
          ),
        };
        return Either.match(
          resolveDescribed(answer, { text, current, directory }),
          {
            onLeft: identity,
            onRight: ({ draft, notes }): DescribeReply => ({
              _tag: "Drafted",
              draft,
              notes,
            }),
          }
        );
      }).pipe(
        Effect.catchAll(() => Effect.succeed<DescribeReply>(MODEL_FAILED)),
        Effect.withSpan("TriggerDescriber.describe")
      );

    return TriggerDescriber.of({ describe });
  })
);
