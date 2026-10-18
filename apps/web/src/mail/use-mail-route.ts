import { DraftId, ThreadId } from "@avazal/schema/mail";
import { useMatch, useParams, useSearch } from "@tanstack/react-router";
import { DEFAULT_VIEW, isViewId, type ViewId } from "@/mail/views";

export interface MailRoute {
  readonly composing: boolean;
  readonly draftId: DraftId | null;
  readonly threadId: ThreadId | null;
  readonly view: ViewId;
}

export function useMailRoute(): MailRoute {
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false });
  const compose = useMatch({
    from: "/_authed/mail/$view/compose",
    shouldThrow: false,
  });
  const view =
    params.view && isViewId(params.view) ? params.view : DEFAULT_VIEW;
  return {
    view,
    threadId: params.threadId ? ThreadId.make(params.threadId) : null,
    composing: compose !== undefined,
    draftId:
      "draft" in search && search.draft ? DraftId.make(search.draft) : null,
  };
}
