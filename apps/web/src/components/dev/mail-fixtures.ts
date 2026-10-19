import type { InboxMailbox, InboxPage } from "@avazal/schema/mail";
import type {
  SenderOverride,
  Tab,
  TabCounts,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
import { ACCOUNT_ID } from "@/components/dev/mail-fixture-builders";
import {
  OTHER,
  UPDATES,
  WAITING,
} from "@/components/dev/mail-fixtures-elsewhere";
import { NEEDS_REPLY } from "@/components/dev/mail-fixtures-needs-reply";
import type { InboxState, ThreadState } from "@/mail/mail-state";

export const FIXTURE_STATES = [
  "default",
  "empty",
  "disconnected",
  "reconnect",
  "loading",
  "error",
  "thread-loading",
  "thread-error",
  "thread-missing",
] as const;
export type FixtureState = (typeof FIXTURE_STATES)[number];

export type FixtureOverrides = Readonly<
  Record<string, SenderOverride | null | undefined>
>;

const DETAILS: readonly ThreadDetail[] = [
  ...NEEDS_REPLY,
  ...WAITING,
  ...UPDATES,
  ...OTHER,
];

const mailbox = (status: string): InboxMailbox => ({
  id: ACCOUNT_ID,
  email: "charlie@avazal.com",
  status,
  statusReason: null,
});

const withOverride = (
  detail: ThreadDetail,
  overrides: FixtureOverrides
): ThreadDetail => {
  const override = overrides[detail.sender.email];
  if (override === undefined) {
    return detail;
  }
  const tab = override?._tag === "Move" ? override.tab : detail.thread.tab;
  return {
    ...detail,
    thread: { ...detail.thread, tab },
    sender: { ...detail.sender, override },
  };
};

const listed = (overrides: FixtureOverrides) =>
  DETAILS.map((detail) => withOverride(detail, overrides)).filter(
    (detail) => detail.sender.override?._tag !== "SkipInbox"
  );

const countsOf = (details: readonly ThreadDetail[]): TabCounts => {
  const count = (tab: Tab) =>
    details.filter((detail) => detail.thread.tab === tab).length;
  return {
    needs_reply: count("needs_reply"),
    waiting: count("waiting"),
    updates: count("updates"),
    other: count("other"),
  };
};

const pageFor = (
  tab: Tab,
  details: readonly ThreadDetail[],
  mailboxes: readonly InboxMailbox[]
): InboxPage => ({
  mailboxes,
  threads: details
    .filter((detail) => detail.thread.tab === tab)
    .map((detail) => detail.thread),
  counts: countsOf(details),
});

export const fixtureInbox = (
  state: FixtureState,
  tab: Tab,
  overrides: FixtureOverrides
): InboxState => {
  switch (state) {
    case "loading":
      return { status: "loading" };
    case "error":
      return { status: "error" };
    case "empty":
      return { status: "ready", page: pageFor(tab, [], [mailbox("Live")]) };
    case "disconnected":
      return { status: "ready", page: pageFor(tab, [], []) };
    case "reconnect":
      return {
        status: "ready",
        page: pageFor(tab, listed(overrides), [mailbox("ReauthRequired")]),
      };
    default:
      return {
        status: "ready",
        page: pageFor(tab, listed(overrides), [mailbox("Live")]),
      };
  }
};

export const fixtureThread = (
  state: FixtureState,
  threadId: string | null,
  overrides: FixtureOverrides
): ThreadState => {
  if (threadId === null) {
    return { status: "closed" };
  }
  const detail = DETAILS.find((candidate) => candidate.thread.id === threadId);
  if (state === "thread-loading") {
    return { status: "loading" };
  }
  if (state === "thread-error") {
    return { status: "error" };
  }
  if (state === "thread-missing" || !detail) {
    return { status: "missing" };
  }
  return { status: "ready", detail: withOverride(detail, overrides) };
};
