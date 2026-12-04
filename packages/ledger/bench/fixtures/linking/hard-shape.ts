import { MINUTE } from "../fixture-topics";
import type { Plan } from "./hard-plan";
import { choose, sample } from "./hard-sample";
import type { HardCategory } from "./hard-set";
import { HOT_ORG } from "./hard-world";

export type ThreadEvidence =
  | "root-url"
  | "reply-url"
  | "caption"
  | "ticket-key"
  | "none";
export type TicketEvidence =
  | "url"
  | "closing-word"
  | "key"
  | "branch"
  | "paraphrase";
export type SessionEvidence = "prUrl" | "branch" | "title-key";

interface Profile {
  readonly session?: readonly SessionEvidence[];
  readonly thread: readonly ThreadEvidence[];
  readonly ticket: readonly TicketEvidence[];
}

const profiles: Record<HardCategory, Profile> = {
  "explicit-url": {
    thread: ["root-url", "reply-url", "root-url"],
    ticket: ["url"],
  },
  "closing-key": {
    thread: ["ticket-key"],
    ticket: ["closing-word", "branch", "key", "closing-word"],
  },
  "caption-pr": { thread: ["caption"], ticket: ["closing-word", "branch"] },
  "paraphrase-ticket": { thread: ["root-url"], ticket: ["paraphrase"] },
  "long-thread": { thread: ["root-url"], ticket: ["closing-word"] },
  "agent-session": {
    thread: ["root-url"],
    ticket: ["closing-word"],
    session: ["prUrl", "branch", "title-key"],
  },
  "no-evidence": { thread: ["none"], ticket: ["closing-word"] },
};

export interface Times {
  readonly commit: number;
  readonly done: number;
  readonly merge: number;
  readonly pr: number;
  readonly replies: readonly number[];
  readonly review: number;
  readonly root: number;
  readonly session: number;
  readonly ticket: number;
}

export interface Shape {
  readonly commit: boolean;
  readonly done: boolean;
  readonly long: boolean;
  readonly merged: boolean;
  readonly replyCount: number;
  readonly review: boolean;
  readonly session?: SessionEvidence;
  readonly thread: ThreadEvidence;
  readonly ticket: TicketEvidence;
  readonly times: Times;
}

export const after = (base: number, minutes: number) => base + minutes * MINUTE;

const replyTimes = (
  n: number,
  root: number,
  count: number,
  long: boolean
): number[] => {
  const span = 2880 + sample(n, 52, 4320);
  if (long) {
    return Array.from({ length: count }, (_, k) =>
      k === 0
        ? after(root, 20 + sample(n, 53, 120))
        : after(root, Math.round((span * k) / (count - 1)))
    );
  }
  const gaps = Array.from(
    { length: count },
    (_, k) => 10 + sample(n, 54 + k, 230)
  );
  return gaps.map((_, k) =>
    after(
      root,
      gaps.slice(0, k + 1).reduce((total, gap) => total + gap, 0)
    )
  );
};

export const shapeOf = (plan: Plan): Shape => {
  const { n, category, start } = plan;
  const profile = profiles[category];
  const thread = choose(profile.thread, n, 40);
  const long = category === "long-thread";
  const replyCount = long
    ? 4 + sample(n, 41, 3)
    : Math.max(thread === "reply-url" ? 2 : 1, 1 + sample(n, 41, 6));
  const pr = after(start, 360 + sample(n, 50, 1440));
  const root =
    thread === "ticket-key"
      ? after(pr, -(60 + sample(n, 51, 240)))
      : after(pr, 10 + sample(n, 51, 170));
  const merge = long
    ? after(pr, 1200 + sample(n, 60, 1200))
    : after(pr, 840 + sample(n, 60, 2760));
  const merged = sample(n, 42, 100) < 90;
  const session = profile.session && choose(profile.session, n, 43);
  return {
    thread,
    long,
    replyCount,
    merged,
    done: merged && sample(n, 44, 100) < 92,
    review: sample(n, 45, 100) < 30,
    commit: plan.world.org === HOT_ORG && sample(n, 46, 100) < 18,
    ticket: choose(profile.ticket, n, 47),
    ...(session ? { session } : {}),
    times: {
      ticket: start,
      pr,
      root,
      merge,
      replies: replyTimes(n, root, replyCount, long),
      done: after(merge, 20 + sample(n, 61, 280)),
      review: after(pr, 30 + sample(n, 62, 300)),
      session:
        session === "prUrl"
          ? after(pr, 15 + sample(n, 63, 45))
          : after(pr, -(30 + sample(n, 63, 60))),
      commit: after(pr, -(10 + sample(n, 64, 50))),
    },
  };
};
