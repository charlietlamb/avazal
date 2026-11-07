import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import { chatFile, chatMessageFile } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import type { ConversationProperties } from "@avazal/schema/chat/chat";
import {
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import {
  type RefKey,
  type RefOf,
  refKey,
} from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { slackFileUrl, slackListUrl } from "@avazal/schema/refs/parsers/slack";
import { and, desc, inArray, isNull } from "drizzle-orm";
import { Effect } from "effect";
import type { Db } from "../db/tx";
import { ChatFiles } from "../sealing/sealed-tables";

export type SurfaceRef = RefOf<"ChatList" | "RemoteFile">;

export interface SurfaceHost {
  readonly id: string;
  readonly properties: ConversationProperties;
  readonly workspaceExternalId: string;
  readonly workspaceId: string;
}

interface FileRow {
  readonly canvas: boolean;
  readonly title: string;
  readonly workspaceId: string;
}

const traced = tracedQuery("ChatSurfaceRefs");

const fileIdOf = (ref: SurfaceRef) => ref.fileId;

interface ShareRow {
  readonly conversationId: string;
  readonly fileId: string;
  readonly messageId: string;
}

interface Place {
  readonly canvas: boolean;
  readonly host: SurfaceHost | undefined;
  readonly label: string | null;
  readonly share: ShareRow | undefined;
  readonly workspace: SurfaceHost;
}

const tabOf = (ref: SurfaceRef, hosts: readonly SurfaceHost[]) =>
  hosts.flatMap((host) =>
    host.properties.tabs.flatMap((tab) =>
      tab.fileId === ref.fileId ? [{ host, tab }] : []
    )
  )[0];

const placeOf = (
  ref: SurfaceRef,
  hosts: readonly SurfaceHost[],
  shares: readonly ShareRow[],
  files: ReadonlyMap<string, FileRow>
): Place | undefined => {
  const file = files.get(ref.fileId);
  const tabbed = tabOf(ref, hosts);
  const share = tabbed
    ? undefined
    : shares.find((row) => row.fileId === ref.fileId);
  const host =
    tabbed?.host ?? hosts.find((row) => row.id === share?.conversationId);
  const workspace =
    host ?? hosts.find((row) => row.workspaceId === file?.workspaceId);
  if (workspace === undefined) {
    return;
  }
  return {
    canvas: tabbed?.tab.kind === "canvas" || file?.canvas === true,
    host,
    label: tabbed?.tab.label.trim() || file?.title || null,
    share,
    workspace,
  };
};

const summarize = (
  ref: SurfaceRef,
  place: Place | undefined
): ObjectSummary | undefined => {
  if (place === undefined) {
    return;
  }
  const { canvas, host, label, share, workspace } = place;
  const base = {
    workspaceId: toWorkspaceId(workspace.workspaceId),
    conversationId: host ? toConversationId(host.id) : null,
    fileId: toExternalId(ref.fileId),
  };
  if (ref._tag === "ChatList") {
    return {
      _tag: "List",
      ...base,
      url: slackListUrl(workspace.workspaceExternalId, ref.fileId, ref.item),
      title: label ?? "List",
      item: ref.item === null ? null : toExternalId(ref.item),
    };
  }
  return {
    _tag: "File",
    ...base,
    url: slackFileUrl(workspace.workspaceExternalId, ref.fileId),
    title: label ?? (canvas ? "Canvas" : "File"),
    kind: canvas ? "canvas" : "file",
    messageId: share === undefined ? null : toExternalId(share.messageId),
  };
};

export const resolveSurfaceRefs = (
  db: Db,
  sealed: SealedTablesShape,
  hosts: readonly SurfaceHost[],
  refs: readonly SurfaceRef[]
) =>
  Effect.gen(function* () {
    const fileIds = [...new Set(refs.map(fileIdOf))];
    const workspaceIds = [...new Set(hosts.map((host) => host.workspaceId))];
    if (fileIds.length === 0 || hosts.length === 0) {
      return new Map<RefKey, ObjectSummary>();
    }
    const [fileRows, shares] = yield* Effect.all(
      [
        traced("files")(() =>
          db
            .select({
              workspaceId: chatFile.workspaceId,
              externalId: chatFile.externalId,
              name: chatFile.name,
              title: chatFile.title,
              mode: chatFile.mode,
            })
            .from(chatFile)
            .where(
              and(
                inArray(chatFile.workspaceId, workspaceIds),
                inArray(chatFile.externalId, fileIds),
                isNull(chatFile.deletedAt)
              )
            )
        ).pipe(Effect.flatMap((rows) => sealed.open(ChatFiles, rows))),
        traced("shares")(() =>
          db
            .select({
              conversationId: chatMessageFile.conversationId,
              messageId: chatMessageFile.messageId,
              fileId: chatMessageFile.fileExternalId,
            })
            .from(chatMessageFile)
            .where(
              and(
                inArray(chatMessageFile.fileExternalId, fileIds),
                inArray(
                  chatMessageFile.conversationId,
                  hosts.map((host) => host.id)
                )
              )
            )
            .orderBy(desc(chatMessageFile.messageId))
        ),
      ],
      { concurrency: "unbounded" }
    );
    const files = new Map<string, FileRow>(
      fileRows.map((row) => [
        row.externalId,
        {
          canvas: row.mode === "canvas",
          title: row.title?.trim() || row.name.trim(),
          workspaceId: row.workspaceId,
        },
      ])
    );

    return new Map(
      refs.flatMap((ref) => {
        const summary = summarize(ref, placeOf(ref, hosts, shares, files));
        return summary === undefined ? [] : [[refKey(ref), summary] as const];
      })
    );
  }).pipe(Effect.withSpan("ChatSurfaceRefs.resolve"));
