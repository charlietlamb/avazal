import { ChatLookups } from "@avazal/chat/chat-lookups";
import {
  ChatSidebarStore,
  type SidebarOwner,
} from "@avazal/chat/chat-sidebar-store";
import { Rejected } from "@avazal/chat/errors";
import { type SeedPlan, seedPlan } from "@avazal/chat/sidebar-seed";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type {
  SidebarImported,
  SlackSidebarSection,
  SlackSidebarSnapshot,
} from "@avazal/schema/chat-sidebar-sections";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { snapshotScopeIn } from "./snapshot-scope";
import { WriteContext, type WriteError, type Writer } from "./write-context";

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

const ownerOf = (writer: Writer): SidebarOwner => ({
  accountId: writer.viewer.accountId,
  organizationId: writer.viewer.workspace.organizationId,
  workspaceId: writer.workspaceId,
});

const draftsOf = (plan: SeedPlan) =>
  plan.sections.map((section) => ({ ...section, id: null, collapsed: false }));

const result = (plan: SeedPlan, seeded: boolean): SidebarImported => ({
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
    const snapshotScope = snapshotScopeIn(context, lookups);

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
      const owner = ownerOf(writer);
      const stored = yield* store.snapshot(owner.accountId);
      const changed = Option.match(stored, {
        onNone: () => true,
        onSome: (previous) => previous.lastUpdated !== snapshot.lastUpdated,
      });
      if (changed) {
        yield* store.storeSnapshot(owner, snapshot);
      }
      const plan = seedPlan(snapshot.sections, known);
      const seeded = !(yield* store.hasSections(owner.accountId));
      if (seeded) {
        yield* store.saveSections(owner, draftsOf(plan));
      }
      return result(plan, seeded);
    });

    const reset = Effect.fn("ChatSidebarImport.reset")(function* (
      session: Session,
      workspaceId: ChatWorkspaceId
    ) {
      const writer = yield* context.inWorkspace(session, workspaceId);
      const owner = ownerOf(writer);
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
      const known = yield* lookups.conversationIds(
        owner.accountId,
        idsOf(snapshot.sections)
      );
      const plan = seedPlan(snapshot.sections, known);
      yield* store.saveSections(owner, draftsOf(plan));
      return result(plan, true);
    });

    return ChatSidebarImport.of({ receive, reset });
  })
);
