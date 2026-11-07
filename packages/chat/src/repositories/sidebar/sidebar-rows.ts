import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  type SidebarSection,
  SidebarSectionId,
} from "@avazal/schema/chat/sidebar/sections";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { Effect } from "effect";
import type { AccountScope } from "../chat-events";
import { ChatSidebarSections } from "../sealing/sealed-tables";

export type SectionDraft = Omit<SidebarSection, "id"> & {
  readonly externalId?: string | null;
  readonly id: SidebarSectionId | null;
};

const newSectionId = makeBrandedId(SidebarSectionId, "chss");

export const sidebarRowsOf = (
  sealed: typeof SealedTables.Service,
  owner: AccountScope,
  stored: ReadonlySet<string>,
  next: readonly SectionDraft[],
  at: Date
) =>
  Effect.gen(function* () {
    const saved = yield* Effect.forEach(next, ({ externalId, ...draft }) =>
      Effect.map(
        draft.id !== null && stored.has(draft.id)
          ? Effect.succeed(draft.id)
          : newSectionId,
        (id) => ({ section: { ...draft, id }, externalId })
      )
    );
    const rows = yield* sealed.seal(
      ChatSidebarSections,
      saved.map(({ section, externalId }, position) => ({
        ...owner,
        id: section.id,
        externalId: externalId ?? null,
        type: section.type,
        name: section.name,
        emoji: section.emoji,
        position,
        collapsed: section.collapsed,
        createdAt: at,
        updatedAt: at,
      }))
    );
    const items = saved.flatMap(({ section }) =>
      section.conversationIds.map((conversationId) => ({
        accountId: owner.accountId,
        organizationId: owner.organizationId,
        sectionId: section.id,
        conversationId,
      }))
    );
    return { sections: saved.map(({ section }) => section), rows, items };
  });
