import { Rejected } from "@avazal/chat/domain/errors";
import { resyncDrafts } from "@avazal/chat/domain/sidebar/sidebar-resync";
import {
  type SidebarSeedPlan,
  seedPlan,
} from "@avazal/chat/domain/sidebar/sidebar-seed";
import type { AccountScope } from "@avazal/chat/repositories/chat-events";
import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatSidebarStore } from "@avazal/chat/repositories/sidebar/chat-sidebar-store";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type {
  SidebarImported,
  SlackSidebarSection,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat/sidebar/sections";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Either, Layer, Option } from "effect";
import { knownIn, snapshotScopeIn } from "../ingest/snapshot-scope";
import { WriteContext, type WriteError } from "../writes/write-context";

export class ChatSidebarImport extends Context.Tag(
  "@avazal/chat-sync/ChatSidebarImport"
)<
  ChatSidebarImport,
  {
    readonly receive: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      snapshot: SlackSidebarSnapshot
    ) => Effect.Effect<SidebarImported, WriteError>;
    readonly reset: (
      session: Session,
      workspaceId: ChatWorkspaceId
    ) => Effect.Effect<SidebarImported, WriteError>;
  }
>() {}

const idsOf = (sections: readonly SlackSidebarSection[]) =>
  sections.flatMap((section) => section.conversationIds);

const draftsOf = (plan: SidebarSeedPlan) =>
  plan.sections.map((section) => ({ ...section, id: null }));

const result = (plan: SidebarSeedPlan, seeded: boolean): SidebarImported => ({
  seeded,
  sections: seeded ? plan.sections.length : 0,
  placed: seeded ? plan.placed : 0,
  skipped: plan.skipped,
});

export const ChatSidebarImportLive = Layer.effect(
  ChatSidebarImport,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const lookups = yield* ChatLookups;
    const store = yield* ChatSidebarStore;
    const chat = yield* ChatStore;
    const snapshotScope = snapshotScopeIn(context, lookups);
    const knownFor = knownIn(lookups);

    const follow = (
      owner: AccountScope,
      previous: SlackSidebarSnapshot,
      latest: SlackSidebarSnapshot
    ) =>
      Effect.gen(function* () {
        const known = yield* knownFor(owner.accountId, [
          ...idsOf(previous.sections),
          ...idsOf(latest.sections),
        ]);
        const before = seedPlan(previous.sections, known);
        const after = seedPlan(latest.sections, known);
        return yield* store
          .updateSections(owner, (current) =>
            Either.fromOption(
              resyncDrafts(current, before, after),
              () => "diverged" as const
            )
          )
          .pipe(
            Effect.as(true),
            Effect.catchAll(() => Effect.succeed(false))
          );
      });

    const receive = Effect.fn("ChatSidebarImport.receive")(function* (
      session: Session,
      workspaceId: ChatWorkspaceId,
      snapshot: SlackSidebarSnapshot
    ) {
      const { writer, known } = yield* snapshotScope(
        session,
        workspaceId,
        snapshot.memberId,
        idsOf(snapshot.sections)
      );
      const owner = writer.scope;
      const { previous, changed } = yield* store.updateSnapshot(
        owner,
        (stored) => {
          const previous = Option.getOrUndefined(stored);
          if (previous === undefined) {
            return snapshot;
          }
          return {
            ...previous,
            ...snapshot,
            ...(previous.notifications === undefined
              ? {}
              : {
                  notifications: {
                    ...previous.notifications,
                    ...snapshot.notifications,
                  },
                }),
          };
        }
      );
      if (snapshot.muted !== undefined) {
        yield* chat.apply(writer.workspaceId, [
          {
            _tag: "MutedSet",
            memberId: writer.viewer.memberId,
            conversationIds: snapshot.muted,
          },
        ]);
      }
      const plan = seedPlan(snapshot.sections, known);
      const followed =
        changed && Option.isSome(previous)
          ? yield* follow(owner, previous.value, snapshot)
          : false;
      return result(
        plan,
        followed || (yield* store.seedSections(owner, draftsOf(plan)))
      );
    });

    const reset = Effect.fn("ChatSidebarImport.reset")(function* (
      session: Session,
      workspaceId: ChatWorkspaceId
    ) {
      const owner = (yield* context.inWorkspace(session, workspaceId)).scope;
      const snapshot = yield* store.snapshot(owner.accountId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.fail(
                new Rejected({
                  reason: "Your Slack sidebar hasn't been imported yet",
                })
              ),
            onSome: Effect.succeed,
          })
        )
      );
      const plan = seedPlan(
        snapshot.sections,
        yield* knownFor(owner.accountId, idsOf(snapshot.sections))
      );
      yield* store.saveSections(owner, draftsOf(plan));
      return result(plan, true);
    });

    return ChatSidebarImport.of({ receive, reset });
  })
);
