import { DraftId, ThreadId } from "@avazal/schema/mail";
import { useRouterState } from "@tanstack/react-router";
import { DEFAULT_VIEW, isViewId, type ViewId } from "@/mail/views";

export interface MailRoute {
  readonly composing: boolean;
  readonly draftId: DraftId | null;
  readonly threadId: ThreadId | null;
  readonly view: ViewId;
}

const COMPOSE_SEGMENT = "compose";

export const parseMailRoute = (
  pathname: string,
  search: Readonly<Record<string, unknown>>
): MailRoute => {
  const [, , rawView, rawLeaf] = pathname.split("/");
  const composing = rawLeaf === COMPOSE_SEGMENT;
  const draft = search.draft;
  return {
    view: rawView && isViewId(rawView) ? rawView : DEFAULT_VIEW,
    threadId: rawLeaf && !composing ? ThreadId.make(rawLeaf) : null,
    composing,
    draftId:
      composing && typeof draft === "string" && draft
        ? DraftId.make(draft)
        : null,
  };
};

export function useMailRoute(): MailRoute {
  const location = useRouterState({ select: (state) => state.location });
  return parseMailRoute(location.pathname, location.search);
}
