import {
  type DraftStatus,
  gapTokenIds,
  type ThreadDraftSummary,
} from "@avazal/schema/mail-ai";

const GAP_TOKEN = /\{\{gap:(\d+)\}\}/g;
const WHITESPACE = /\s+/g;

const fillGaps = (body: string, values: Readonly<Record<string, string>>) =>
  body.replace(GAP_TOKEN, (token, id: string) => values[id] ?? token);

const unfilledGaps = (body: string) => new Set(gapTokenIds(body)).size;

const normalize = (text: string) => text.replace(WHITESPACE, " ").trim();
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;
const escapeRegex = (text: string) => text.replace(REGEX_SPECIAL, "\\$&");

export const sentAsSuggested = (
  draftBody: string,
  gapValues: Readonly<Record<string, string>>,
  sentBody: string
) => {
  const pattern = normalize(fillGaps(draftBody, gapValues))
    .split(GAP_TOKEN)
    .map((part, index) => (index % 2 === 1 ? "[\\s\\S]+?" : escapeRegex(part)))
    .join("");
  return new RegExp(`^${pattern}$`).test(normalize(sentBody));
};

const currentBody = (status: DraftStatus, editedBody: string | null) =>
  status._tag === "Ready" || status._tag === "Stale"
    ? (editedBody ?? status.draft.body)
    : null;

export const draftSummary = (
  id: ThreadDraftSummary["id"],
  status: DraftStatus,
  editedBody: string | null
): ThreadDraftSummary | undefined => {
  if (status._tag === "Sent" || status._tag === "Discarded") {
    return;
  }
  const body = currentBody(status, editedBody);
  return {
    id,
    status: status._tag,
    gaps: body === null ? 0 : unfilledGaps(body),
  };
};
