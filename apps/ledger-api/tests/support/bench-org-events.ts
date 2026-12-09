const FIRST = [
  "Ana",
  "Ben",
  "Chloé",
  "Dev",
  "Emeka",
  "Fatima",
  "Gus",
  "Hana",
  "Ivan",
  "Jim",
  "Kofi",
  "Lena",
  "Mateo",
  "Nia",
  "Owen",
  "Priya",
  "Quinn",
  "Rosa",
  "Seán",
  "Tomás",
];
const LAST = ["Ahmed", "Brown", "Chen", "Díaz", "Evans", "Fischer", "Garcia"];
const AREAS = [
  "checkout",
  "billing",
  "search",
  "onboarding",
  "auth",
  "payments",
  "inbox",
  "sync",
  "export",
  "settings",
];
const PROBLEMS = [
  "timeout",
  "crash",
  "flaky test",
  "slow query",
  "race",
  "copy",
  "layout shift",
  "retry storm",
  "memory leak",
  "404",
];
const CHANNELS = ["C_ENG", "C_SUPPORT", "C_RELEASES", "C_RANDOM"];
const DAY_MS = 86_400_000;
const SPAN_DAYS = 90;
const THREAD_REPLIES = 8;
const CHATTER = 4;
const REPO = "acme/app";

export interface BenchEvent {
  readonly actor: string;
  readonly data: Record<string, unknown>;
  readonly occurredAt: string;
  readonly refs: readonly { readonly to: string; readonly rel: string }[];
  readonly subject: string;
  readonly text: string;
  readonly title: string;
  readonly type: string;
}

const pick = <A>(items: readonly A[], n: number) =>
  items[n % items.length] as A;

export const benchPeople = (count: number) =>
  Array.from({ length: count }, (_, n) => ({
    n,
    name: `${pick(FIRST, n)} ${pick(LAST, n * 3 + 1)}`,
    slack: `slack:user:T1:U${n}`,
    github: `github:user:dev${n}`,
    linear: `linear:user:u${n}`,
  }));

export type BenchPerson = ReturnType<typeof benchPeople>[number];

export const BENCH_QUERY = "checkout timeout";

const MIN_EVENTS_PER_WORK = 4 + THREAD_REPLIES + CHATTER;

const workEvents = (
  people: readonly BenchPerson[],
  w: number,
  start: number,
  step: number
): BenchEvent[] => {
  const owner = pick(people, w);
  const reviewer = pick(people, w * 7 + 3);
  const area = pick(AREAS, w);
  const problem = pick(PROBLEMS, Math.floor(w / AREAS.length));
  const ticket = `linear:ENG-${w + 1}`;
  const pr = `github:${REPO}/pull/${w + 1}`;
  const channel = pick(CHANNELS, w);
  const ts = `${Math.floor(start / 1000)}.${String(w).padStart(6, "0")}`;
  const thread = `slack:T1:${channel}:${ts}`;
  const title = `Fix ${problem} in ${area}`;
  const at = (k: number) => new Date(start + k * step).toISOString();
  const shipped = w % 4 !== 0;
  const said = (person: BenchPerson) => ({ actorName: person.name });
  const events: BenchEvent[] = [
    {
      type: "linear.issue.moved",
      subject: ticket,
      title: `ENG-${w + 1} ${title}`,
      actor: owner.linear,
      data: { state: "started", key: `ENG-${w + 1}` },
      text: `Customers report a ${problem} in ${area}. Reproduce, fix and add a regression test.`,
      refs: [],
      occurredAt: at(0),
    },
    {
      type: "github.pull_request.opened",
      subject: pr,
      title,
      actor: owner.github,
      data: { state: "open", repo: REPO, headRef: `eng-${w + 1}-${area}` },
      text: `Fixes ENG-${w + 1}. Guards the ${area} path against the ${problem} and adds a test.`,
      refs: [{ to: ticket, rel: "implements" }],
      occurredAt: at(1),
    },
    {
      type: "slack.message.posted",
      subject: thread,
      title: `Can someone review the ${area} ${problem} fix?`,
      actor: owner.slack,
      data: said(owner),
      text: `Can someone review the ${area} ${problem} fix? https://github.com/${REPO}/pull/${w + 1}`,
      refs: [{ to: pr, rel: "discusses" }],
      occurredAt: at(2),
    },
    ...Array.from({ length: THREAD_REPLIES }, (_, r) => {
      const person = r % 2 === 0 ? reviewer : owner;
      return {
        type: "slack.message.posted",
        subject: `${thread}:${r + 1}`,
        title: r % 2 === 0 ? `Looking at the ${area} change now` : "Thanks!",
        actor: person.slack,
        data: said(person),
        text: `Reply ${r + 1} on the ${area} ${problem} thread.`,
        refs: [{ to: thread, rel: "replies_to" }],
        occurredAt: at(3 + r),
      };
    }),
    ...Array.from({ length: CHATTER }, (_, c) => {
      const person = pick(people, w * 5 + c);
      return {
        type: "slack.message.posted",
        subject: `slack:T1:C_RANDOM:${ts}${c}`,
        title: `${pick(AREAS, w + c)} standup notes`,
        actor: person.slack,
        data: said(person),
        text: `Yesterday ${pick(AREAS, w + c)}, today ${pick(PROBLEMS, c)} follow-ups.`,
        refs: [],
        occurredAt: at(4 + c),
      };
    }),
  ];
  const finished: BenchEvent[] = shipped
    ? [
        {
          type: "github.pull_request.merged",
          subject: pr,
          title,
          actor: reviewer.github,
          data: { state: "merged", repo: REPO },
          text: `Merged ${title}.`,
          refs: [{ to: ticket, rel: "implements" }],
          occurredAt: at(12),
        },
        {
          type: "github.deployment.success",
          subject: `github:${REPO}/deployments/${w + 1}`,
          title: `Deployed ${REPO} to production`,
          actor: "github:bot:deployer[bot]",
          data: { environment: "production" },
          text: `Deployment of ${title}.`,
          refs: [{ to: pr, rel: "ships" }],
          occurredAt: at(13),
        },
        {
          type: "linear.issue.moved",
          subject: ticket,
          title: `ENG-${w + 1} ${title}`,
          actor: owner.linear,
          data: { state: "done", key: `ENG-${w + 1}` },
          text: "Shipped.",
          refs: [],
          occurredAt: at(14),
        },
      ]
    : [
        {
          type: "github.pull_request.review_requested",
          subject: pr,
          title,
          actor: owner.github,
          data: { state: "open", repo: REPO },
          text: `Review requested from ${reviewer.name}.`,
          refs: [{ to: ticket, rel: "implements" }],
          occurredAt: at(12),
        },
      ];
  return [...events, ...finished];
};

export function* benchEvents(
  total: number,
  now: number,
  people: readonly BenchPerson[]
) {
  const works = Math.ceil(total / MIN_EVENTS_PER_WORK);
  const first = now - SPAN_DAYS * DAY_MS;
  const gap = (SPAN_DAYS * DAY_MS) / works;
  let emitted = 0;
  for (let w = 0; emitted < total; w++) {
    for (const event of workEvents(people, w, first + w * gap, gap / 16)) {
      if (emitted === total) {
        return;
      }
      emitted += 1;
      yield event;
    }
  }
}
