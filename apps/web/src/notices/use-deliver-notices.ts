import type { Notice } from "@avazal/schema/chat/notices/notice";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { deliverNotice } from "@/notices/deliver-notice";
import { opener } from "@/notices/use-notices";

export const NOTICE_POLL = 60_000;

export function useDeliverNotices(notices: readonly Notice[] | undefined) {
  const router = useRouter();
  useEffect(() => {
    for (const notice of notices ?? []) {
      deliverNotice(notice, opener(router, notice));
    }
  }, [notices, router]);
}
