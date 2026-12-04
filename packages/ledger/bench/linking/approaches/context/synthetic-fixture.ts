import type { LinkInput } from "../../../../src/links/link-input";
import type { AsOfView, PriorLink, ViewWorkItem } from "../../arena/contract";
import { visibleAt } from "../../regression-candidates";
import { chainPatterns } from "./synthetic-patterns";
import { scenarios } from "./synthetic-scenarios";
import type { SyntheticGold } from "./synthetic-score";

const asOf = (
  events: readonly LinkInput[],
  focal: LinkInput,
  observed: readonly PriorLink[],
  workItems: readonly (ViewWorkItem & { readonly at: string })[]
): AsOfView => {
  const visible = visibleAt(events, focal);
  const prior = (at: string) => Date.parse(at) < Date.parse(focal.occurredAt);
  const subjects = new Set(visible.map(({ subject }) => subject));
  const historical = (subject: string) =>
    subject !== focal.subject && subjects.has(subject);
  return {
    focal,
    events: visible,
    at: focal.occurredAt,
    orgId: focal.organizationId,
    members: [],
    links: () =>
      observed.filter(
        ({ at, from, to }) => prior(at) && historical(from) && historical(to)
      ),
    workItems: () =>
      workItems
        .filter(({ at, anchor }) => prior(at) && historical(anchor))
        .map(({ anchor, subjects: group }) => ({
          anchor,
          subjects: group.filter(historical),
        })),
  };
};

const epoch = Date.UTC(2026, 0, 5);
const time = (minute: number) =>
  new Date(epoch + minute * 60_000).toISOString();

export const syntheticFixtures = scenarios.flatMap((seed, group) =>
  chainPatterns(seed).map((pattern, index) => {
    const number = group * 10 + index + 1;
    const org = `synthetic-context-${number}`;
    const base = `github:${org}/app/pull/`;
    const primary = `${base}101`;
    const sibling = `${base}102`;
    const distractor = `${base}103`;
    const author = `slack:${org}/U1`;
    const peer = `slack:${org}/U2`;
    const channel = `slack:${org}/C1`;
    const root = String(1000 + number);
    const moment = pattern.delay ?? 12;
    const event = (
      seq: number,
      minute: number,
      fields: Partial<LinkInput>
    ): LinkInput => ({
      id: `evt_${String(number * 100 + seq).padStart(26, "0")}`,
      seq,
      organizationId: org,
      title: "Slack message",
      subject: `${channel}/${root}${seq}`,
      actor: author,
      type: "slack.message.posted",
      occurredAt: time(minute),
      ...fields,
    });
    const pull = (
      seq: number,
      minute: number,
      subject: string,
      title: string
    ) =>
      event(seq, minute, {
        type: "github.pull_request.opened",
        subject,
        title,
        actor: `github:${org}/maintainer`,
      });
    const reply = (seq: number, minute: number, text: string, actor = author) =>
      event(seq, minute, {
        type: "slack.message.replied",
        actor,
        text,
        data: { ts: `${root}${seq}`, threadTs: root },
      });
    const priorNote = event(4, -65, {
      text: seed.observation,
      actor: group % 3 === 0 ? peer : author,
    });
    const oldDecoy = event(5, -60, {
      text: `I reviewed “${seed.distraction}” last week; the remaining concern is release timing, not this thread.`,
    });
    const opening = event(6, 0, {
      subject: `${channel}/${root}`,
      text: pattern.root ?? seed.root,
      data: { ts: root },
    });
    const focal = reply(10, moment, pattern.focal);
    const next = pull(
      11,
      moment + 1,
      `${base}104`,
      `Omit requester email from the ${seed.domain.toLowerCase()} audit bundle download`
    );
    const events = [
      pull(1, -100, primary, seed.primary),
      pull(2, -90, sibling, seed.sibling),
      pull(3, -80, distractor, seed.distraction),
      priorNote,
      oldDecoy,
      opening,
      reply(7, 1, seed.reply, peer),
      reply(
        8,
        3,
        pattern.root
          ? "Let's leave it open for now."
          : "Same result on my side; keeping this thread open for the follow-up.",
        peer
      ),
      ...(pattern.switchText ? [reply(9, 10, pattern.switchText, peer)] : []),
      focal,
      next,
      reply(
        12,
        moment + 2,
        "The unrelated audit-bundle patch was only opened after this conversation."
      ),
    ];
    const observed: PriorLink[] = [
      {
        at: time(-63),
        from: priorNote.subject,
        to: index % 5 === 0 ? sibling : primary,
        rel: "discusses",
        tier: "confirmed",
      },
      {
        at: time(-58),
        from: oldDecoy.subject,
        to: distractor,
        rel: "discusses",
        tier: "verified",
      },
      {
        at: time(moment + 3),
        from: focal.subject,
        to: next.subject,
        rel: "discusses",
        tier: "confirmed",
      },
    ];
    const membership = [
      { anchor: primary, subjects: [primary, sibling], at: time(-85) },
      { anchor: distractor, subjects: [distractor], at: time(-79) },
      { anchor: next.subject, subjects: [next.subject], at: time(moment + 1) },
    ];
    const targets = { primary, distractor };
    const gold: SyntheticGold = {
      ...(pattern.work ? { work: targets[pattern.work] } : {}),
      ...(pattern.exact
        ? { exact: { target: targets[pattern.exact], relation: "discusses" } }
        : {}),
    };
    return {
      family: pattern.family,
      focal,
      gold,
      view: asOf(events, focal, observed, membership),
    };
  })
);
