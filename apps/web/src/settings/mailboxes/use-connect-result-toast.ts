import type { Capability } from "@avazal/schema/providers/capability";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import type { ErrorToast } from "@/errors/error-copy";
import { presentToast } from "@/errors/show-error-toast";

export interface ConnectFailure {
  readonly capability: Capability | undefined;
  readonly error: string;
}

export function useConnectResultToast(
  toToast: (failure: ConnectFailure) => ErrorToast,
  retry?: () => void
) {
  const { capability, error } = useSearch({
    from: "/_authed/settings/mailboxes",
  });
  const navigate = useNavigate();
  const show = useEffectEvent((failure: ConnectFailure) =>
    presentToast(toToast(failure), retry)
  );
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    show({ capability, error });
    navigate({ to: ".", search: {}, replace: true });
  }, [capability, error, navigate]);
}
