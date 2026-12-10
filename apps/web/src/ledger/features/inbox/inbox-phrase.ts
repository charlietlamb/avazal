import { subjectLabel } from "@avazal/ledger/schema/subject-label";
import type { InboxItem, InboxView } from "@/ledger/queries/compose-inbox";

type Cause = NonNullable<InboxItem["cause"]>;

const CHANNEL_HASH = /^#/;

export const firstName = (name: string) => name.split(" ")[0] ?? name;

export const placeLabel = ({ place }: Pick<InboxItem, "place">) => {
  if (CHANNEL_HASH.test(place.name)) {
    return place.name.replace(CHANNEL_HASH, "# ");
  }
  const label = subjectLabel(place.name);
  return place.source === "github" ? (label.split("/").at(-1) ?? label) : label;
};

const PULL = /\/pull\/(\d+)$/;

const numberOf = (cause: InboxItem["cause"]) => {
  if (cause?._tag === "finished" && cause.pr !== undefined) {
    return cause.pr;
  }
  const number =
    cause !== undefined && "event" in cause
      ? PULL.exec(cause.event.subject)?.[1]
      : undefined;
  return number === undefined ? undefined : Number(number);
};

const refOf = ({ cause, chain }: InboxItem) => {
  const number = numberOf(cause);
  return number === undefined ? (chain?.key ?? "it") : `#${number}`;
};

const NEWS = {
  live: (ref: string) => `${ref} is live`,
  rollingOut: (ref: string) => `${ref} fixed, rolling out`,
  wontShip: (_ref: string, key: string) => `${key} won't ship`,
} as const;

const causePhrases = (view: InboxView, cause: Cause, asker: string): string => {
  const { item } = view;
  const key = item.chain?.key ?? "the chain";
  switch (cause._tag) {
    case "asked": {
      switch (item.action) {
        case "blocking":
          return item.kind === "decide"
            ? `${asker} is blocked on your review`
            : `${asker} is blocked on your reply`;
        case "changesRequested":
          return `${asker} requested changes on ${refOf(item)}`;
        case "openPr":
          return `${refOf(item)} is open`;
        case "urgentIssue":
          return "Urgent · Assigned to you";
        case "inProgressIssue":
          return "In progress · Assigned to you";
        default:
          break;
      }
      return item.kind === "decide"
        ? `${asker} asked you to review ${refOf(item)}`
        : `${asker} asked you`;
    }
    case "finished": {
      const news = NEWS[cause.news](refOf(item), key);
      if (item.stage === "done") {
        return cause.news === "wontShip" ? news : `${key} shipped`;
      }
      return `${news}, tell ${asker}`;
    }
    case "reopened":
      return `${key} reopened, tell ${asker}`;
    case "unlinked":
      return `No longer linked to ${cause.from.key}`;
    case "resolved":
      return cause.by === "withdrawn"
        ? `${asker} withdrew`
        : `${firstName(view.cause?.name ?? "You")} answered`;
    default:
      return asker;
  }
};

export const causePhrase = (view: InboxView): string => {
  const { item } = view;
  const asker = firstName(view.asker.name);
  if (item.stage === "waiting") {
    return item.chain ? `Waiting on ${item.chain.key}` : "Waiting";
  }
  return item.cause === undefined
    ? `${asker} asked you`
    : causePhrases(view, item.cause, asker);
};

export const clearedPhrase = (view: InboxView): string => {
  const { item } = view;
  const { cause } = item;
  if (cause?._tag !== "resolved" && cause?._tag !== "finished") {
    return causePhrase(view);
  }
  switch (cause.event.type) {
    case "github.pull_request.merged":
      return `${refOf(item)} merged`;
    case "github.pull_request.closed":
      return `${refOf(item)} closed`;
    case "github.pull_request.review_requested":
      return item.reason === "pr" ? "Review re-requested" : causePhrase(view);
    case "linear.issue.assigned":
      return item.reason === "issue" ? "Reassigned" : causePhrase(view);
    case "github.pull_request.review_request_removed":
      return "Review request removed";
    case "linear.issue.moved": {
      if (cause._tag !== "finished") {
        return causePhrase(view);
      }
      const issue = subjectLabel(cause.event.subject);
      return cause.news === "wontShip"
        ? NEWS.wontShip(issue, issue)
        : `${issue} done`;
    }
    default:
      if (cause._tag === "finished") {
        return causePhrase(view);
      }
      if (cause.by === "answered" && item.kind === "reply") {
        return `you replied in ${placeLabel(item)}`;
      }
      if (cause.by === "teammate" && !view.cause?.name) {
        return "a teammate answered";
      }
      return causePhrase(view);
  }
};

export const rowPhrase = (view: InboxView): string => {
  const { item } = view;
  const asked =
    item.stage === "needsYou" &&
    (item.cause === undefined || item.cause._tag === "asked");
  const phrase = causePhrase(view);
  return asked &&
    item.action !== "urgentIssue" &&
    item.action !== "inProgressIssue"
    ? `${phrase} in ${placeLabel(item)}`
    : phrase;
};

export const exitLine = (view: InboxView): string => {
  const { item } = view;
  const place = placeLabel(item);
  const key = item.chain?.key ?? "the chain";
  switch (item.exit) {
    case "replyOrShip":
      return `Leaves your inbox when you reply in ${place} or ${key} ships`;
    case "reply":
      return `Leaves your inbox when you reply in ${place}`;
    case "tell":
      return `Leaves your inbox when you tell ${firstName(view.asker.name)} in ${place}`;
    case "comesBack":
      return `Comes back when ${key} ships`;
    case "review":
      if (item.action === "changesRequested") {
        return "Leaves your inbox when you re-request review or the PR closes";
      }
      if (item.action === "openPr") {
        return "Leaves your inbox when the PR merges or closes";
      }
      if (item.reason === "issue") {
        return "Leaves your inbox when the issue closes or is reassigned";
      }
      return `Leaves your inbox when you review ${refOf(item)}`;
    default:
      return `Cleared · ${clearedPhrase(view)}`;
  }
};
