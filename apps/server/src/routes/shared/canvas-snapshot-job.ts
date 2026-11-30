import type { JobQueueShape } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import { makeEnqueuer } from "@avazal/jobs/enqueuer";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Duration, Schema } from "effect";

export const CanvasSnapshotJob = Schema.TaggedStruct("SnapshotCanvas", {
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
});
export type CanvasSnapshotJob = typeof CanvasSnapshotJob.Type;

const CANVAS_SNAPSHOT_WINDOW = Duration.seconds(10);

const encode = Schema.encodeSync(Schema.parseJson(CanvasSnapshotJob));

export const canvasSnapshotGroupOf = ({
  workspaceId,
  fileId,
}: CanvasSnapshotJob) => `canvas:${workspaceId}:${fileId}`;

export const canvasSnapshotEnqueuer = (queue: JobQueueShape) =>
  makeEnqueuer(queue, {
    annotations: ({ workspaceId, fileId }) => ({ workspaceId, fileId }),
    deduplicationId: (job, nowMillis) =>
      dedupHash(
        `${canvasSnapshotGroupOf(job)}:${Math.floor(
          nowMillis / Duration.toMillis(CANVAS_SNAPSHOT_WINDOW)
        )}`
      ),
    encode,
    groupOf: canvasSnapshotGroupOf,
    span: "CanvasSnapshots.enqueue",
  });
