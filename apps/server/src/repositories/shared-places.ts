import { slackSignins } from "@avazal/auth/membership/member-queries";
import { taskChanges, taskRowOf } from "@avazal/chat/domain/tasks/task-changes";
import { loadMembers } from "@avazal/chat/repositories/hydrate/hydrate";
import {
  ChatConversations,
  ChatFiles,
  ChatMembers,
  ChatOrgs,
  ChatWorkspaces,
  TaskRows,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import {
  loadTaskRows,
  patchTaskRows,
} from "@avazal/chat/repositories/tasks/task-rows";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatConversationMember,
  chatEvent,
  chatFile,
  chatMember,
  chatMessage,
  chatMessageFile,
  chatOrg,
  chatTaskRow,
  chatWorkspace,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db/traced-query";
import { ConversationKind } from "@avazal/schema/chat/chat";
import {
  type ChatWorkspaceId,
  type ConversationId,
  type ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import type { FileMode } from "@avazal/schema/chat/messages/message";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Array as Arr, Clock, Effect, Option, Schema } from "effect";

export interface SharedHost {
  readonly id: ConversationId;
  readonly kind: ConversationKind;
  readonly name: string | null;
  readonly roster: ReadonlySet<string>;
}

export interface SharedPlace {
  readonly fileId: ExternalId;
  readonly hosts: readonly SharedHost[];
  readonly organizationId: string;
  readonly sharerId: Option.Option<string>;
  readonly sharerName: Option.Option<string>;
  readonly title: string;
  readonly workspaceExternalId: string;
  readonly workspaceId: ChatWorkspaceId;
  readonly workspaceName: string;
}

export interface SlackSeat {
  readonly connected: boolean;
  readonly guest: boolean;
  readonly memberExternalId: string;
  readonly workspaceId: ChatWorkspaceId;
}

type RosterSeat = Omit<SlackSeat, "guest">;

export type SharedFileMode = Extract<FileMode, "list" | "canvas">;

export interface PartnerRoute {
  readonly conversationId: ConversationId;
  readonly organizationId: string;
}

const hostConversation = alias(chatConversation, "host_conversation");
const seatMember = alias(chatMember, "seat_member");

const toKind = Schema.decodeUnknownSync(ConversationKind);
const traced = tracedQuery("SharedPlaces");

export const makeSharedPlaces = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  const filesOf = (fileId: ExternalId, mode: SharedFileMode) =>
    traced("files")(() =>
      db
        .select({
          workspaceId: chatFile.workspaceId,
          externalId: chatFile.externalId,
          organizationId: chatFile.organizationId,
          name: chatFile.name,
          title: chatFile.title,
        })
        .from(chatFile)
        .where(
          and(
            eq(chatFile.externalId, fileId),
            eq(chatFile.mode, mode),
            isNull(chatFile.deletedAt)
          )
        )
    ).pipe(Effect.flatMap((rows) => sealed.open(ChatFiles, rows)));

  const workspacesOf = (ids: readonly string[]) =>
    traced("workspaces")(() =>
      db
        .select({
          id: chatWorkspace.id,
          externalId: chatWorkspace.externalId,
          name: chatWorkspace.name,
        })
        .from(chatWorkspace)
        .where(inArray(chatWorkspace.id, [...ids]))
    ).pipe(Effect.flatMap((rows) => sealed.open(ChatWorkspaces, rows)));

  const conversationsIn = (workspaceIds: readonly string[]) =>
    traced("conversations")(() =>
      db
        .select({
          id: chatConversation.id,
          workspaceId: chatConversation.workspaceId,
          externalId: chatConversation.externalId,
          kind: chatConversation.kind,
          name: chatConversation.name,
          properties: chatConversation.properties,
        })
        .from(chatConversation)
        .where(
          and(
            inArray(chatConversation.workspaceId, [...workspaceIds]),
            eq(chatConversation.isArchived, false)
          )
        )
    ).pipe(Effect.flatMap((rows) => sealed.open(ChatConversations, rows)));

  const sharesOf = (fileId: ExternalId, workspaceIds: readonly string[]) =>
    traced("shares")(() =>
      db
        .select({
          conversationId: chatMessageFile.conversationId,
          workspaceId: chatMessageFile.workspaceId,
          authorExternalId: chatMessage.authorExternalId,
        })
        .from(chatMessageFile)
        .innerJoin(
          chatMessage,
          and(
            eq(chatMessage.conversationId, chatMessageFile.conversationId),
            eq(chatMessage.externalId, chatMessageFile.messageId)
          )
        )
        .where(
          and(
            eq(chatMessageFile.fileExternalId, fileId),
            inArray(chatMessageFile.workspaceId, [...workspaceIds])
          )
        )
        .orderBy(desc(chatMessageFile.messageId))
    );

  const rostersOf = (conversationIds: readonly string[]) =>
    Arr.isEmptyReadonlyArray(conversationIds)
      ? Effect.succeed([])
      : traced("rosters")(() =>
          db
            .select({
              conversationId: chatConversationMember.conversationId,
              memberExternalId: chatConversationMember.memberExternalId,
            })
            .from(chatConversationMember)
            .where(
              inArray(chatConversationMember.conversationId, [
                ...conversationIds,
              ])
            )
        );

  const namesOf = (pairs: readonly { workspaceId: string; id: string }[]) =>
    Arr.isEmptyReadonlyArray(pairs)
      ? Effect.succeed([])
      : traced("names")(() =>
          db
            .select({
              workspaceId: chatMember.workspaceId,
              externalId: chatMember.externalId,
              name: chatMember.name,
              displayName: chatMember.displayName,
            })
            .from(chatMember)
            .where(
              and(
                inArray(chatMember.workspaceId, [
                  ...new Set(pairs.map((pair) => pair.workspaceId)),
                ]),
                inArray(chatMember.externalId, [
                  ...new Set(pairs.map((pair) => pair.id)),
                ])
              )
            )
        ).pipe(Effect.flatMap((rows) => sealed.open(ChatMembers, rows)));

  const places = (fileId: ExternalId, mode: SharedFileMode) =>
    Effect.gen(function* () {
      const files = yield* filesOf(fileId, mode);
      const workspaceIds = [...new Set(files.map((file) => file.workspaceId))];
      if (Arr.isEmptyReadonlyArray(workspaceIds)) {
        return [];
      }
      const [workspaces, conversations, shares] = yield* Effect.all(
        [
          workspacesOf(workspaceIds),
          conversationsIn(workspaceIds),
          sharesOf(fileId, workspaceIds),
        ],
        { concurrency: "unbounded" }
      );
      const shared = new Set(shares.map((share) => share.conversationId));
      const hosts = conversations.filter(
        (row) =>
          shared.has(row.id) ||
          row.properties.tabs.some((tab) => tab.fileId === fileId)
      );
      const [rosters, names] = yield* Effect.all(
        [
          rostersOf(hosts.map((host) => host.id)),
          namesOf(
            shares.flatMap((share) =>
              share.authorExternalId === null
                ? []
                : [
                    {
                      workspaceId: share.workspaceId,
                      id: share.authorExternalId,
                    },
                  ]
            )
          ),
        ],
        { concurrency: "unbounded" }
      );
      return files.flatMap((file): SharedPlace[] => {
        const workspace = workspaces.find((row) => row.id === file.workspaceId);
        if (workspace === undefined) {
          return [];
        }
        const sharer = shares.find(
          (share) =>
            share.workspaceId === file.workspaceId &&
            share.authorExternalId !== null
        );
        return [
          {
            fileId,
            organizationId: file.organizationId,
            workspaceId: toWorkspaceId(file.workspaceId),
            workspaceExternalId: workspace.externalId,
            workspaceName: workspace.name,
            title: file.title?.trim() || file.name,
            sharerId: Option.flatMap(Option.fromNullable(sharer), (found) =>
              Option.fromNullable(found.authorExternalId)
            ),

            sharerName: Option.flatMap(Option.fromNullable(sharer), (found) =>
              Option.fromNullable(
                names.find(
                  (name) =>
                    name.workspaceId === found.workspaceId &&
                    name.externalId === found.authorExternalId
                )
              ).pipe(Option.map((name) => name.displayName || name.name))
            ),
            hosts: hosts
              .filter((host) => host.workspaceId === file.workspaceId)
              .map((host) => ({
                id: toConversationId(host.id),
                kind: toKind(host.kind),
                name: host.name,
                roster: new Set(
                  rosters
                    .filter((row) => row.conversationId === host.id)
                    .map((row) => row.memberExternalId)
                ),
              })),
          },
        ];
      });
    }).pipe(Effect.withSpan("SharedPlaces.places"));

  const itemTitle = (place: SharedPlace, fileId: ExternalId, itemId: string) =>
    traced("item")(() =>
      db
        .select({
          workspaceId: chatTaskRow.workspaceId,
          fileId: chatTaskRow.fileId,
          itemId: chatTaskRow.itemId,
          title: chatTaskRow.title,
        })
        .from(chatTaskRow)
        .where(
          and(
            eq(chatTaskRow.workspaceId, place.workspaceId),
            eq(chatTaskRow.fileId, fileId),
            eq(chatTaskRow.itemId, itemId)
          )
        )
    ).pipe(
      Effect.flatMap((rows) => sealed.open(TaskRows, rows)),
      Effect.map((rows) => Option.fromNullable(rows[0]?.title))
    );

  const fullMembersOf = (seats: readonly RosterSeat[]) =>
    Arr.isEmptyReadonlyArray(seats)
      ? Effect.succeed([])
      : traced("fullMembers")(() =>
          db
            .select({
              workspaceId: chatMember.workspaceId,
              externalId: chatMember.externalId,
            })
            .from(chatMember)
            .where(
              and(
                inArray(chatMember.workspaceId, [
                  ...new Set(seats.map((seat) => seat.workspaceId)),
                ]),
                inArray(chatMember.externalId, [
                  ...new Set(seats.map((seat) => seat.memberExternalId)),
                ]),
                eq(chatMember.isGuest, false),
                eq(chatMember.isDeleted, false)
              )
            )
        );

  const seats = (userId: string) =>
    Effect.gen(function* () {
      const [accounts, signins] = yield* Effect.all(
        [
          traced("accounts")(() =>
            db
              .select({
                workspaceId: chatAccount.workspaceId,
                memberExternalId: chatAccount.memberExternalId,
              })
              .from(chatAccount)
              .where(
                and(
                  eq(chatAccount.userId, userId),
                  eq(chatAccount.status, "active")
                )
              )
          ),
          Effect.promise(() => slackSignins(db, userId)),
        ],
        { concurrency: "unbounded" }
      );
      const signedIn = Arr.isEmptyReadonlyArray(signins)
        ? []
        : yield* traced("signins")(() =>
            db
              .select({
                workspaceId: chatMember.workspaceId,
                externalId: chatMember.externalId,
              })
              .from(chatMember)
              .where(
                and(
                  eq(chatMember.isDeleted, false),
                  or(
                    ...signins.map((signin) =>
                      and(
                        eq(chatMember.externalId, signin.userId),
                        eq(chatMember.orgExternalId, signin.teamId)
                      )
                    )
                  )
                )
              )
          );
      const found = [
        ...accounts.map(
          (row): RosterSeat => ({
            connected: true,
            memberExternalId: row.memberExternalId,
            workspaceId: toWorkspaceId(row.workspaceId),
          })
        ),
        ...signedIn.map(
          (row): RosterSeat => ({
            connected: false,
            memberExternalId: row.externalId,
            workspaceId: toWorkspaceId(row.workspaceId),
          })
        ),
      ];
      const full = yield* fullMembersOf(found);
      return found.map(
        (seat): SlackSeat => ({
          ...seat,
          guest: !full.some(
            (row) =>
              row.workspaceId === seat.workspaceId &&
              row.externalId === seat.memberExternalId
          ),
        })
      );
    }).pipe(Effect.withSpan("SharedPlaces.seats"));

  const syncedAt = (place: SharedPlace) =>
    traced("syncedAt")(() =>
      db
        .select({ tasksSyncedAt: chatFile.tasksSyncedAt })
        .from(chatFile)
        .where(
          and(
            eq(chatFile.workspaceId, place.workspaceId),
            eq(chatFile.externalId, place.fileId)
          )
        )
    ).pipe(Effect.map(([file]) => Option.fromNullable(file?.tasksSyncedAt)));

  const scopeOf = (place: SharedPlace) => ({
    organizationId: place.organizationId,
    workspaceId: place.workspaceId,
  });

  const storedRows = (place: SharedPlace) =>
    loadTaskRows(db, sealed, scopeOf(place), place.fileId);

  const storeTask = (
    place: SharedPlace,
    task: Task,
    fields: readonly TaskField[],
    actorId: string | null
  ) =>
    Effect.flatMap(Clock.currentTimeMillis, (millis) =>
      patchTaskRows(
        db,
        sealed,
        scopeOf(place),
        place.fileId,
        (before) => {
          if (!Arr.isNonEmptyReadonlyArray(before)) {
            return Option.none();
          }
          const previous = before.find((row) => row.itemId === task.id);
          const row = taskRowOf(
            {
              ...task,
              comments: task.comments ?? previous?.commentCount ?? null,
            },
            fields
          );
          return Option.some({
            change: {
              before: previous === undefined ? [] : [previous],
              after: [row],
            },
            events: taskChanges(place.fileId, before, [row], actorId),
          });
        },
        new Date(millis)
      )
    ).pipe(Effect.withSpan("SharedPlaces.storeTask"));

  const syncedRows = (place: SharedPlace) =>
    Effect.gen(function* () {
      const [rows, synced] = yield* Effect.all(
        [storedRows(place), syncedAt(place)],
        { concurrency: "unbounded" }
      );
      const members = yield* loadMembers(
        db,
        sealed,
        place.workspaceId,
        rows.flatMap((row) =>
          row.creatorId === null
            ? row.assigneeIds
            : [...row.assigneeIds, row.creatorId]
        )
      );
      return { rows, members, syncedAt: synced };
    }).pipe(Effect.withSpan("SharedPlaces.syncedRows"));

  const teamOf = (
    name: string,
    workspaceId: string,
    memberIds: readonly string[],
    orgFilter: SQL | undefined
  ) =>
    Arr.isEmptyReadonlyArray(memberIds)
      ? Effect.succeedNone
      : traced(name)(() =>
          db
            .select({
              workspaceId: chatOrg.workspaceId,
              externalId: chatOrg.externalId,
              name: chatOrg.name,
            })
            .from(chatMember)
            .innerJoin(
              chatOrg,
              and(
                eq(chatOrg.workspaceId, chatMember.workspaceId),
                eq(chatOrg.externalId, chatMember.orgExternalId),
                orgFilter
              )
            )
            .where(
              and(
                eq(chatMember.workspaceId, workspaceId),
                inArray(chatMember.externalId, [...memberIds])
              )
            )
            .orderBy(chatOrg.externalId)
            .limit(1)
        ).pipe(
          Effect.flatMap((rows) => sealed.open(ChatOrgs, rows)),
          Effect.map(([team]) => Option.fromNullable(team?.name))
        );

  const teamName = (place: SharedPlace, seat: SlackSeat) =>
    Effect.map(
      teamOf("team", seat.workspaceId, [seat.memberExternalId], undefined),
      Option.getOrElse(() => place.workspaceName)
    );

  const partnerTeamName = (place: SharedPlace, host: SharedHost) =>
    teamOf(
      "partnerTeam",
      place.workspaceId,
      [...host.roster],
      eq(chatOrg.isHome, false)
    );

  const partnerRoute = (
    userId: string,
    place: SharedPlace,
    host: SharedHost,
    seat: SlackSeat
  ) =>
    traced("partnerRoute")(() =>
      db
        .select({
          organizationId: chatWorkspace.organizationId,
          conversationId: chatConversation.id,
        })
        .from(chatAccount)
        .innerJoin(chatWorkspace, eq(chatWorkspace.id, chatAccount.workspaceId))
        .innerJoin(
          seatMember,
          and(
            eq(seatMember.workspaceId, place.workspaceId),
            eq(seatMember.externalId, chatAccount.memberExternalId),
            eq(seatMember.orgExternalId, chatWorkspace.externalId),
            eq(seatMember.isGuest, false),
            eq(seatMember.isDeleted, false)
          )
        )
        .innerJoin(hostConversation, eq(hostConversation.id, host.id))
        .innerJoin(
          chatConversation,
          and(
            eq(chatConversation.workspaceId, chatWorkspace.id),
            eq(chatConversation.externalId, hostConversation.externalId),
            eq(chatConversation.isArchived, false)
          )
        )
        .where(
          and(
            eq(chatAccount.userId, userId),
            eq(chatAccount.status, "active"),
            eq(chatAccount.memberExternalId, seat.memberExternalId),
            eq(chatWorkspace.provider, "slack"),
            eq(chatWorkspace.status, "live"),
            ne(chatWorkspace.id, place.workspaceId),
            ne(chatWorkspace.externalId, place.workspaceExternalId)
          )
        )
        .orderBy(chatWorkspace.id)
        .limit(1)
    ).pipe(
      Effect.map(([route]) =>
        Option.map(
          Option.fromNullable(route),
          (found): PartnerRoute => ({
            organizationId: found.organizationId,
            conversationId: toConversationId(found.conversationId),
          })
        )
      )
    );

  const eventHead = (place: SharedPlace) =>
    traced("eventHead")(() =>
      db
        .select({ seq: chatWorkspace.eventSeq })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.id, place.workspaceId))
    ).pipe(Effect.map(([head]) => head?.seq ?? 0));

  const fileChanged = (place: SharedPlace, after: number, through: number) =>
    traced("fileChanged")(() =>
      db
        .select({ seq: chatEvent.seq })
        .from(chatEvent)
        .where(
          and(
            eq(chatEvent.workspaceId, place.workspaceId),
            gt(chatEvent.seq, after),
            lte(chatEvent.seq, through),
            inArray(chatEvent.type, ["file.changed", "task.changed"]),
            sql`${chatEvent.payload}->>'fileId' = ${place.fileId}`
          )
        )
        .limit(1)
    ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));

  const hasOutsiders = (place: SharedPlace) => {
    const roster = [
      ...new Set(place.hosts.flatMap((host) => [...host.roster])),
    ];
    return Arr.isEmptyReadonlyArray(roster)
      ? Effect.succeed(false)
      : traced("outsiders")(() =>
          db
            .select({ externalId: chatMember.externalId })
            .from(chatMember)
            .leftJoin(
              chatOrg,
              and(
                eq(chatOrg.workspaceId, chatMember.workspaceId),
                eq(chatOrg.externalId, chatMember.orgExternalId)
              )
            )
            .where(
              and(
                eq(chatMember.workspaceId, place.workspaceId),
                inArray(chatMember.externalId, roster),
                eq(chatMember.isDeleted, false),
                or(eq(chatMember.isGuest, true), eq(chatOrg.isHome, false))
              )
            )
            .limit(1)
        ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));
  };

  const memberName = (place: SharedPlace, memberId: string) =>
    Effect.map(
      namesOf([{ workspaceId: place.workspaceId, id: memberId }]),
      ([name]) =>
        Option.fromNullable(name).pipe(
          Option.map((found) => found.displayName || found.name)
        )
    );

  return {
    places,
    hasOutsiders,
    memberName,
    itemTitle,
    seats,
    storeTask,
    syncedRows,
    teamName,
    partnerTeamName,
    partnerRoute,
    eventHead,
    fileChanged,
  };
});
