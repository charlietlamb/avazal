import type { FixtureEvent } from "../fixture-event";
import { completeSession } from "./hard-agent";
import {
  headRefOf,
  prBodyOf,
  prTitleOf,
  type Refs,
  threadOf,
  ticketBodyOf,
  ticketTitleOf,
} from "./hard-copy";
import { mergePull, openPull, pullUrl, pushCommit } from "./hard-github";
import { type Issue, issueUrl, writeIssue } from "./hard-linear";
import type { Plan } from "./hard-plan";
import {
  gitIdentities,
  guestSlack,
  linearOf,
  slackOf,
  vendorLinear,
} from "./hard-roster";
import { choose, fill, hex, sample, upperFirst } from "./hard-sample";
import type { Shape } from "./hard-shape";
import { postSlack, slackTs } from "./hard-slack";
import { HOT_ORG } from "./hard-world";
import type { Writer } from "./hard-writer";

export interface ItemEvents {
  readonly commit?: FixtureEvent;
  readonly created: FixtureEvent;
  readonly done?: FixtureEvent;
  readonly headRef: string;
  readonly merged?: FixtureEvent;
  readonly opened: FixtureEvent;
  readonly refs: Refs;
  readonly replies: FixtureEvent[];
  readonly review?: FixtureEvent;
  readonly root: FixtureEvent;
  readonly rootTs: string;
  readonly session?: FixtureEvent;
}

export const issueOf = (plan: Plan): Issue => ({
  key: plan.ticketKey,
  team: upperFirst(plan.world.areas[plan.area] as string),
  title: ticketTitleOf(plan),
  workspace: plan.world.owner,
});

const ticketEvents = (
  plan: Plan,
  shape: Shape,
  write: Writer,
  issue: Issue
) => {
  const { times } = shape;
  const creator =
    plan.world.org === HOT_ORG && sample(plan.n, 49, 100) < 8
      ? vendorLinear
      : linearOf(plan.lead);
  const assignee = linearOf(plan.author);
  const base = { issue, creator, assignee };
  const update = (kind: string, at: number, state: string) =>
    writeIssue(write, kind, "linear.issue.updated", {
      ...base,
      at,
      state,
      actor: assignee,
    });
  return {
    created: writeIssue(write, "ticket-created", "linear.issue.created", {
      ...base,
      at: times.ticket,
      state: "Todo",
      actor: creator,
      text: ticketBodyOf(plan),
    }),
    review: shape.review
      ? update("ticket-review", times.review, "In Review")
      : undefined,
    done: shape.done ? update("ticket-done", times.done, "Done") : undefined,
  };
};

const pullEvents = (plan: Plan, shape: Shape, write: Writer, refs: Refs) => {
  const title = prTitleOf(plan, shape);
  const headRef = headRefOf(plan, shape);
  const change = { title, pull: plan.pull };
  return {
    headRef,
    opened: openPull(write, {
      ...change,
      at: shape.times.pr,
      actor: plan.author.github,
      body: prBodyOf(plan, shape, refs),
      headRef,
    }),
    merged: shape.merged
      ? mergePull(write, {
          ...change,
          at: shape.times.merge,
          actor:
            sample(plan.n, 65, 2) === 0
              ? plan.reviewer.github
              : plan.author.github,
        })
      : undefined,
  };
};

const sideEvents = (
  plan: Plan,
  shape: Shape,
  write: Writer,
  refs: Refs,
  headRef: string
) => {
  const { n, book } = plan;
  const identity = choose(gitIdentities(), n, 67);
  return {
    session: shape.session
      ? completeSession(write, {
          at: shape.times.session,
          harness: sample(n, 66, 2) === 0 ? "codex" : "capy",
          id: hex(plan.id, 6),
          index: n,
          title:
            shape.session === "title-key"
              ? fill(choose(book.sessionTitleKey, n, 130), {
                  key: plan.ticketKey,
                })
              : choose(book.sessionPlain, n, 130),
          text: choose(book.sessionText, n, 131),
          ...(shape.session === "prUrl" ? { prUrl: refs.prUrl } : {}),
          ...(shape.session === "branch" ? { branch: headRef } : {}),
        })
      : undefined,
    commit: shape.commit
      ? pushCommit(write, {
          at: shape.times.commit,
          repo: plan.pull.repo,
          branch: headRef,
          actor: identity.actor,
          authorName: identity.name,
          authorEmail: identity.email,
          title: `Work in progress on ${plan.concept.slug.replaceAll("-", " ")}`,
        })
      : undefined,
  };
};

const threadEvents = (plan: Plan, shape: Shape, write: Writer, refs: Refs) => {
  const { n, world, author } = plan;
  const place = { team: world.slackTeam, channel: plan.channel };
  const { root, replies } = threadOf(plan, shape, refs);
  const rootSeq = n * 32;
  const rootTs = slackTs(shape.times.root, rootSeq);
  const reviewer =
    world.org === HOT_ORG && sample(n, 48, 100) < 10
      ? guestSlack()
      : slackOf(plan.reviewer);
  return {
    rootTs,
    root: postSlack(write, place, {
      kind: "thread-root",
      at: shape.times.root,
      seq: rootSeq,
      author: slackOf(author),
      text: root.text,
      files: root.files,
    }),
    replies: replies.map((message, index) =>
      postSlack(write, place, {
        kind: `thread-reply-${index}`,
        at: shape.times.replies[index] as number,
        seq: rootSeq + 1 + index,
        rootTs,
        author: message.by === "author" ? slackOf(author) : reviewer,
        text: message.text,
      })
    ),
  };
};

export const eventsOf = (
  plan: Plan,
  shape: Shape,
  write: Writer
): ItemEvents => {
  const issue = issueOf(plan);
  const refs = { prUrl: pullUrl(plan.pull), ticketUrl: issueUrl(issue) };
  const pull = pullEvents(plan, shape, write, refs);
  return {
    refs,
    ...ticketEvents(plan, shape, write, issue),
    ...pull,
    ...sideEvents(plan, shape, write, refs, pull.headRef),
    ...threadEvents(plan, shape, write, refs),
  };
};
