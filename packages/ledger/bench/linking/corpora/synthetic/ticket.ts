import { plain, say, tech } from "./bank";
import { HOUR, MINUTE } from "./clock";
import { fresh } from "./orgs";
import { linearEvent, ticketUrl } from "./providers";
import type { Ctx, Person, PrFacts, Team, TicketFacts } from "./types";

export const openTicket = (
  { org, draft, concept }: Ctx,
  t0: number
): TicketFacts => {
  const { rng, templates } = org;
  const team = org.teams.find(
    ({ domain }) => domain === concept.domain
  ) as Team;
  const key = `${team.code}-${fresh(org, team.code, 900)}`;
  const [creator, assignee] = rng.shuffle(org.people) as [Person, Person];
  const title = tech(concept, 0);
  const text = say(templates, rng, "ticket-desc", {
    tech: title,
    plain: plain(concept, rng),
  });
  draft.push(
    linearEvent(org, {
      assignee,
      creator,
      key,
      text,
      title,
      actor: creator,
      kind: "created",
      state: "Todo",
      t: t0,
    })
  );
  return {
    assignee,
    creator,
    key,
    createdAt: t0,
    subject: `linear:${key}`,
    url: ticketUrl(org, key, title),
  };
};

export const advanceTicket = (
  { org, draft, concept }: Ctx,
  ticket: TicketFacts,
  prs: readonly PrFacts[]
) => {
  const first = prs[0];
  const last = prs.at(-1);
  const steps: [string, number][] =
    first && last
      ? [
          [
            "In Progress",
            ticket.createdAt + (first.openedAt - ticket.createdAt) / 3,
          ],
          ["In Review", first.openedAt + 5 * MINUTE],
          ["Done", last.mergedAt + 10 * MINUTE],
        ]
      : [["In Progress", ticket.createdAt + org.rng.range(1, 48) * HOUR]];
  for (const [state, t] of steps) {
    draft.push(
      linearEvent(org, {
        state,
        t,
        actor: ticket.assignee,
        assignee: ticket.assignee,
        creator: ticket.creator,
        key: ticket.key,
        kind: "updated",
        title: tech(concept, 0),
      })
    );
  }
};
