import { say, tech } from "./bank";
import { allocate, branchOf } from "./branch";
import { DAY, HOUR } from "./clock";
import { addCommits } from "./commits";
import { prEvent, prSubject, prUrl } from "./providers";
import type { PrEvidence, Spec } from "./spec-types";
import type { Ctx, Org, PrFacts, TicketFacts } from "./types";

const TRAILERS: Partial<Record<PrEvidence, string>> = {
  "closing-word": "pr-close",
  key: "pr-key",
  url: "pr-url",
};

const evidenceOf = (
  spec: Spec,
  ticket: TicketFacts | undefined,
  wanted: PrEvidence
): PrEvidence => {
  if (!ticket) {
    return "paraphrase";
  }
  return spec.branch && wanted === "branch-key" ? "key" : wanted;
};

const authorOf = (
  org: Org,
  ticket: TicketFacts | undefined,
  evidence: PrEvidence
) => {
  const claimsTicket =
    evidence === "paraphrase-people" ||
    (evidence !== "paraphrase" && org.rng.chance(0.8));
  return ticket && claimsTicket
    ? ticket.assignee
    : org.rng.pick(org.people.filter((person) => person !== ticket?.assignee));
};

const gapBefore = (org: Org, evidence: PrEvidence, follow: boolean) => {
  if (evidence === "paraphrase-people") {
    return org.rng.range(1, 5) * HOUR;
  }
  return follow ? org.rng.range(1, 9) * DAY : org.rng.range(6, 190) * HOUR;
};

const bodyOf = (
  { org, concept }: Ctx,
  ticket: TicketFacts | undefined,
  evidence: PrEvidence
) => {
  const { rng, templates } = org;
  const trailer = TRAILERS[evidence];
  return [
    say(templates, rng, "pr-body", { tech2: tech(concept, 1) }),
    trailer && ticket
      ? say(templates, rng, trailer, { key: ticket.key, tkurl: ticket.url })
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
};

export const openPr = (
  ctx: Ctx,
  spec: Spec,
  ticket: TicketFacts | undefined,
  index: number,
  prev: PrFacts | undefined,
  wanted: PrEvidence
): PrFacts => {
  const { org, draft, concept } = ctx;
  const { rng, templates } = org;
  const evidence = evidenceOf(spec, ticket, wanted);
  const author = authorOf(org, ticket, evidence);
  const openedAt =
    (prev?.mergedAt ?? spec.t0) + gapBefore(org, evidence, Boolean(prev));
  const mergedAt = openedAt + rng.range(2, 140) * HOUR;
  const repo =
    (index === 0 ? spec.forcePr?.repo : prev?.repo) ?? rng.pick(org.repos);
  const number = allocate(
    org,
    repo,
    index === 0 ? spec.forcePr?.number : undefined
  );
  const keyed =
    evidence === "branch-key" ? `${ticket?.key.toLowerCase()}-` : "";
  const branch = branchOf(ctx, spec, repo, author, keyed, index === 0);
  const title = say(templates, rng, "pr-title", {
    tech2: tech(concept, 1),
    domain: concept.domain.name,
  });
  const sha = rng.hex(40);
  const shared = { author, branch, number, repo, title };
  const opened = draft.push(
    prEvent(org, {
      ...shared,
      body: bodyOf(ctx, ticket, evidence),
      kind: "opened",
      t: openedAt,
    })
  );
  draft.push(prEvent(org, { ...shared, sha, kind: "merged", t: mergedAt }));
  if (ticket) {
    draft.link(opened, ticket.subject, "implements", evidence);
  }
  const facts = {
    author,
    branch,
    mergedAt,
    number,
    openedAt,
    repo,
    sha,
    subject: prSubject(repo, number),
    url: prUrl(repo, number),
  };
  addCommits(ctx, facts, title);
  org.shipped.push({
    mergedAt,
    number,
    repo,
    sha,
    itemId: draft.id,
    subject: facts.subject,
    summary: tech(concept, 0),
    url: facts.url,
  });
  return facts;
};
