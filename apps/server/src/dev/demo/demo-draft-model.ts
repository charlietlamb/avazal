import {
  DraftModel,
  DraftModelFailed,
  DraftModelLive,
} from "@avazal/ai/services/drafts/draft-model";
import { Config, Effect, Layer, Option } from "effect";
import { DevSandbox } from "../dev-sandbox";
import { TEST_OWNER } from "../seed/people";
import { DemoInbox } from "./demo-inbox";

const DEMO_MODEL = "demo-scripted";

const SIGN_OFF = `Best,\n${TEST_OWNER.name.split(" ")[0]}`;

const FALLBACK_DRAFT = `Thanks for this, that all makes sense to me.\n\n${SIGN_OFF}`;

const unscripted = new DraftModelFailed({
  reason: "the demo draft model only writes drafts",
});

const DemoDraftModelLive = Layer.effect(
  DraftModel,
  Effect.map(DemoInbox, (inbox) =>
    DraftModel.of({
      classifyAcceptance: () => Effect.fail(unscripted),
      extractMeeting: () => Effect.fail(unscripted),
      generate: (prompt) =>
        inbox.draftFor(`${prompt.system}\n${prompt.user}`).pipe(
          Effect.map((draft) => ({
            draft: {
              body: Option.getOrElse(draft, () => FALLBACK_DRAFT),
              gaps: [],
            },
            model: DEMO_MODEL,
            usage: { inputTokens: 0, outputTokens: 0 },
          })),
          Effect.withSpan("DemoDraftModel.generate")
        ),
    })
  )
);

export const StackDraftModelLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    const scripted = yield* Config.boolean("DEMO_SCRIPTED_DRAFTS").pipe(
      Config.withDefault(false)
    );
    return scripted && (yield* DevSandbox).enabled
      ? DemoDraftModelLive
      : DraftModelLive;
  })
);
