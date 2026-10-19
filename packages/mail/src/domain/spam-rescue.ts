export const RESCUE_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

export interface SpamMessage {
  readonly labels: readonly string[];
  readonly receivedAt: Date;
  readonly sender: string;
}

export interface RescueAccount {
  readonly contacts: ReadonlySet<string>;
  readonly now: Date;
}

export const rescueCandidate = (message: SpamMessage, account: RescueAccount) =>
  message.labels.includes("SPAM") &&
  account.now.getTime() - message.receivedAt.getTime() <=
    RESCUE_WINDOW_DAYS * DAY_MS &&
  account.contacts.has(message.sender.toLowerCase());
