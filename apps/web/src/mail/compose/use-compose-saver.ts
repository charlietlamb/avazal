import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail/ai";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  createComposeDraft,
  removeComposeDraft,
  saveComposeDraft,
} from "@/mail/api/compose-api";
import { makeComposeSaver } from "@/mail/compose/compose-saver";
import { composeQuery, refreshMail } from "@/mail/data/mail-queries";
import type { MailSearchInput } from "@/mail/data/mail-search";
import { useLeaveGuard } from "@/mail/drafts/use-leave-guard";
import { patchSearch } from "@/mail/state/mail-navigation";
import { parseMailRoute } from "@/mail/state/mail-route";
import { useMailUiDispatch } from "@/mail/state/use-mail-ui";

export function useComposeSaver({
  draft,
  onError,
  prefill,
}: {
  readonly draft: ComposeDraft | null;
  readonly onError: (error: unknown) => void;
  readonly prefill: ComposeCreate | null;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigateTo = useNavigate();
  const dispatch = useMailUiDispatch();
  const mounted = useRef(false);

  const [saver] = useState(() =>
    makeComposeSaver({
      initial: draft,
      store: {
        create: (fields) =>
          createComposeDraft({ ...fields, accountId: prefill?.accountId }),
        save: saveComposeDraft,
        remove: removeComposeDraft,
      },
      onCreated: (created) => {
        queryClient.setQueryData(composeQuery(created.id).queryKey, created);
        const { compose } = parseMailRoute(
          router.state.location.search as MailSearchInput
        );
        if (mounted.current && compose === "new") {
          dispatch({ type: "composeCreated", id: created.id });
          navigateTo({
            to: ".",
            search: patchSearch({ compose: created.id }),
            replace: true,
          });
        }
        refreshMail(queryClient);
      },
      onError,
    })
  );

  useLeaveGuard(saver);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      saver.leave().then(() => refreshMail(queryClient));
    };
  }, [saver, queryClient]);

  return saver;
}
