import { ConversationKind } from "@avazal/schema/chat/chat";
import {
  type ExternalId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { Array as Arr, Effect, Option, Schema } from "effect";
import { makePlaceQueries } from "./place-queries";
import { displayNameOf, type PlaceStore, uniqueOf } from "./place-store";
import type { SharedFileMode, SharedPlace } from "./place-types";

const toKind = Schema.decodeUnknownSync(ConversationKind);

export const makePlaceLookup = (store: PlaceStore) => {
  const {
    conversationsIn,
    filesOf,
    namesOf,
    rostersOf,
    sharesOf,
    workspacesOf,
  } = makePlaceQueries(store);

  const places = (fileId: ExternalId, mode: SharedFileMode) =>
    Effect.gen(function* () {
      const files = yield* filesOf(fileId, mode);
      const workspaceIds = uniqueOf(files.map((file) => file.workspaceId));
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
        const sharer = Option.fromNullable(
          shares.find(
            (share) =>
              share.workspaceId === file.workspaceId &&
              share.authorExternalId !== null
          )
        );
        return [
          {
            fileId,
            organizationId: file.organizationId,
            workspaceId: toWorkspaceId(file.workspaceId),
            workspaceExternalId: workspace.externalId,
            workspaceName: workspace.name,
            title: file.title?.trim() || file.name,
            sharerId: Option.flatMap(sharer, (found) =>
              Option.fromNullable(found.authorExternalId)
            ),
            sharerName: Option.flatMap(sharer, (found) =>
              Option.fromNullable(
                names.find(
                  (name) =>
                    name.workspaceId === found.workspaceId &&
                    name.externalId === found.authorExternalId
                )
              ).pipe(Option.map(displayNameOf))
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

  const memberName = (place: SharedPlace, memberId: string) =>
    Effect.map(
      namesOf([{ workspaceId: place.workspaceId, id: memberId }]),
      ([name]) => Option.fromNullable(name).pipe(Option.map(displayNameOf))
    );

  return { places, memberName };
};
