import {
  chatEmoji,
  chatFile,
  chatMember,
  chatOrg,
  chatPresence,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { ChatChangeOf } from "../../domain/changes";
import { workspaceSourcesOf } from "../../domain/status-moves";
import { notifyPresence } from "../members/presence";
import {
  ChatFiles,
  ChatMembers,
  ChatOrgs,
  ChatUsergroups,
} from "../sealing/sealed-tables";
import type { ApplyContext } from "./apply-context";

export const upsertMember = async (
  context: ApplyContext,
  change: ChatChangeOf<"MemberUpserted">
) => {
  const member = change.member;
  const [columns] = await context.run(
    context.sealed.seal(ChatMembers, [
      {
        workspaceId: context.workspaceId,
        externalId: member.externalId,
        orgExternalId: member.orgExternalId,
        kind: member.kind,
        appExternalId: member.appId ?? null,
        name: member.name,
        displayName: member.displayName,
        title: member.title,
        email: member.email,
        avatarUrl: member.avatarUrl,
        avatarImages: member.avatarImages,
        pronouns: member.pronouns,
        fields: member.fields,
        timeZone: member.timeZone,
        status: member.status,
        isDeleted: member.deleted,
        isGuest: member.guest,
        isAdmin: member.admin,
        syncedAt: context.now,
      },
    ])
  );
  if (columns === undefined) {
    return;
  }
  await context.tx
    .insert(chatMember)
    .values({ organizationId: context.organizationId, ...columns })
    .onConflictDoUpdate({
      target: [chatMember.workspaceId, chatMember.externalId],
      set: columns,
    });
  context.emit({ _tag: "member.changed", memberId: member.externalId });
};

export const upsertOrg = async (
  context: ApplyContext,
  change: ChatChangeOf<"OrgUpserted">
) => {
  const [columns] = await context.run(
    context.sealed.seal(ChatOrgs, [
      {
        workspaceId: context.workspaceId,
        externalId: change.org.externalId,
        name: change.org.name,
        domain: change.org.domain,
        iconUrl: change.org.iconUrl,
        isHome: change.org.isHome,
        syncedAt: context.now,
      },
    ])
  );
  if (columns === undefined) {
    return;
  }
  await context.tx
    .insert(chatOrg)
    .values({ organizationId: context.organizationId, ...columns })
    .onConflictDoUpdate({
      target: [chatOrg.workspaceId, chatOrg.externalId],
      set: columns,
    });
  context.emit({ _tag: "org.changed", orgId: change.org.externalId });
};

export const changeEmoji = async (
  context: ApplyContext,
  change: ChatChangeOf<"EmojiChanged">
) => {
  for (const emoji of change.added) {
    await context.tx
      .insert(chatEmoji)
      .values({
        workspaceId: context.workspaceId,
        name: emoji.name,
        organizationId: context.organizationId,
        url: emoji.url,
        aliasFor: emoji.aliasFor,
      })
      .onConflictDoUpdate({
        target: [chatEmoji.workspaceId, chatEmoji.name],
        set: { url: emoji.url, aliasFor: emoji.aliasFor },
      });
  }
  if (change.removed.length > 0) {
    await context.tx
      .delete(chatEmoji)
      .where(
        and(
          eq(chatEmoji.workspaceId, context.workspaceId),
          inArray(chatEmoji.name, [...change.removed])
        )
      );
  }
  context.emit({ _tag: "emoji.changed" });
};

/* Slack's check_file_info stub names the file by id and nothing else; it must not erase what files.info or an upload already stored. */
const isStub = (file: ChatChangeOf<"FileUpserted">["file"]) =>
  file.access === "check" &&
  file.mimeType === null &&
  file.title === null &&
  file.size === null;

export const upsertFile = async (
  context: ApplyContext,
  change: ChatChangeOf<"FileUpserted">
) => {
  const file = change.file;
  const [columns] = await context.run(
    context.sealed.seal(ChatFiles, [
      {
        workspaceId: context.workspaceId,
        externalId: file.id,
        name: file.name,
        title: file.title,
        urlPrivate: change.source.url,
        thumbUrl: change.source.thumbUrl,
        preview: file.preview ?? null,
        mimeType: file.mimeType,
        fileType: file.fileType,
        mode: file.mode,
        size: file.size,
        width: file.imageSize?.width ?? null,
        height: file.imageSize?.height ?? null,
        durationMs: file.durationMs ?? null,
        editedAt: file.editedAt ?? null,
        access: file.access,
      },
    ])
  );
  if (columns === undefined) {
    return;
  }
  const insert = context.tx.insert(chatFile).values({
    organizationId: context.organizationId,
    deletedAt: file.deletedAt,
    ...columns,
  });
  await (isStub(file)
    ? insert.onConflictDoNothing({
        target: [chatFile.workspaceId, chatFile.externalId],
      })
    : insert.onConflictDoUpdate({
        target: [chatFile.workspaceId, chatFile.externalId],
        set: columns,
        setWhere: isNull(chatFile.deletedAt),
      }));
  context.emit({ _tag: "file.changed", fileId: file.id });
};

export const deleteFile = async (
  context: ApplyContext,
  change: ChatChangeOf<"FileDeleted">
) => {
  await context.tx
    .update(chatFile)
    .set({
      deletedAt: change.deletedAt,
      urlPrivate: null,
      thumbUrl: null,
      preview: null,
    })
    .where(
      and(
        eq(chatFile.workspaceId, context.workspaceId),
        eq(chatFile.externalId, change.fileId)
      )
    );
  context.emit({ _tag: "file.changed", fileId: change.fileId });
};

export const seePresence = async (
  context: ApplyContext,
  change: ChatChangeOf<"PresenceSeen">
) => {
  const columns = {
    ...(change.state === undefined
      ? {}
      : { providerState: change.state, providerCheckedAt: change.at }),
    ...(change.inCall === undefined ? {} : { inCall: change.inCall }),
    ...(change.dndUntil === undefined ? {} : { dndUntil: change.dndUntil }),
    ...(change.dndSchedule === undefined
      ? {}
      : {
          dndScheduleStart: change.dndSchedule?.start ?? null,
          dndScheduleEnd: change.dndSchedule?.end ?? null,
        }),
  };
  const insert = context.tx.insert(chatPresence).values({
    workspaceId: context.workspaceId,
    memberExternalId: change.memberId,
    organizationId: context.organizationId,
    ...columns,
  });
  await (Object.keys(columns).length === 0
    ? insert.onConflictDoNothing()
    : insert.onConflictDoUpdate({
        target: [chatPresence.workspaceId, chatPresence.memberExternalId],
        set: columns,
      }));
  await notifyPresence(context.tx, context, [change.memberId], context.now);
};

export const revokeWorkspace = async (
  context: ApplyContext,
  change: ChatChangeOf<"WorkspaceRevoked">
) => {
  await context.tx
    .update(chatWorkspace)
    .set({
      status: "disconnected",
      statusReason: change.reason,
      updatedAt: context.now,
    })
    .where(
      and(
        eq(chatWorkspace.id, context.workspaceId),
        inArray(chatWorkspace.status, workspaceSourcesOf("disconnected"))
      )
    );
  context.emit({ _tag: "workspace.changed", status: "disconnected" });
};

export const setUsergroups = async (
  context: ApplyContext,
  change: ChatChangeOf<"UsergroupsSet">
) => {
  const ids = change.usergroups.map((group) => group.externalId);
  await context.tx
    .delete(chatUsergroup)
    .where(
      and(
        eq(chatUsergroup.workspaceId, context.workspaceId),
        ids.length === 0 ? undefined : notInArray(chatUsergroup.externalId, ids)
      )
    );
  if (change.usergroups.length === 0) {
    return;
  }
  const rows = await context.run(
    context.sealed.seal(
      ChatUsergroups,
      change.usergroups.map((group) => ({
        workspaceId: context.workspaceId,
        externalId: group.externalId,
        organizationId: context.organizationId,
        handle: group.handle,
        name: group.name,
        description: group.description,
        memberExternalIds: [...group.memberIds],
        disabled: group.disabled ?? false,
        syncedAt: context.now,
      }))
    )
  );
  await context.tx
    .insert(chatUsergroup)
    .values(rows)
    .onConflictDoUpdate({
      target: [chatUsergroup.workspaceId, chatUsergroup.externalId],
      set: {
        handle: sql`excluded.handle`,
        name: sql`excluded.name`,
        description: sql`excluded.description`,
        memberExternalIds: sql`excluded.member_external_ids`,
        disabled: sql`excluded.disabled`,
        syncedAt: context.now,
      },
    });
};
