import { Effect, Option } from "effect";
import type { EventData } from "../schema/envelope";
import { openBody } from "./event-body";
import type { StatusRow } from "./work-status-repository";

const DETAIL_KEYS = ["environment", "state", "branch"] as const;
const MAX_DETAIL = 200;

const detailOf = (data: EventData | undefined) => {
  const value = DETAIL_KEYS.map((key) => data?.[key]).find(
    (candidate): candidate is string =>
      typeof candidate === "string" && candidate !== ""
  );
  return value?.slice(0, MAX_DETAIL);
};

export const statusOf = (
  orgId: string,
  {
    status_id: id,
    status_type: type,
    status_body: body,
    status_at: at,
  }: StatusRow
) => {
  if (
    id === undefined ||
    type === undefined ||
    body === undefined ||
    at === undefined
  ) {
    return Effect.succeed(undefined);
  }
  return Effect.map(openBody(orgId, id, body), (opened) =>
    Option.match(opened, {
      onNone: () => undefined,
      onSome: ({ title, data }) => {
        const detail = detailOf(data);
        return {
          type,
          title,
          at: at.toISOString(),
          ...(detail === undefined ? {} : { detail }),
        };
      },
    })
  );
};
