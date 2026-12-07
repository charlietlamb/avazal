import type { Ticket } from "./decide";

export interface DmFacts {
  readonly cause: string;
  readonly chainUrl: string;
  readonly note: string;
  readonly repo?: string;
  readonly tickets: readonly Pick<Ticket, "key" | "title">[];
}

const escapeMrkdwn = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const stageOf = (cause: string) => cause.slice(cause.indexOf(".") + 1);

const ticketLine = ({ key, title }: Pick<Ticket, "key" | "title">) =>
  title === key || title.trim() === ""
    ? `*${escapeMrkdwn(key)}*`
    : `*${escapeMrkdwn(key)}* ${escapeMrkdwn(title.trim())}`;

export const dmText = ({ cause, chainUrl, note, repo, tickets }: DmFacts) => {
  const live = `is live in ${stageOf(cause)}.`;
  const heads =
    tickets.length === 0
      ? [`Your chain ${live}`]
      : tickets.map((ticket) => `${ticketLine(ticket)} ${live}`);
  const quoted = note
    .trim()
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => `> ${escapeMrkdwn(line)}`);
  const footer = [
    ...(repo === undefined ? [] : [escapeMrkdwn(repo)]),
    `<${chainUrl}|Open the chain>`,
  ].join(" · ");
  return [...heads, ...quoted, footer].join("\n");
};
