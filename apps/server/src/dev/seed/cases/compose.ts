import { MAIL_SUBJECTS } from "@avazal/chat-fixtures/mail-scenarios";
import { ana, sam } from "../people";
import type { SeedCompose } from "../seed-case";

export const COMPOSE: readonly SeedCompose[] = [
  {
    to: [sam],
    subject: "Northwind partner call",
    body: "Hey Sam, the Northwind partners want to meet Wednesday or Thursday afternoon. They have questions on the data pipeline, mainly retention and where data lives.\n\nCan you make either",
  },
  {
    to: [ana],
    subject: MAIL_SUBJECTS.hiringPlan,
    body: "Hi Ana, sharing where we've landed on Q1 hiring before the board meeting.",
  },
];
