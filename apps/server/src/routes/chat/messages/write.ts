import { ChatMessageImport } from "@avazal/chat-sync/services/imports/chat-message-import";
import { ChatMessageImportPlan } from "@avazal/chat-sync/services/imports/chat-message-import-plan";
import { ChatSidebarImport } from "@avazal/chat-sync/services/imports/chat-sidebar-import";
import { ChatSlackDrafts } from "@avazal/chat-sync/services/imports/chat-slack-drafts";
import { ChatSlackSaved } from "@avazal/chat-sync/services/imports/chat-slack-saved";
import { ChatFeaturedWorkflows } from "@avazal/chat-sync/services/surfaces/chat-featured-workflows";
import { ChatFollowedThreads } from "@avazal/chat-sync/services/surfaces/chat-followed-threads";
import { ChatSidebarEdits } from "@avazal/chat-sync/services/writes/chat-sidebar-edits";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { trackProductActivity } from "@avazal/config/product-activity";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  ScheduledMessage,
  ScheduleMessageRequest,
} from "@avazal/schema/chat/api/write";
import { FeaturedWorkflowList } from "@avazal/schema/chat/featured-workflows";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpServerRequest } from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { DelegatedMember } from "../../../public/delegated-member";
import { answered, stored } from "../chat-errors";
import { readUpload } from "../files/upload-parts";
import { journaled } from "./operation";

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
          Effect.flatMap(CurrentMember, (member) =>
            journaled(
              member,
              path,
              headers,
              "featuredWorkflows",
              payload,
              FeaturedWorkflowList,
              featured.write(member, path.conversationId, payload)
            )
          ).pipe(
            answered("ChatWriteApi.mutateFeaturedWorkflows"),
            Effect.annotateLogs(path)
          )
        )
        .handle("send", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.send(member, path.conversationId, payload).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  const delegated =
                    yield* Effect.serviceOption(DelegatedMember);
                  if (
                    member.sessionId !== undefined &&
                    Option.isNone(delegated)
                  ) {
                    const request = yield* HttpServerRequest.HttpServerRequest;
                    yield* trackProductActivity("workspace_sent", request);
                  }
                })
              )
            )
          ).pipe(answered("ChatWriteApi.send"), Effect.annotateLogs(path))
        )
        .handle("recordSent", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.recordSent(member, path.conversationId, payload)
          ).pipe(answered("ChatWriteApi.recordSent"), Effect.annotateLogs(path))
        )
        .handle("edit", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.edit(member, path, payload.content)
          ).pipe(answered("ChatWriteApi.edit"), Effect.annotateLogs(path))
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.remove(member, path)
          ).pipe(answered("ChatWriteApi.remove"), Effect.annotateLogs(path))
        )
        .handle("react", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.react(member, path, path.emoji, true)
          ).pipe(answered("ChatWriteApi.react"), Effect.annotateLogs(path))
        )
        .handle("unreact", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.react(member, path, path.emoji, false)
          ).pipe(answered("ChatWriteApi.unreact"), Effect.annotateLogs(path))
        )
        .handle("pin", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.pin(member, path, true)
          ).pipe(answered("ChatWriteApi.pin"), Effect.annotateLogs(path))
        )
        .handle("unpin", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.pin(member, path, false)
          ).pipe(answered("ChatWriteApi.unpin"), Effect.annotateLogs(path))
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
          Effect.flatMap(CurrentMember, (member) =>
            writes.forward(member, path, payload)
          ).pipe(answered("ChatWriteApi.forward"), Effect.annotateLogs(path))
        )
        .handle("action", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.act(member, path, payload)
          ).pipe(
            answered("ChatWriteApi.action"),
            Effect.annotateLogs({ ...path, actionId: payload.actionId })
          )
        )
        .handle("schedule", ({ path, payload, headers }) =>
          Effect.flatMap(CurrentMember, (member) =>
            journaled(
              member,
              path,
              headers,
              "schedule",
              Schema.encodeSync(ScheduleMessageRequest)(payload),
              ScheduledMessage,
              writes.schedule(member, path.conversationId, payload)
            )
          ).pipe(answered("ChatWriteApi.schedule"), Effect.annotateLogs(path))
        )
        .handle("scheduled", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            writes.scheduled(member, path.workspaceId)
          ).pipe(answered("ChatWriteApi.scheduled"), Effect.annotateLogs(path))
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
          Effect.flatMap(CurrentMember, (member) =>
            followed.importSnapshot(member, path.workspaceId, payload)
          ).pipe(
            answered("ChatWriteApi.importFollowedThreads"),
            Effect.annotateLogs(path)
          )
        )
        .handle("importSlackSaved", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            slackSaved.importSnapshot(member, path.workspaceId, payload)
          ).pipe(
            answered("ChatWriteApi.importSlackSaved"),
            Effect.annotateLogs(path)
          )
        )
        .handle("importSlackDrafts", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            slackDrafts.importSnapshot(member, path.workspaceId, payload)
          ).pipe(
            answered("ChatWriteApi.importSlackDrafts"),
            Effect.annotateLogs(path)
          )
        )
        .handle("importSidebarSections", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sidebarImport.receive(member, path.workspaceId, payload)
          ).pipe(
            answered("ChatWriteApi.importSidebarSections"),
            Effect.annotateLogs(path)
          )
        )
        .handle("resetSidebarSections", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sidebarImport.reset(member, path.workspaceId)
          ).pipe(
            answered("ChatWriteApi.resetSidebarSections"),
            Effect.annotateLogs(path)
          )
        )
        .handle("editSidebarSections", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sidebarEdits.edit(member, path.workspaceId, payload)
          ).pipe(
            answered("ChatWriteApi.editSidebarSections"),
            Effect.annotateLogs(path)
          )
        )
        .handle("importMessages", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            messageImport.importBatch(member, path.workspaceId, payload)
          ).pipe(
            answered("ChatWriteApi.importMessages"),
            Effect.annotateLogs(path)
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
