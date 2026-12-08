export interface MockFixture {
  readonly bulk?: boolean;
  readonly delay?: Readonly<Record<string, number>>;
  readonly events?: readonly string[];
  readonly eventText?: Readonly<Record<string, string>>;
  readonly extreme?: boolean;
  readonly fail?: readonly string[];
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
