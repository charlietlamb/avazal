import { orgId } from "../fixture-event";
import { DAY } from "../fixture-topics";
import { assemble, type Built, link } from "./hard-built";
import { decoysFor } from "./hard-decoys";
import { eventsOf, type ItemEvents } from "./hard-item-events";
import { pullSubject } from "./hard-github";
import { issueSubject } from "./hard-linear";
import { type Plan, planOf } from "./hard-plan";
import { type Shape, shapeOf, type ThreadEvidence } from "./hard-shape";
import { slackSubject } from "./hard-slack";
import { writerFor } from "./hard-writer";

const linksOf = (plan: Plan, shape: Shape, parts: ItemEvents) => {
  const { id } = plan;
  const prSubject = pullSubject(plan.pull);
  const ticketSubject = issueSubject(plan.ticketKey);
  const rootSubject = parts.root.input.subject;
  const first = parts.replies[0] ?? parts.root;
  const threadLinks: Record<ThreadEvidence, ReturnType<typeof link>> = {
    "root-url": link(id, parts.root, prSubject, "url"),
    "reply-url": link(id, first, prSubject, "url"),
    caption: link(id, parts.root, prSubject, "caption-number"),
    "ticket-key": link(id, parts.root, ticketSubject, "key"),
    none: link(id, parts.root, prSubject, "none"),
  };
  const later = shape.long
    ? parts.replies.filter(
        ({ input }) =>
          Date.parse(input.occurredAt) - shape.times.root >= DAY
      )
    : [];
  return [
    threadLinks[shape.thread],
    link(id, parts.opened, ticketSubject, shape.ticket),
    ...(parts.session
      ? [
          shape.session === "title-key"
            ? link(id, parts.session, ticketSubject, "key")
            : link(id, parts.session, prSubject, "session-payload"),
        ]
      : []),
    ...(parts.commit ? [link(id, parts.commit, prSubject, "branch")] : []),
    ...later.map((reply) => link(id, reply, rootSubject, "thread")),
  ];
};

export const buildItem = (n: number): Built[] => {
  const plan = planOf(n);
  const shape = shapeOf(plan);
  const parts = eventsOf(plan, shape, writerFor(plan.world.org, plan.id));
  const events = [
    parts.created,
    parts.review,
    parts.opened,
    parts.merged,
    parts.done,
    parts.session,
    parts.commit,
    parts.root,
    ...parts.replies,
  ].filter((event) => event !== undefined);
  const real = assemble(
    {
      id: plan.id,
      orgId: orgId(plan.world.org),
      split: plan.split,
      category: plan.category,
      decoy: false,
      anchors: {
        pr: pullSubject(plan.pull),
        ticket: issueSubject(plan.ticketKey),
        thread: parts.root.input.subject,
        ...(parts.session ? { session: parts.session.input.subject } : {}),
      },
    },
    events,
    linksOf(plan, shape, parts)
  );
  return [real, ...decoysFor(plan, shape, parts)];
};
