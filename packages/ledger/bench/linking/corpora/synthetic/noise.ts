import { casual, say } from "./bank";
import { finishDraft, startDraft } from "./draft";
import { slackThread } from "./messaging";
import { timeline } from "./threads";
import type { Message, Org, Out } from "./types";

const emit = (
  org: Org,
  out: Out,
  messages: readonly Message[],
  category: string
) => {
  const draft = startDraft(org);
  for (const event of slackThread(org, org.general, messages)) {
    draft.push(event);
  }
  finishDraft(out, org, draft, category, true);
};

export const addNoise = (org: Org, out: Out, t: number, topical: boolean) => {
  const { rng, templates } = org;
  const entities = rng.pick(org.teams).domain.entities;
  const entity = rng.pick(rng.pick(entities).plain);
  const texts = [
    say(templates, rng, topical ? "noise-topic" : "noise-root", { entity }),
    ...Array.from({ length: rng.range(1, 6) }, () =>
      say(templates, rng, "noise-reply")
    ),
  ].map((text) => casual(rng, text));
  emit(
    org,
    out,
    timeline(org, texts, t, rng.pick(org.people), [1, 90]),
    topical ? "noise-topical" : "noise"
  );
};

export const cloneThread = (org: Org, out: Out, messages: readonly Message[]) =>
  emit(
    org,
    out,
    messages.map((message) => ({ ...message, by: org.rng.pick(org.people) })),
    "cross-org-twin"
  );
