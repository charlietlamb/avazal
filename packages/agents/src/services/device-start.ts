import { Database } from "@avazal/db/client";
import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import type { DeviceRunDraft } from "@avazal/schema/agents/devices";
import { LocalRunRefused } from "@avazal/schema/agents/devices-api";
import { AgentRejected } from "@avazal/schema/agents/runs/errors";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { makeBrandedId, makeId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { Effect, Option } from "effect";
import { RunReplies } from "../ports/run-replies";
import { Devices } from "../repositories/devices";
import { requesterOf } from "../repositories/requesters";
import { viewOf } from "../repositories/run-rows";
import { RunStore } from "../repositories/run-store";
import { makeDeviceAccess } from "./device-access";
import { titleFrom } from "./run-control";

export const makeDeviceStart = Effect.gen(function* () {
  const db = yield* Database;
  const devices = yield* Devices;
  const store = yield* RunStore;
  const replies = yield* RunReplies;
  const permission = yield* makeDeviceAccess;
  return (member: Member, deviceId: AgentDeviceId, draft: DeviceRunDraft) =>
    Effect.gen(function* () {
      const device = yield* devices.get(member.organizationId, deviceId);
      if (!(yield* permission(device, member.userId))) {
        return yield* new LocalRunRefused({
          message: `${device.ownerName} only lets chosen members or themselves start runs on their computer.`,
        });
      }
      if ((draft.images?.length ?? 0) > 0) {
        return yield* new AgentRejected({
          reason: "rejected",
          message:
            "Images aren't supported for runs on a teammate's computer yet.",
        });
      }
      const target = device.folders.find(({ id }) => id === draft.folderId);
      if (
        target === undefined ||
        !device.agents.some(({ harness }) => harness === draft.harness)
      ) {
        return yield* new AgentRejected({
          reason: "rejected",
          message: "That agent or folder is not shared by this computer.",
        });
      }
      const id = yield* makeBrandedId(AgentRunId, "arun");
      const created = yield* store.create({
        id,
        organizationId: member.organizationId,
        requesterUserId: member.userId,
        deviceId,
        connectionId: null,
        access: "device",
        harness: draft.harness,
        title: draft.title?.trim() || titleFrom(draft.prompt),
        target,
        state: "queued",
        externalId: null,
        externalUrl: null,
        source: draft.source,
        bound: draft.bound,
        cursor: null,
      });
      if (Option.isNone(created)) {
        return yield* Effect.die(new Error("device run id collided"));
      }
      const row = created.value;
      const requester = yield* requesterOf(db, member);
      yield* store.append(row, [
        {
          event: {
            _tag: "UserMessage",
            messageId: yield* makeId("arev"),
            text: draft.prompt,
            images: draft.images,
            by: requester.name,
            via: "avazal",
          },
          key: "prompt",
        },
      ]);
      yield* replies.refresh(row.id);
      return viewOf(row);
    }).pipe(Effect.withSpan("DeviceRuns.start"));
});
