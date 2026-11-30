import type { SharedCard } from "@avazal/schema/shared/api";
import type { PendingEdit } from "@/components/shared/pending-edit";

export interface CardCopy {
  readonly body: string;
  readonly title: string;
}

const NOUNS = { list: "list", item: "item", run: "run", doc: "doc" } as const;

const THINGS = {
  list: "a todo list",
  item: "a todo",
  run: "an agent run",
  doc: "a doc",
} as const;

const nounOf = (card: SharedCard) => NOUNS[card.kind ?? "list"];

const sharedThing = (card: SharedCard) => THINGS[card.kind ?? "list"];

const placeOf = (card: SharedCard) => {
  if (card.source === undefined) {
    return "";
  }
  return card.source._tag === "Channel"
    ? ` from #${card.source.name}`
    : " from a private channel";
};

const atWorkspace = (card: SharedCard) =>
  card.workspaceName === undefined ? "" : ` at ${card.workspaceName}`;

export const cardCopy = (card: SharedCard): CardCopy => {
  const noun = nounOf(card);
  const sharer = card.sharerName;
  switch (card.state) {
    case "sign_in":
      return {
        title: `Sign in to open this ${noun}`,
        body: `${sharer ?? "Someone"} shared ${sharedThing(card)}${placeOf(card)}${atWorkspace(card)}.`,
      };
    case "denied":
      return {
        title: "You're not in this channel",
        body: `This ${noun} lives in a private channel${atWorkspace(card)}. Ask ${sharer ?? "someone in it"} to add you.`,
      };
    case "request":
      return {
        title: "Request access",
        body:
          sharer === undefined
            ? `This ${noun} was shared with you${atWorkspace(card)}.`
            : `${sharer}${atWorkspace(card)} shared this ${noun} with you.`,
      };
    case "pending":
      return {
        title: `This ${noun} is being prepared`,
        body: `${sharer ?? "Someone"} shared ${sharedThing(card)}${placeOf(card)}${atWorkspace(card)}. Avazal is copying it from Slack, and it opens here as soon as it's ready.`,
      };
    default:
      return {
        title: "This link no longer works",
        body: `Ask ${sharer ?? "whoever shared it"} for a new one.`,
      };
  }
};

const WHITESPACE = /\s+/;

export const messageLabel = (card: SharedCard) => {
  const [first = ""] = (card.sharerName ?? "").trim().split(WHITESPACE);
  return first === "" ? "Message in Slack" : `Message ${first}`;
};

const isTicked = (edit: PendingEdit) =>
  edit._tag === "Update" &&
  edit.update.value._tag === "Checkbox" &&
  edit.update.value.checked;

export const consentLine = (edit: PendingEdit) => {
  if (edit._tag === "Create") {
    return "Your edits save to Slack under your name. Slack asks once, then your new item is added.";
  }
  return isTicked(edit)
    ? "Your edits save to Slack under your name. Slack asks once, then the item is marked done."
    : "Your edits save to Slack under your name. Slack asks once, then your change is saved.";
};
