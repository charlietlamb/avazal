import {
  ChangeRequestId,
  type ChangeRequestStarted,
} from "@avazal/schema/change-requests";
import { Either, Schema } from "effect";
import {
  readStoredValue,
  storeValue,
  useStoredValue,
} from "@/lib/use-stored-value";

const STORAGE_KEY = "avazal.change-requests.recent";
const KEPT = 10;
const TITLE_LENGTH = 80;

export const RecentChangeRequest = Schema.Struct({
  id: ChangeRequestId,
  title: Schema.String,
  sessionUrl: Schema.String,
  createdAt: Schema.Date,
});
export type RecentChangeRequest = typeof RecentChangeRequest.Type;

const RecentList = Schema.parseJson(Schema.Array(RecentChangeRequest));
const decodeList = Schema.decodeUnknownEither(RecentList);
const encodeList = Schema.encodeSync(RecentList);

export const parseRecent = (
  stored: string | null
): readonly RecentChangeRequest[] =>
  stored === null ? [] : Either.getOrElse(decodeList(stored), () => []);

export const titleOf = (prompt: string) => {
  const line = prompt.trim().split("\n")[0] ?? "";
  return line.length > TITLE_LENGTH
    ? `${line.slice(0, TITLE_LENGTH - 1)}…`
    : line;
};

export const withRecent = (
  recent: readonly RecentChangeRequest[],
  added: RecentChangeRequest
) => [added, ...recent.filter(({ id }) => id !== added.id)].slice(0, KEPT);

export const rememberChangeRequest = (
  started: ChangeRequestStarted,
  prompt: string,
  createdAt: Date
) =>
  storeValue(
    STORAGE_KEY,
    encodeList(
      withRecent(parseRecent(readStoredValue(STORAGE_KEY)), {
        ...started,
        title: titleOf(prompt),
        createdAt,
      })
    )
  );

export const useRecentChangeRequests = () =>
  parseRecent(useStoredValue(STORAGE_KEY, null).value);
