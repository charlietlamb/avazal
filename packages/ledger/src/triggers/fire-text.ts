import type { PromptRef } from "@avazal/triggers/schema/prompt";
import { eventFor } from "./catalogue";
import type { Ticket } from "./decide";

export interface FireFacts {
  readonly cause: string;
  readonly link?: { readonly url: string; readonly label: string } | undefined;
  readonly note: string;
  readonly refs?: readonly PromptRef[] | undefined;
  readonly repo?: string;
  readonly tickets: readonly Pick<Ticket, "key" | "title">[];
  readonly toOwner: boolean;
}

export const escapeMrkdwn = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const linked = (note: string, refs: readonly PromptRef[]) => {
  const { text, at } = refs.reduce(
    (done, ref) => ({
      text: `${done.text}${escapeMrkdwn(note.slice(done.at, ref.start))}<#${ref.id}>`,
      at: ref.end,
    }),
    { text: "", at: 0 }
  );
  return `${text}${escapeMrkdwn(note.slice(at))}`;
};

const stageOf = (cause: string) => cause.slice(cause.indexOf(".") + 1);

const ticketLine = ({ key, title }: Pick<Ticket, "key" | "title">) =>
  title === key || title.trim() === ""
    ? `*${escapeMrkdwn(key)}*`
    : `*${escapeMrkdwn(key)}* ${escapeMrkdwn(title.trim())}`;

export const fireText = ({
  cause,
  link,
  note,
  refs = [],
  repo,
  tickets,
  toOwner,
}: FireFacts) => {
  const live = `is live in ${stageOf(cause)}.`;
  const event = eventFor(cause);
  const deployHeads =
    tickets.length === 0
      ? [`${toOwner ? "Your" : "A"} chain ${live}`]
      : tickets.map((ticket) => `${ticketLine(ticket)} ${live}`);
  const heads =
    event !== undefined && event.family !== "deployments"
      ? [escapeMrkdwn(event.label)]
      : deployHeads;
  const quoted = linked(note, refs)
    .trim()
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => `> ${line}`);
  const footer = [
    ...(repo === undefined ? [] : [escapeMrkdwn(repo)]),
    ...(link === undefined ? [] : [`<${link.url}|${link.label}>`]),
  ].join(" · ");
  return [...heads, ...quoted, ...(footer === "" ? [] : [footer])].join("\n");
};
