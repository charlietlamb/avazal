import type { Capability } from "@avazal/schema/mail/sending/deliverability";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import type { ErrorToast } from "@/errors/error-copy";
import { presentToast } from "@/errors/show-error-toast";

type ConnectResultRoute =
  | "/_authed/settings/mailboxes"
  | "/_authed/settings/sending-health";

export interface ConnectFailure {
  readonly capability: Capability | undefined;
  readonly error: string;
}

export function useConnectResultToast(
  from: ConnectResultRoute,
  toToast: (failure: ConnectFailure) => ErrorToast,
  retry?: () => void
) {
  const { capability, error } = useSearch({ from });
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
