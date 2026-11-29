import type { Notice } from "../../chat/notices/notice";
import type { PauseReason, Trigger } from "./trigger";

export const PAUSE_LABEL: Readonly<Record<PauseReason, string>> = {
  daily_limit: "Until midnight",
  key_broken: "Key revoked",
  no_credits: "No credits",
};

export const pauseNotices = (
  triggers: readonly Trigger[],
  viewerId: string
): readonly Notice[] =>
  triggers.flatMap(({ id, name, ownerId, paused }) =>
    paused === null || ownerId !== viewerId
      ? []
      : [
          {
            id: `trigger:${id}:paused:${paused.since.getTime()}`,
            reason: "agent",
            delivery: "native",
            inApp: true,
            at: paused.since,
            title: `${name} paused`,
            body: PAUSE_LABEL[paused.reason],
            path: `/settings/triggers?trigger=${id}`,
            place: null,
          },
        ]
  );
