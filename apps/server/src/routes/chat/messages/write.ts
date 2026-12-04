import { ChatMessageImport } from "@avazal/chat-sync/services/imports/chat-message-import";
import { ChatMessageImportPlan } from "@avazal/chat-sync/services/imports/chat-message-import-plan";
import { ChatSidebarImport } from "@avazal/chat-sync/services/imports/chat-sidebar-import";
import { ChatSlackDrafts } from "@avazal/chat-sync/services/imports/chat-slack-drafts";
import { ChatSlackSaved } from "@avazal/chat-sync/services/imports/chat-slack-saved";
import { ChatFeaturedWorkflows } from "@avazal/chat-sync/services/surfaces/chat-featured-workflows";
import { ChatFollowedThreads } from "@avazal/chat-sync/services/surfaces/chat-followed-threads";
import { ChatSidebarEdits } from "@avazal/chat-sync/services/writes/chat-sidebar-edits";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  ScheduledMessage,
  ScheduleMessageRequest,
} from "@avazal/schema/chat/api/write";
import { FeaturedWorkflowList } from "@avazal/schema/chat/featured-workflows";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Schema } from "effect";
import { answered, stored } from "../chat-errors";
import { readUpload } from "../files/upload-parts";
import { journaled } from "./operation";
import { answerForMember } from "../member-answer";

const answer = answerForMember("ChatWriteApi");

export const ChatWriteApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatWrite",
  (handlers) =>
    Effect.gen(function* () {
      const writes = yield* ChatWrites;
      const featured = yield* ChatFeaturedWorkflows;
      const followed = yield* ChatFollowedThreads;
      const slackSaved = yield* ChatSlackSaved;
      const slackDrafts = yield* ChatSlackDrafts;
      const sidebarImport = yield* ChatSidebarImport;
      const sidebarEdits = yield* ChatSidebarEdits;
      const messageImport = yield* ChatMessageImport;
      const importPlan = yield* ChatMessageImportPlan;

      return handlers
        .handle("mutateFeaturedWorkflows", ({ path, payload, headers }) =>
          answer("mutateFeaturedWorkflows", path, (member) =>
            journaled(
              member,
              path,
              headers,
              "featuredWorkflows",
              payload,
              FeaturedWorkflowList,
              featured.write(member, path.conversationId, payload)
            )
          )
        )
        .handle("send", ({ path, payload }) =>
          answer("send", path, (member) =>
            writes.send(member, path.conversationId, payload)
          )
        )
        .handle("recordSent", ({ path, payload }) =>
          answer("recordSent", path, (member) =>
            writes.recordSent(member, path.conversationId, payload)
          )
        )
        .handle("edit", ({ path, payload }) =>
          answer("edit", path, (member) =>
            writes.edit(member, path, payload.content)
          )
        )
        .handle("remove", ({ path }) =>
          answer("remove", path, (member) =>
            writes.remove(member, path)
          )
        )
        .handle("react", ({ path }) =>
          answer("react", path, (member) =>
            writes.react(member, path, path.emoji, true)
          )
        )
        .handle("unreact", ({ path }) =>
          answer("unreact", path, (member) =>
            writes.react(member, path, path.emoji, false)
          )
        )
        .handle("pin", ({ path }) =>
          answer("pin", path, (member) =>
            writes.pin(member, path, true)
          )
        )
        .handle("unpin", ({ path }) =>
          answer("unpin", path, (member) =>
            writes.pin(member, path, false)
          )
        )
        .handle("link", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.link(member, path)
          ).pipe(
            Effect.map((url) => ({ url })),
            answered("ChatWriteApi.link"),
            Effect.annotateLogs(path)
          )
        )
        .handle("forward", ({ path, payload }) =>
          answer("forward", path, (member) =>
            writes.forward(member, path, payload)
          )
        )
        .handle("action", ({ path, payload }) =>
          answer("action", { ...path, actionId: payload.actionId }, (member) =>
            writes.act(member, path, payload)
          )
        )
        .handle("schedule", ({ path, payload, headers }) =>
          answer("schedule", path, (member) =>
            journaled(
              member,
              path,
              headers,
              "schedule",
              Schema.encodeSync(ScheduleMessageRequest)(payload),
              ScheduledMessage,
              writes.schedule(member, path.conversationId, payload)
            )
          )
        )
        .handle("scheduled", ({ path }) =>
          answer("scheduled", path, (member) =>
            writes.scheduled(member, path.workspaceId)
          )
        )
        .handle("unschedule", ({ path, headers }) =>
          Effect.flatMap(CurrentMember, (member) =>
            journaled(
              member,
              path,
              headers,
              "unschedule",
              { scheduledId: path.scheduledId },
              Schema.Struct({}),
              writes
                .unschedule(member, path.conversationId, path.scheduledId)
                .pipe(Effect.as({}))
            )
          ).pipe(
            Effect.asVoid,
            answered("ChatWriteApi.unschedule"),
            Effect.annotateLogs(path)
          )
        )
        .handle("upload", ({ path, payload }) =>
          Effect.gen(function* () {
            const input = yield* readUpload(payload);
            return yield* writes
              .upload(yield* CurrentMember, path.workspaceId, input)
              .pipe(answered("ChatWriteApi.upload"));
          }).pipe(Effect.annotateLogs(path))
        )
        .handle("uploadTarget", ({ path, payload }) =>
          Effect.gen(function* () {
            return yield* writes
              .uploadTarget(yield* CurrentMember, path.workspaceId, payload)
              .pipe(answered("ChatWriteApi.uploadTarget"));
          }).pipe(Effect.annotateLogs(path))
        )
        .handle("importFollowedThreads", ({ path, payload }) =>
          answer("importFollowedThreads", path, (member) =>
            followed.importSnapshot(member, path.workspaceId, payload)
          )
        )
        .handle("importSlackSaved", ({ path, payload }) =>
          answer("importSlackSaved", path, (member) =>
            slackSaved.importSnapshot(member, path.workspaceId, payload)
          )
        )
        .handle("importSlackDrafts", ({ path, payload }) =>
          answer("importSlackDrafts", path, (member) =>
            slackDrafts.importSnapshot(member, path.workspaceId, payload)
          )
        )
        .handle("importSidebarSections", ({ path, payload }) =>
          answer("importSidebarSections", path, (member) =>
            sidebarImport.receive(member, path.workspaceId, payload)
          )
        )
        .handle("resetSidebarSections", ({ path }) =>
          answer("resetSidebarSections", path, (member) =>
            sidebarImport.reset(member, path.workspaceId)
          )
        )
        .handle("editSidebarSections", ({ path, payload }) =>
          answer("editSidebarSections", path, (member) =>
            sidebarEdits.edit(member, path.workspaceId, payload)
          )
        )
        .handle("importMessages", ({ path, payload }) =>
          answer("importMessages", path, (member) =>
            messageImport.importBatch(member, path.workspaceId, payload)
          )
        )
        .handle("messageImportPlan", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            importPlan.plan(member, path.workspaceId)
          ).pipe(
            stored("ChatWriteApi.messageImportPlan"),
            Effect.annotateLogs(path)
          )
        );
    })
);
