import type { Database } from "@avazal/db/client";
import type { MailJobs } from "@avazal/mail/services/mail-jobs";
import {
  DEMO_EVENTS,
  type DemoArgs,
  type DemoCatalogue,
  type DemoEvent,
  type DemoTriggerRequest,
} from "@avazal/schema/dev/demo-triggers";
import { Duration, Effect } from "effect";
import { makeDemoChat } from "./demo-chat";
import type { DemoInbox } from "./demo-inbox";
import { fireEmail } from "./demo-mail";
import { DemoTriggerFailed } from "./demo-trigger-error";
import { DEMO_EVENT_LABELS, DEMO_PRESETS, DEMO_STORIES } from "./presets";

const FIELDS: Readonly<Record<DemoEvent, readonly string[]>> = {
  email: ["from", "subject", "body", "draft", "kind"],
  message: ["channel", "from", "text"],
  reply: ["channel", "from", "text", "thread"],
  dm: ["from", "text"],
  reaction: ["channel", "from", "emoji"],
  typing: ["channel", "from", "seconds"],
  edit: ["channel", "from", "text"],
  file: ["channel", "from", "text", "name"],
};

export const DEMO_CATALOGUE: DemoCatalogue = {
  events: DEMO_EVENTS.map((event) => ({
    event,
    label: DEMO_EVENT_LABELS[event],
    fields: FIELDS[event],
    presets: Object.entries(DEMO_PRESETS[event]).map(([name, preset]) => ({
      name,
      ...preset,
    })),
  })),
  stories: Object.entries(DEMO_STORIES).map(([name, story]) => ({
    name,
    ...story,
  })),
};

const argsFor = (request: DemoTriggerRequest) => {
  const presets = DEMO_PRESETS[request.event];
  if (request.preset === undefined && request.args !== undefined) {
    return Effect.succeed(request.args);
  }
  const preset =
    request.preset === undefined
      ? Object.values(presets)[0]
      : presets[request.preset];
  return preset === undefined
    ? Effect.fail(
        new DemoTriggerFailed({
          reason: `no ${request.event} preset "${request.preset}"`,
        })
      )
    : Effect.succeed<DemoArgs>({ ...preset.args, ...request.args });
};

export const makeDemoTriggers = Effect.gen(function* () {
  const chat = yield* makeDemoChat;
  const context = yield* Effect.context<Database | DemoInbox | MailJobs>();

  const fire = (request: DemoTriggerRequest) =>
    Effect.gen(function* () {
      const args = yield* argsFor(request);
      const summary =
        request.event === "email"
          ? yield* fireEmail(args)
          : yield* chat(request.event, args);
      yield* Effect.logInfo("demo trigger fired").pipe(
        Effect.annotateLogs({ event: request.event, preset: request.preset })
      );
      return { event: request.event, summary };
    }).pipe(Effect.provide(context), Effect.withSpan("DemoTriggers.fire"));

  const story = (name: string) =>
    Effect.gen(function* () {
      const found = DEMO_STORIES[name];
      if (found === undefined) {
        return yield* new DemoTriggerFailed({ reason: `no story "${name}"` });
      }
      yield* Effect.forEach(
        found.steps,
        ({ afterMs, event, preset }) =>
          Effect.sleep(Duration.millis(afterMs)).pipe(
            Effect.zipRight(fire({ event, preset })),
            Effect.catchAll((error) =>
              Effect.logWarning("demo story step failed").pipe(
                Effect.annotateLogs({
                  story: name,
                  event,
                  reason: error.reason,
                })
              )
            )
          ),
        { discard: true }
      ).pipe(Effect.forkDaemon);
      return {
        story: name,
        steps: found.steps.length,
        durationMs: found.steps.reduce(
          (total, step) => total + step.afterMs,
          0
        ),
      };
    }).pipe(Effect.withSpan("DemoTriggers.story"));

  return { catalogue: DEMO_CATALOGUE, fire, story };
});
