import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import type { Viewer } from "@avazal/chat/repositories/db/viewer";
import { ChatDirectory } from "@avazal/chat/repositories/members/chat-directory";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import type { Member as ChatMember } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { Array as Arr, Effect, Layer, Option } from "effect";
import type { NamedSender } from "../../domain/triggers/directory";
import { type SenderQuery, TriggerLookups } from "./trigger-lookups";

const ALL = { concurrency: "unbounded" } as const;
const PEOPLE_PER_WORD = 10;

const personOf = (person: ChatMember): NamedSender => ({
  id: `member:${person.externalId}`,
  name: person.displayName || person.name,
});

const isPerson = ({ kind, deleted }: ChatMember) =>
  kind === "person" && !deleted;

const idsWithPrefix = (ids: readonly string[], prefix: string) =>
  ids.flatMap((id) => (id.startsWith(prefix) ? [id.slice(prefix.length)] : []));

export const TriggerLookupsLive = Layer.effect(
  TriggerLookups,
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    const lookups = yield* ChatLookups;
    const directory = yield* ChatDirectory;
    const surfaces = yield* ChatSurfaceReads;

    const viewersOf = (member: Member) =>
      reads.workspaces(member).pipe(
        Effect.flatMap((connections) =>
          Effect.forEach(
            connections,
            ({ workspace }) => lookups.workspaceViewer(member, workspace.id),
            ALL
          )
        ),
        Effect.map(Arr.getSomes)
      );

    const inEach = <A>(
      member: Member,
      read: (viewer: Viewer) => Effect.Effect<readonly A[]>
    ) =>
      viewersOf(member).pipe(
        Effect.flatMap((viewers) => Effect.forEach(viewers, read, ALL)),
        Effect.map(Arr.flatten)
      );

    const sendersIn =
      (member: Member, { ids, words }: SenderQuery) =>
      (viewer: Viewer) =>
        Effect.gen(function* () {
          const workspaceId = toWorkspaceId(viewer.workspace.id);
          const [named, byId, sidebar, groups] = yield* Effect.all(
            [
              Effect.forEach(
                words,
                (word) =>
                  reads.members(member, workspaceId, word, PEOPLE_PER_WORD),
                ALL
              ),
              surfaces.members(viewer, idsWithPrefix(ids, "member:")),
              reads.sidebar(member, workspaceId),
              directory.usergroups(member, workspaceId),
            ],
            ALL
          );
          return [
            ...[...named.flatMap(Option.toArray).flat(), ...byId]
              .filter(isPerson)
              .map(personOf),
            ...Option.match(sidebar, {
              onNone: () => [],
              onSome: ({ orgs }) =>
                orgs.map(({ externalId, name }) => ({
                  id: `org:${externalId}`,
                  name,
                })),
            }),
            ...Option.match(groups, {
              onNone: () => [],
              onSome: ({ usergroups }) =>
                usergroups.map(({ externalId, name }) => ({
                  id: `team:${externalId}`,
                  name,
                })),
            }),
          ];
        });

    return TriggerLookups.of({
      channels: (member) =>
        inEach(member, (viewer) =>
          Effect.map(directory.channels(viewer), (entries) =>
            entries.flatMap(({ conversation }) =>
              conversation.name === null || conversation.archived
                ? []
                : [
                    {
                      id: conversation.id,
                      name: conversation.name,
                      shared: conversation.shared !== "none",
                    },
                  ]
            )
          )
        ).pipe(Effect.withSpan("TriggerLookups.channels")),
      lists: (member) =>
        inEach(member, (viewer) =>
          Effect.map(surfaces.canvases(viewer), ({ canvases }) =>
            canvases.flatMap(({ kind, title, conversationId, fileId }) =>
              kind === "list" && title !== null
                ? [{ conversationId, id: fileId, name: title }]
                : []
            )
          )
        ).pipe(Effect.withSpan("TriggerLookups.lists")),
      me: (member) =>
        viewersOf(member).pipe(
          Effect.map((viewers) =>
            viewers.map(({ memberId }) => `member:${memberId}`)
          ),
          Effect.withSpan("TriggerLookups.me")
        ),
      senders: (member, query) =>
        inEach(member, sendersIn(member, query)).pipe(
          Effect.withSpan("TriggerLookups.senders")
        ),
    });
  })
);
