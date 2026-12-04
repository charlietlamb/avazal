import type { Plan } from "./hard-plan";
import { choose, fill } from "./hard-sample";
import type { Shape, TicketEvidence } from "./hard-shape";
import { type SlackFile, videoFile } from "./hard-slack";
import type { PhraseBook } from "./phrase-book";

export interface Refs {
  readonly prUrl: string;
  readonly ticketUrl: string;
}

export interface Message {
  readonly by: "author" | "reviewer";
  readonly files?: readonly SlackFile[];
  readonly text: string;
}

type ReplyKind = "replyUrl" | "ask" | "ack" | "followUp" | "thanks";

const pick = (plan: Plan, items: readonly string[], salt: number) =>
  choose(items, plan.n, salt);

export const ticketTitleOf = ({ concept, qualifier }: Plan) =>
  `${concept.ticket} ${qualifier.ticket}`;

export const plainPrTitle = ({ concept, qualifier }: Plan) =>
  `${concept.pr} ${qualifier.pr}`;

export const prTitleOf = (plan: Plan, shape: Shape) =>
  shape.ticket === "key"
    ? fill(pick(plan, plan.book.prTitleKey, 110), {
        key: plan.ticketKey,
        title: plainPrTitle(plan),
      })
    : plainPrTitle(plan);

export const headRefOf = (plan: Plan, shape: Shape) =>
  fill(
    pick(
      plan,
      shape.ticket === "branch" ? plan.book.branchKey : plan.book.branchPlain,
      111
    ),
    {
      user: plan.author.user,
      key: plan.ticketKey.toLowerCase(),
      slug: plan.concept.slug,
    }
  );

const bodyPools = (book: PhraseBook): Record<TicketEvidence, readonly string[]> => ({
  url: book.prBodyUrl,
  "closing-word": book.prBodyClosing,
  key: book.prBodyPlain,
  branch: book.prBodyPlain,
  paraphrase: book.prBodyPlain,
});

export const prBodyOf = (plan: Plan, shape: Shape, refs: Refs) =>
  fill(pick(plan, bodyPools(plan.book)[shape.ticket], 112), {
    key: plan.ticketKey,
    pr: plainPrTitle(plan),
    closer: pick(plan, plan.book.closers, 115),
    ticketUrl: refs.ticketUrl,
  });

export const ticketBodyOf = (plan: Plan) =>
  fill(pick(plan, plan.book.ticketBodies, 113), {
    title: ticketTitleOf(plan),
  });

const replyKinds = (shape: Shape): ReplyKind[] => {
  const lead: ReplyKind[] = shape.thread === "reply-url" ? ["replyUrl"] : [];
  const body: ReplyKind[] = shape.long
    ? ["ask", "ack", "ask", "ack", "followUp", "thanks"]
    : ["ask", "ack", "thanks", "followUp", "ack", "thanks"];
  return [...lead, ...body].slice(0, shape.replyCount);
};

const stampOf = (at: number) => {
  const iso = new Date(at).toISOString();
  return `${iso.slice(0, 10)} at ${iso.slice(11, 19).replaceAll(":", ".")}`;
};

export const threadOf = (plan: Plan, shape: Shape, refs: Refs) => {
  const { book, concept, n } = plan;
  const topical = shape.thread !== "none";
  const values = {
    ask: concept.ask,
    key: plan.ticketKey,
    url: refs.prUrl,
  };
  const rootPools: Record<Shape["thread"], readonly string[]> = {
    "root-url": book.rootUrl,
    "reply-url": book.rootPlain,
    caption: book.rootPlain,
    "ticket-key": book.rootKey,
    none: book.rootVague,
  };
  const caption = fill(pick(plan, book.captions, 116), {
    n: String(plan.pull.number),
  });
  const attached =
    shape.thread === "caption"
      ? caption
      : sampleTitle(plan, book, shape.thread === "none");
  const root: Message = {
    by: "author",
    text: fill(pick(plan, rootPools[shape.thread], 117), values),
    ...(attached
      ? { files: [videoFile(attached, stampOf(shape.times.root))] }
      : {}),
  };
  const replyText: Record<ReplyKind, (index: number) => string> = {
    replyUrl: (index) => fill(choose(book.replyUrl, n, 120 + index), values),
    ask: (index) =>
      topical
        ? fill(choose(book.asks, n, 120 + index), values)
        : choose(book.vagueAsks, n, 120 + index),
    ack: (index) => choose(book.acks, n, 120 + index),
    followUp: (index) => choose(book.followUps, n, 120 + index),
    thanks: (index) => choose(book.thanks, n, 120 + index),
  };
  const replies = replyKinds(shape).map(
    (kind, index): Message => ({
      by: kind === "ack" || kind === "replyUrl"
        ? "author"
        : "reviewer",
      text: replyText[kind](index),
    })
  );
  return { root, replies };
};

const sampleTitle = (plan: Plan, book: PhraseBook, always: boolean) =>
  always || plan.n % 5 < 2 ? pick(plan, book.fileTitles, 118) : undefined;
