import { describe, expect, test } from "bun:test";
import {
  openedSession,
  type ReadSession,
  readDelay,
  readDwellMs,
} from "@/mail/reader/read-marker";
import {
  INITIAL_UI,
  type MailUiAction,
  reduceUi,
} from "@/mail/state/mail-ui-state";

const DWELL = 800;

const sessionAfter = (actions: readonly MailUiAction[]) =>
  actions.reduce(reduceUi, INITIAL_UI).reading;

const delayFor = (
  actions: readonly MailUiAction[],
  openThreadId: string | null,
  unread = true
) =>
  readDelay(openedSession(sessionAfter(actions), openThreadId), unread, DWELL);

interface Visit {
  readonly at: number;
  readonly intent: "explicit" | "skim";
  readonly threadId: string;
}

const markedWhileSkimming = (visits: readonly Visit[], leftAt: number) =>
  visits.flatMap((visit, index) => {
    const session: ReadSession = {
      threadId: visit.threadId,
      intent: visit.intent,
      held: false,
    };
    const delay = readDelay(session, true, DWELL);
    const until = visits[index + 1]?.at ?? leftAt;
    return delay !== null && visit.at + delay <= until ? [visit.threadId] : [];
  });

describe("readDwellMs", () => {
  test("uses the configured dwell and falls back to 800ms", () => {
    expect([undefined, "", "1000", "0", "soon", "-5"].map(readDwellMs)).toEqual(
      [800, 800, 1000, 0, 800, 800]
    );
  });
});

describe("readDelay", () => {
  test("Enter and clicks mark read at once, j/k and links wait for the dwell", () => {
    expect([
      delayFor([{ type: "opening", id: "a", intent: "explicit" }], "a"),
      delayFor([{ type: "opening", id: "a", intent: "skim" }], "a"),
      delayFor([], "a"),
      delayFor([{ type: "opening", id: "a", intent: "explicit" }], "b"),
    ]).toEqual([0, DWELL, DWELL, DWELL]);
  });

  test("nothing to mark when no thread is open or the thread is already read", () => {
    expect([
      delayFor([], null),
      delayFor([{ type: "opening", id: "a", intent: "explicit" }], "a", false),
    ]).toEqual([null, null]);
  });

  test("marking the open thread unread holds it unread until it is reopened", () => {
    const held: MailUiAction[] = [
      { type: "opening", id: "a", intent: "explicit" },
      { type: "holdUnread", id: "a" },
    ];
    expect([
      delayFor(held, "a"),
      delayFor(held, "b"),
      delayFor([...held, { type: "opening", id: null, intent: "skim" }], "a"),
      delayFor(
        [...held, { type: "opening", id: "a", intent: "explicit" }],
        "a"
      ),
    ]).toEqual([null, DWELL, DWELL, 0]);
  });

  test("skimming with j/k only marks the threads the reader stops on", () => {
    expect(
      markedWhileSkimming(
        [
          { threadId: "a", intent: "skim", at: 0 },
          { threadId: "b", intent: "skim", at: 150 },
          { threadId: "c", intent: "skim", at: 300 },
          { threadId: "d", intent: "skim", at: 450 },
          { threadId: "e", intent: "skim", at: 2000 },
          { threadId: "f", intent: "explicit", at: 2100 },
        ],
        2200
      )
    ).toEqual(["d", "f"]);
  });
});
