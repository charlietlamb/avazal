import type { RecentPage } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";

export const SEED_SCREEN = 50;
export const SEED_PAGE_SIZE = 100;
const SEED_MAX_CALLS = 30;

export interface SeedPlan {
  readonly calls: number;
  readonly excluded: readonly ExternalId[];
  readonly exhausted: boolean;
  readonly members: ReadonlySet<ExternalId>;
  readonly oldest: ReadonlyMap<ExternalId, Date>;
  readonly page: number;
  readonly seen: ReadonlyMap<ExternalId, ReadonlySet<ExternalId>>;
}

export interface SeedOutcome {
  readonly conversationId: ExternalId;
  readonly exhausted: boolean;
  readonly oldest: Date | null;
}

export const startSeed = (
  members: ReadonlySet<ExternalId>,
  alreadySeeded: readonly ExternalId[]
): SeedPlan => ({
  calls: 0,
  excluded: [...alreadySeeded],
  exhausted: false,
  members,
  oldest: new Map(),
  page: 1,
  seen: new Map(),
});

export const seedDone = (plan: SeedPlan) =>
  plan.exhausted ||
  plan.calls >= SEED_MAX_CALLS ||
  [...plan.members].every((id) => plan.excluded.includes(id));

const isFull = (plan: SeedPlan, conversationId: ExternalId) =>
  !plan.members.has(conversationId) ||
  (plan.seen.get(conversationId)?.size ?? 0) >= SEED_SCREEN;

export const advanceSeed = (plan: SeedPlan, page: RecentPage): SeedPlan => {
  const seen = new Map(plan.seen);
  const oldest = new Map(plan.oldest);
  for (const match of page.matches) {
    seen.set(
      match.conversationId,
      new Set([...(seen.get(match.conversationId) ?? []), match.messageId])
    );
    const current = oldest.get(match.conversationId);
    if (current === undefined || match.sentAt < current) {
      oldest.set(match.conversationId, match.sentAt);
    }
  }
  const counted: SeedPlan = { ...plan, seen, oldest, calls: plan.calls + 1 };
  const lastPage = page.matches.length === 0 || plan.page >= page.pages;
  if (lastPage) {
    return { ...counted, exhausted: true };
  }
  const filled = [
    ...new Set(page.matches.map((match) => match.conversationId)),
  ].filter(
    (conversationId) =>
      !plan.excluded.includes(conversationId) && isFull(counted, conversationId)
  );
  return filled.length === 0
    ? { ...counted, page: plan.page + 1 }
    : { ...counted, excluded: [...plan.excluded, ...filled], page: 1 };
};

export const seedOutcomes = (plan: SeedPlan): readonly SeedOutcome[] =>
  [...plan.members].flatMap((conversationId) => {
    const full = (plan.seen.get(conversationId)?.size ?? 0) >= SEED_SCREEN;
    const exhausted = plan.exhausted && !plan.excluded.includes(conversationId);
    return full || exhausted
      ? [
          {
            conversationId,
            exhausted: exhausted && !full,
            oldest: plan.oldest.get(conversationId) ?? null,
          },
        ]
      : [];
  });
