import { ago, weekStamp } from "@avazal/ui/lib/time/time-label";
import { isMember } from "@/components/shared/shared-access";
import type { SharedDocObject } from "@/components/shared/shared-api";

export const docMeta = (doc: SharedDocObject, now: Date) => [
  doc.authorName,
  ...(doc.editedAt === null ? [] : [`Edited ${ago(doc.editedAt, now)}`]),
  ...(isMember(doc.viewer)
    ? []
    : [`Snapshot from ${weekStamp(doc.snapshotAt, now)}`]),
];
