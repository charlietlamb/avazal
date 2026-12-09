import type { ServerOutput } from "@/ledger/api/contract/server-operations";

export interface MockFixture {
  readonly bulk?: boolean;
  readonly cleared?: string;
  readonly delay?: Readonly<Record<string, number>>;
  readonly events?: readonly string[];
  readonly eventText?: Readonly<Record<string, string>>;
  readonly extreme?: boolean;
  readonly fail?: readonly string[];
  readonly gmailTriggerMailbox?: NonNullable<
    ServerOutput<"triggers.events">["gmailMailbox"]
  >;
  readonly inboxItems?: ServerOutput<"inbox.list">["items"];
  readonly member?: boolean;
  readonly recordedTriggerChannels?: ServerOutput<"triggers.recordedChannels">["items"];
  readonly savedGmailTrigger?: NonNullable<
    ServerOutput<"triggers.events">["gmailMailbox"]
  >;
  readonly slackConnected?: boolean;
  readonly slackTriggers?: boolean;
  readonly suggestions?: readonly string[];
  readonly waiting?: boolean;
}

declare global {
  interface Window {
    __LEDGER_FIXTURE__?: MockFixture;
  }
}

export const readFixture = (): MockFixture =>
  typeof window === "undefined" ? {} : (window.__LEDGER_FIXTURE__ ?? {});
