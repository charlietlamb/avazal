import type { SlackImportStatus } from "@avazal/schema/desktop/desktop";
import { Option } from "effect";
import type {
  ImportApiError,
  ImportRejected,
} from "../import/import-api-errors";
import type { SlackWebError } from "./slack-errors";

const UNAUTHORIZED_STATUS = 401;

export type SyncError = SlackWebError | ImportApiError | ImportRejected;

export type ImportStatus = Exclude<SlackImportStatus, "off">;

export const syncErrorReason = (error: SyncError) => {
  switch (error._tag) {
    case "SlackSignedOut":
      return "signed_out";
    case "SlackAuthExpired":
      return "auth";
    case "SlackRateLimited":
      return "ratelimited";
    case "ImportApiFailed":
      return `api_${error.status}`;
    case "ImportApiMalformed":
      return "api_malformed";
    case "ImportRejected":
      return "rejected";
    default:
      return error.error;
  }
};

export const syncErrorStatus = (
  error: SyncError
): Option.Option<ImportStatus> =>
  error._tag === "SlackSignedOut" || error._tag === "SlackAuthExpired"
    ? Option.some("signed_out")
    : Option.none();

export const apiSignedOut = (error: SyncError) =>
  error._tag === "ImportApiFailed" && error.status === UNAUTHORIZED_STATUS;
