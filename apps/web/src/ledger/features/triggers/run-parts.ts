import type { PersonRef } from "@/ledger/api/contract/person";
import type { RunAction, TriggerRun } from "@/ledger/api/contract/trigger";

export type RunPart =
  | { readonly kind: "person"; readonly person: PersonRef }
  | { readonly kind: "tag"; readonly text: string }
  | { readonly error: boolean; readonly kind: "text"; readonly text: string };

type Describe = (run: TriggerRun) => RunPart[];

const text = (value: string, error = false): RunPart => ({
  kind: "text",
  text: value,
  error,
});

const person = (run: TriggerRun): RunPart | undefined =>
  run.person ? { kind: "person", person: run.person } : undefined;

const tag = (value?: string): RunPart | undefined =>
  value === undefined ? undefined : { kind: "tag", text: value };

const channel = (run: TriggerRun) =>
  run.channel === undefined ? undefined : `# ${run.channel}`;

const parts = (...items: (RunPart | undefined)[]) =>
  items.filter((item): item is RunPart => item !== undefined);

const failed = (run: TriggerRun) => run.status === "failed";

const ACTIVITY: Readonly<Record<RunAction, Describe>> = {
  dm: (run) => parts(text("DMed"), person(run), text("after"), tag(run.object)),
  reply: (run) =>
    parts(text("replied to"), person(run), text("in"), tag(channel(run))),
  post: (run) =>
    parts(
      text(run.channel ? `posted in ${channel(run)} for` : "posted for"),
      tag(run.object)
    ),
  nudge: (run) =>
    parts(
      text(failed(run) ? "couldn't nudge" : "nudged", failed(run)),
      person(run),
      text("on"),
      tag(run.object)
    ),
  plan: (run) => parts(text("posted a fix plan for"), tag(run.object)),
};

const HISTORY: Readonly<Record<RunAction, Describe>> = {
  dm: (run) => parts(person(run), text("was DMed after"), tag(run.object)),
  reply: (run) =>
    parts(person(run), text("was replied to in"), tag(channel(run))),
  post: ACTIVITY.post,
  nudge: (run) =>
    parts(
      person(run),
      text(
        failed(run) ? "couldn't be nudged about" : "was nudged about",
        failed(run)
      ),
      tag(run.object)
    ),
  plan: ACTIVITY.plan,
};

export type RunVariant = "activity" | "history";

export const RUN_DESCRIBE: Readonly<
  Record<RunVariant, Readonly<Record<RunAction, Describe>>>
> = {
  activity: ACTIVITY,
  history: HISTORY,
};

export const runPartKey = (part: RunPart): string => {
  if (part.kind === "person") {
    return `person:${part.person.id}`;
  }
  return `${part.kind}:${part.text}`;
};
