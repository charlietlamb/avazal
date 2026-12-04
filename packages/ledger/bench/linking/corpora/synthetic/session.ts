import { say, tech } from "./bank";
import { MINUTE } from "./clock";
import { sessionEvent } from "./messaging";
import type { SessionEvidence } from "./spec-types";
import type { Ctx, PrFacts } from "./types";

const HARNESSES = [
  ["claude-code", "claude-opus-4"],
  ["codex", "gpt-5-codex"],
  ["cursor-agent", "claude-sonnet-4"],
  ["devin", "devin-2"],
] as const;

export const addSession = (
  { org, draft, concept }: Ctx,
  evidence: SessionEvidence,
  pr: PrFacts
) => {
  const { rng, templates } = org;
  const [harness, model] = rng.pick(HARNESSES);
  const vars = { tech2: tech(concept, 1), url: pr.url };
  const session = draft.push(
    sessionEvent(org, {
      harness,
      model,
      id: rng.hex(8),
      by: pr.author,
      t: pr.openedAt - rng.range(5, 90) * MINUTE,
      title: say(templates, rng, "session-title", vars),
      text: say(
        templates,
        rng,
        evidence === "url" ? "session-url" : "session-text",
        vars
      ),
      branch:
        evidence === "branch" || evidence === "session-payload"
          ? pr.branch
          : undefined,
      prUrl: evidence === "session-payload" ? pr.url : undefined,
    })
  );
  draft.link(session, pr.subject, "discusses", evidence);
};
