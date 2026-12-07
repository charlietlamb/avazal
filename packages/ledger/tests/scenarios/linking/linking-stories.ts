import { Effect } from "effect";
import { openPull } from "../harness/github-steps";
import { createIssue } from "../harness/linear-steps";
import { edit, erase, mention, type Say, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import {
  type Issue,
  issues,
  type Pull,
  pulls,
  REPO,
  type Who,
} from "../org/cast";

type Subjects = Record<string, string>;

export interface LinkingStory {
  readonly absent?: readonly (readonly [string, string])[];
  readonly groups: readonly (readonly string[])[];
  readonly name: string;
  readonly play: (org: Org) => Effect.Effect<Subjects>;
}

const T = (issue: Issue) => issues[issue].title;
const P = (pull: Pull) => pulls[pull].title;
const url = (pull: Pull) =>
  `https://github.com/${REPO}/pull/${pulls[pull].number}`;

const ticket = (org: Org, issue: Issue, day = 1) =>
  Effect.as(createIssue(org, issue, "charlie", "maya", { day }), {
    [T(issue)]: `linear:${issues[issue].key}`,
  });

const pr = (org: Org, pull: Pull, body: string, day = 2, branch?: string) =>
  Effect.as(openPull(org, pull, "maya", body, { day }, branch), {
    [P(pull)]: `github:${REPO}/pull/${pulls[pull].number}`,
  });

const thread = (
  org: Org,
  channel: Say["in"],
  lines: readonly (readonly [Who, string])[],
  day = 3
) =>
  Effect.gen(function* () {
    const [[who, text], ...replies] = lines as [
      [Who, string],
      ...[Who, string][],
    ];
    const root = yield* say(org, who, text, {
      in: channel,
      at: { day, hour: 9 },
    });
    yield* Effect.forEach(replies, ([by, reply], index) =>
      say(org, by, reply, {
        in: channel,
        at: { day, hour: 9, minute: 5 + index },
        thread: root,
      })
    );
    return { root, subjects: { [text]: root.subject } };
  });

const all = (...parts: readonly Effect.Effect<Subjects>[]) =>
  Effect.map(
    Effect.all(parts),
    (found) => Object.assign({}, ...found) as Subjects
  );

const GLOBEX_THREAD =
  "Globex says their CSV export is missing rows again, see ENG-409";
const PAGING_THREAD =
  "the export paging cursor overflows past 2^31 on huge workspaces";
const UMBRELLA_THREAD =
  "Umbrella's dashboard is blank for everyone since this morning";
const TOPIC_THREAD =
  "Acme webhooks are still retrying forever, ENG-412 is not fixed";
const EDITED_THREAD = "Looks like ENG-418 again for Initech";
const EDITED_TEXT = "Initech invoice totals are a cent off again";
const DELETED_THREAD = "the deploy this morning went fine";
const PASSING_THREAD =
  "lunch order is in, also unrelated but the docs site is slow";

export const linkingStories: readonly LinkingStory[] = [
  {
    name: "a PR that names its ticket in the body",
    groups: [[T("globex"), P("exportFix")]],
    play: (org) =>
      all(
        ticket(org, "globex"),
        pr(org, "exportFix", "Fixes ENG-409. Pages through every row.")
      ),
  },
  {
    name: "a PR whose branch alone names its ticket",
    groups: [[T("acme"), P("retries")]],
    play: (org) =>
      all(
        ticket(org, "acme"),
        pr(
          org,
          "retries",
          "Caps the backoff at five minutes.",
          2,
          "maya/eng-412-cap-backoff"
        )
      ),
  },
  {
    name: "a thread names the key only in its parent",
    groups: [[T("globex"), P("exportFix"), GLOBEX_THREAD]],
    play: (org) =>
      all(
        ticket(org, "globex"),
        pr(org, "exportFix", "Fixes ENG-409. Pages through every row."),
        Effect.map(
          thread(org, "support", [
            ["ines", GLOBEX_THREAD],
            ["dan", "I can reproduce it with their 12k row file"],
            ["maya", `${mention("dan")} the export stops after the first page`],
          ]),
          ({ subjects }) => subjects
        )
      ),
  },
  {
    name: "two chains with similar titles and a key-free thread",
    groups: [
      [T("globex"), P("exportFix")],
      [T("paging"), P("pagingFix"), PAGING_THREAD],
    ],
    play: (org) =>
      all(
        ticket(org, "globex"),
        ticket(org, "paging"),
        pr(org, "exportFix", "Fixes ENG-409. Pages through every row."),
        pr(org, "pagingFix", "Fixes ENG-421. Uses a 64-bit cursor."),
        Effect.map(
          thread(org, "eng", [
            ["dan", PAGING_THREAD],
            ["priya", "the cursor is an int32 in the paging query"],
          ]),
          ({ subjects }) => subjects
        )
      ),
  },
  {
    name: "a PR that fixes two tickets",
    groups: [
      [T("hooli"), P("dedupe")],
      [T("initech"), P("dedupe")],
    ],
    play: (org) =>
      all(
        ticket(org, "hooli"),
        ticket(org, "initech"),
        pr(
          org,
          "dedupe",
          "Fixes ENG-424 and fixes ENG-427 while I was in there."
        )
      ),
  },
  {
    name: "a thread reply that changes topic",
    groups: [
      [T("acme"), TOPIC_THREAD],
      [T("hooli"), TOPIC_THREAD],
    ],
    play: (org) =>
      all(
        ticket(org, "acme"),
        ticket(org, "hooli"),
        Effect.map(
          thread(org, "support", [
            ["ines", TOPIC_THREAD],
            [
              "dan",
              "Separate thing: Hooli calendar sync is duplicating events again, ENG-424",
            ],
          ]),
          ({ subjects }) => subjects
        )
      ),
  },
  {
    name: "shared words, different work",
    groups: [[T("umbrella"), UMBRELLA_THREAD], [T("globex")]],
    play: (org) =>
      all(
        ticket(org, "umbrella"),
        ticket(org, "globex"),
        Effect.map(
          thread(org, "support", [
            ["ines", UMBRELLA_THREAD],
            [
              "dan",
              "the dashboard export button works, the page itself is blank",
            ],
          ]),
          ({ subjects }) => subjects
        )
      ),
  },
  {
    name: "an edit removes the only reference",
    groups: [[T("northwind")], [T("initech"), EDITED_THREAD, EDITED_TEXT]],
    absent: [[EDITED_THREAD, T("northwind")]],
    play: (org) =>
      Effect.gen(function* () {
        const found = yield* all(
          ticket(org, "northwind"),
          ticket(org, "initech")
        );
        const { root, subjects } = yield* thread(org, "support", [
          ["ines", EDITED_THREAD],
        ]);
        yield* org.transport.settle;
        yield* edit(org, root, EDITED_TEXT, {
          in: "support",
          at: { day: 3, hour: 10 },
        });
        return { ...found, ...subjects };
      }),
  },
  {
    name: "a deleted reply took the only reference",
    groups: [[P("retries")], [DELETED_THREAD]],
    absent: [[DELETED_THREAD, P("retries")]],
    play: (org) =>
      Effect.gen(function* () {
        const found = yield* pr(
          org,
          "retries",
          "Caps the backoff at five minutes."
        );
        const { root, subjects } = yield* thread(org, "eng", [
          ["priya", DELETED_THREAD],
        ]);
        const reply = yield* say(org, "dan", url("retries"), {
          in: "eng",
          at: { day: 3, hour: 9, minute: 2 },
          thread: root,
        });
        yield* org.transport.settle;
        yield* erase(org, reply, { in: "eng", at: { day: 3, hour: 10 } });
        return { ...found, ...subjects };
      }),
  },
  {
    name: "a URL pasted in passing",
    groups: [[P("rounding")], [PASSING_THREAD]],
    play: (org) =>
      all(
        pr(org, "rounding", "Rounds each invoice line before summing."),
        Effect.map(
          thread(org, "eng", [
            ["priya", PASSING_THREAD],
            ["dan", `ha, not as slow as CI on ${url("rounding")} was`],
          ]),
          ({ subjects }) => subjects
        )
      ),
  },
];
