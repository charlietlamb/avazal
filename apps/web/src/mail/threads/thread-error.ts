import type { AppError } from "@/errors/app-error";
import { type ErrorAction, inlineErrorCopy } from "@/errors/error-copy";

export interface ThreadErrorCopy {
  readonly action: ErrorAction;
  readonly description: string;
  readonly title: string;
}

const UPSTREAM_SILENT =
  "Gmail didn't respond. Check your connection and try again.";
const OFFLINE = "Can't reach Avazal. Check your connection and try again.";

const describe = (error: AppError) => {
  switch (error._tag) {
    case "ServerUnreachable":
    case "ServerError":
      return UPSTREAM_SILENT;
    case "Network":
      return OFFLINE;
    default:
      return `${inlineErrorCopy(error).title}.`;
  }
};

export const threadErrorCopy = (error: AppError): ThreadErrorCopy => ({
  action: inlineErrorCopy(error).action,
  description: describe(error),
  title: "Couldn't load this thread",
});

export const gmailSearchUrl = (account: string | null, subject: string) => {
  const query = subject.trim() ? `subject:"${subject.trim()}"` : "in:anywhere";
  const user =
    account === null ? "" : `?authuser=${encodeURIComponent(account)}`;
  return `https://mail.google.com/mail/${user}#search/${encodeURIComponent(query)}`;
};
