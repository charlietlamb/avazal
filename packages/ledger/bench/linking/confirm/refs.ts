import { plain, tech } from "../corpora/synthetic/bank";
import { allocate } from "../corpora/synthetic/branch";
import { DAY, HOUR, ITEM_START, WINDOW_SPAN } from "../corpora/synthetic/clock";
import { finishDraft, startDraft } from "../corpora/synthetic/draft";
import { grow, single } from "../corpora/synthetic/grow";
import { fresh, takeConcept } from "../corpora/synthetic/orgs";
import { linearEvent, prEvent, slug } from "../corpora/synthetic/providers";
import type { Org, Out, Person } from "../corpora/synthetic/types";

const REFS_CHAINS_PER_ORG = 30;

const followUpChain = (org: Org, out: Out, t0: number) => {
  const { rng } = org;
  const origin = grow(org, out, t0, {
    category: "refs-origin",
    prEvidence: single(org),
    threads: [],
    ticket: true,
  });
  const team = org.teams.find(({ domain }) => domain === origin.concept.domain);
  if (!(origin.ticket && team)) {
    return;
  }
  const concept = takeConcept(org, origin.concept.domain, {
    concept: origin.concept,
    vary: "scope",
  });
  const draft = startDraft(org);
  const key = `${team.code}-${fresh(org, team.code, 900)}`;
  const [creator, assignee] = rng.shuffle(org.people) as [Person, Person];
  const title = tech(concept, 0);
  const createdAt = origin.end + rng.range(1, 9) * DAY;
  const followUp = draft.push(
    linearEvent(org, {
      assignee,
      creator,
      key,
      title,
      actor: creator,
      kind: "created",
      state: "Todo",
      t: createdAt,
      text: `The change tracked in ${origin.ticket.key} has shipped. Still open: ${plain(concept, rng)}.`,
    })
  );
  const repo = rng.pick(org.repos);
  const number = allocate(org, repo);
  const openedAt = createdAt + rng.range(1, 3) * DAY;
  const shared = {
    author: assignee,
    branch: `refs/${slug(title)}-${number}`,
    number,
    repo,
    title: tech(concept, 1),
  };
  const patch = draft.push(
    prEvent(org, {
      ...shared,
      kind: "opened",
      t: openedAt,
      body: `Refs ${key}.`,
    })
  );
  draft.push(
    prEvent(org, {
      ...shared,
      kind: "merged",
      sha: rng.hex(40),
      t: openedAt + rng.range(2, 40) * HOUR,
    })
  );
  draft.link(patch, followUp.input.subject, "refs", "key");
  out.links.push({
    evidence: "key",
    from: followUp.input.idempotencyKey,
    rel: "refs",
    to: origin.ticket.subject,
    workItem: origin.id,
  });
  finishDraft(out, org, draft, "refs-follow-up", false);
};

export const addRefs = (org: Org, out: Out) => {
  for (let index = 0; index < REFS_CHAINS_PER_ORG; index++) {
    followUpChain(org, out, ITEM_START + org.rng.int(WINDOW_SPAN));
  }
};
