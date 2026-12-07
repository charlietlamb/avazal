import { Effect } from "effect";
import { mention } from "../harness/slack-steps";
import { edgeStories } from "./edge-stories";
import {
  all,
  type LinkingStory,
  P,
  pr,
  T,
  thread,
  ticket,
} from "./story-steps";

const GLOBEX_THREAD =
  "Globex says their CSV export is missing rows again, see ENG-409";
const PAGING_THREAD =
  "the export paging cursor overflows past 2^31 on huge workspaces";
const UMBRELLA_THREAD =
  "Umbrella's dashboard is blank for everyone since this morning";
const TOPIC_THREAD =
  "Acme webhooks are still retrying forever, ENG-412 is not fixed";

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
  ...edgeStories,
];
