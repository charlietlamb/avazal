import {
  ChangeRequestId,
  type ChangeRequestStarted,
} from "@avazal/schema/change-requests";
import { Schema } from "effect";
import { useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";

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

const NONE: readonly RecentChangeRequest[] = [];

const recent = storedStore(
  STORAGE_KEY,
  Schema.Array(RecentChangeRequest),
  NONE
);

export const titleOf = (prompt: string) => {
  const line = prompt.trim().split("\n")[0] ?? "";
  return line.length > TITLE_LENGTH
    ? `${line.slice(0, TITLE_LENGTH - 1)}…`
    : line;
};

export const withRecent = (
  list: readonly RecentChangeRequest[],
  added: RecentChangeRequest
) => [added, ...list.filter(({ id }) => id !== added.id)].slice(0, KEPT);

export const rememberChangeRequest = (
  started: ChangeRequestStarted,
  prompt: string,
  createdAt: Date
) =>
  recent.set(
    withRecent(recent.get(), {
      ...started,
      title: titleOf(prompt),
      createdAt,
    })
  );

export const useRecentChangeRequests = () => useStore(recent);
