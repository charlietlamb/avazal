import { charlie } from "@avazal/fixtures/story";
import type { Duration } from "effect";
import type { Person, SeedMessage, SeedThread } from "../../seed-case";

export const NOTIFICATION = { "auto-submitted": "auto-generated" };

export const NEWSLETTER = {
  "list-unsubscribe": "<https://example.com/unsubscribe>",
  "list-id": "newsletter.example.com",
};

export interface Notice {
  readonly ago: Duration.DurationInput;
  readonly text: string;
  readonly unread?: boolean;
}

const notice = (from: Person, { ago, text, unread = false }: Notice) =>
  ({ from, to: [charlie], ago, text, unread }) satisfies SeedMessage;

export const notification = (
  from: Person,
  subject: string,
  notices: readonly Notice[],
  headers: Readonly<Record<string, string>> = NOTIFICATION
): SeedThread => ({
  subject,
  triage: "automated",
  headers,
  messages: notices.map((each) => notice(from, each)),
});
