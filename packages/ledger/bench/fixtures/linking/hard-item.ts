import { orgId } from "../fixture-event";
import { DAY } from "../fixture-topics";
import { completeSession, sessionSubject } from "./hard-agent";
import { assemble, type Built, link } from "./hard-built";
import {
  headRefOf,
  plainPrTitle,
  prBodyOf,
  prTitleOf,
  type Refs,
  threadOf,
  ticketBodyOf,
  ticketTitleOf,
} from "./hard-copy";
import { decoysFor } from "./hard-decoys";
import { mergePull, openPull, pullSubject, pullUrl, pushCommit } from "./hard-github";
import { issueSubject, issueUrl, writeIssue } from "./hard-linear";
import { planOf } from "./hard-plan";
import { gitIdentities, guestSlack, linearOf, slackOf, vendorLinear } from "./hard-roster";
import { choose, fill, hex, sample } from "./hard-sample";
import { shapeOf, type ThreadEvidence } from "./hard-shape";
import { postSlack, slackSubject, slackTs } from "./hard-slack";
import { HOT_ORG } from "./hard-world";
import { writerFor } from "./hard-writer";

export const buildItem = (n: number): Built[] => {
  const plan = planOf(n);
  const shape = shapeOf(plan);
  const { id, world, author, reviewer, lead, times } = { ...plan, ...shape };
  const write = writerFor(world.org, id);
  const place = { team: world.slackTeam, channel: plan.channel };
  const area = world.areas[plan.area] as string;
  const issue = {
    key: plan.ticketKey,
    team: `${area.charAt(0).toUpperCase()}${area.slice(1)}`,
    title: ticketTitleOf(plan),
    workspace: world.owner,
  };
  const refs: Refs = { prUrl: pullUrl(plan.pull), ticketUrl: issueUrl(issue) };
  const hot = world.org === HOT_ORG;
  const creator =
    hot && sample(n, 49, 100) < 8 ? vendorLinear : linearOf(lead);
  const assignee = linearOf(author);
  const issueEvent = (
    kind: string,
    type: "linear.issue.created" | "linear.issue.updated",
    at: number,
    state: string
  ) =>
    writeIssue(write, kind, type, {
      issue,
      state,
      at,
      creator,
      assignee,
      actor: kind === "ticket-created" ? creator : assignee,
      ...(kind === "ticket-created" ? { text: ticketBodyOf(plan) } : {}),
    });
  const headRef = headRefOf(plan, shape);
  const prTitle = prTitleOf(plan, shape);
  const created = issueEvent("ticket-created", "linear.issue.created", times.ticket, "Todo");
  const review = shape.review
    ? issueEvent("ticket-review", "linear.issue.updated", times.review, "In Review")
    : undefined;
  const opened = openPull(write, {
    at: times.pr,
    pull: plan.pull,
    actor: author.github,
    title: prTitle,
    body: prBodyOf(plan, shape, refs),
    headRef,
  });
  const merged = shape.merged
    ? mergePull(write, {
        at: times.merge,
        pull: plan.pull,
        actor: sample(n, 65, 2) === 0 ? reviewer.github : author.github,
        title: prTitle,
      })
    : undefined;
  const done = shape.done
    ? issueEvent("ticket-done", "linear.issue.updated", times.done, "Done")
    : undefined;
  const harness = sample(n, 66, 2) === 0 ? "codex" : "capy";
  const session = shape.session
    ? completeSession(write, {
        at: times.session,
        harness,
        id: hex(id, 6),
        index: n,
        title:
          shape.session === "title-key"
            ? fill(choose(plan.book.sessionTitleKey, n, 130), { key: plan.ticketKey })
            : choose(plan.book.sessionPlain, n, 130),
        text: choose(plan.book.sessionText, n, 131),
        ...(shape.session === "prUrl" ? { prUrl: refs.prUrl } : {}),
        ...(shape.session === "branch" ? { branch: headRef } : {}),
      })
    : undefined;
  const identity = choose(gitIdentities(), n, 67);
  const commit = shape.commit
    ? pushCommit(write, {
        at: times.commit,
        repo: plan.pull.repo,
        branch: headRef,
        actor: identity.actor,
        authorName: identity.name,
        authorEmail: identity.email,
        title: `Work in progress on ${plan.concept.slug.replaceAll("-", " ")}`,
      })
    : undefined;
  const { root, replies } = threadOf(plan, shape, refs);
  const rootSeq = n * 32;
  const rootTs = slackTs(times.root, rootSeq);
  const reviewerSlack =
    hot && sample(n, 48, 100) < 10 ? guestSlack() : slackOf(reviewer);
  const rootEvent = postSlack(write, place, {
    kind: "thread-root",
    at: times.root,
    seq: rootSeq,
    author: slackOf(author),
    text: root.text,
    files: root.files,
  });
  const replyEvents = replies.map((message, index) =>
    postSlack(write, place, {
      kind: `thread-reply-${index}`,
      at: times.replies[index] as number,
      seq: rootSeq + 1 + index,
      rootTs,
      author: message.by === "author" ? slackOf(author) : reviewerSlack,
      text: message.text,
    })
  );
  const prSubject = pullSubject(plan.pull);
  const ticketSubject = issueSubject(plan.ticketKey);
  const rootSubject = slackSubject(place, rootTs);
  const threadLinks: Record<ThreadEvidence, ReturnType<typeof link>> = {
    "root-url": link(id, rootEvent, prSubject, "url"),
    "reply-url": link(id, replyEvents[0] ?? rootEvent, prSubject, "url"),
    caption: link(id, rootEvent, prSubject, "caption-number"),
    "ticket-key": link(id, rootEvent, ticketSubject, "key"),
    none: link(id, rootEvent, prSubject, "none"),
  };
  const sessionLinks = session
    ? [
        shape.session === "title-key"
          ? link(id, session, ticketSubject, "key")
          : link(id, session, prSubject, "session-payload"),
      ]
    : [];
  const laterReplies = shape.long
    ? replyEvents.filter(({ input }) => Date.parse(input.occurredAt) - times.root >= DAY)
    : [];
  const events = [created, review, opened, merged, done, session, commit, rootEvent, ...replyEvents].filter(
    (event) => event !== undefined
  );
  const real = assemble(
    {
      id,
      orgId: orgId(world.org),
      split: plan.split,
      category: plan.category,
      decoy: false,
      anchors: {
        pr: prSubject,
        ticket: ticketSubject,
        thread: rootSubject,
        ...(session ? { session: sessionSubject({ harness, id: hex(id, 6) } as never) } : {}),
      },
    },
    events,
    [
      threadLinks[shape.thread],
      link(id, opened, ticketSubject, shape.ticket),
      ...sessionLinks,
      ...laterReplies.map((reply) => link(id, reply, rootSubject, "thread")),
      ...(commit ? [link(id, commit, prSubject, "branch")] : []),
    ]
  );
  return [
    real,
    ...decoysFor(plan, shape, { created, opened, rootEvent, refs, plainTitle: plainPrTitle(plan) }),
  ];
};
