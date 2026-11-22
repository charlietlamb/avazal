import { app, by, id } from "@avazal/fixtures/chat-board-builders";
import {
  BILLING_APP,
  COMPANIES,
  COMPANY,
  MEMBERS,
} from "@avazal/fixtures/story";
import type { MessageAuthor } from "@avazal/schema/chat/messages/message";

export type PersonKey = keyof typeof MEMBERS;
type AppKey = "billing" | "github" | "datadog";
export type AuthorKey = PersonKey | AppKey;

const BILLING = app("A0AUTUMNBILL", BILLING_APP, {
  iconUrl: COMPANY.logo,
  memberId: id("U0AUTUMNBILL"),
});
const GITHUB = app("A0GITHUB", "GitHub", {
  iconUrl: COMPANIES.github.logo,
  memberId: id("U0GITHUB"),
});
const DATADOG = app("A0DATADOG", "Datadog", {
  iconUrl: COMPANIES.datadog.logo,
  memberId: id("U0DATADOG"),
});

const PERSON_AUTHORS = Object.fromEntries(
  Object.entries(MEMBERS).map(([key, memberId]) => [key, by(memberId)])
) as Record<PersonKey, MessageAuthor>;

export const AUTHORS: Record<AuthorKey, MessageAuthor> = {
  ...PERSON_AUTHORS,
  billing: BILLING,
  github: GITHUB,
  datadog: DATADOG,
};
