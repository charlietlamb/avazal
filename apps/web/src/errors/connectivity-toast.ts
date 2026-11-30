import {
  type FailureToast,
  showFailureToast,
} from "@avazal/ui/components/toast/show-failure-toast";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import type { ErrorToast } from "@/errors/error-copy";
import type {
  Connectivity,
  ConnectivityStatus,
} from "@/lib/network/connectivity";

export const CONNECTIVITY_TOAST_ID = "connectivity";

type Outage = Extract<ConnectivityStatus, "unreachable" | "offline">;

const OUTAGE_COPY: Record<Outage, Omit<FailureToast, "id">> = {
  unreachable: {
    title: "Can't reach Avazal",
    detail: "Reconnecting automatically.",
  },
  offline: {
    title: "You're offline",
    detail: "Avazal reconnects when you're back online.",
  },
};

interface ToastSurface {
  readonly dismiss: (id: string) => void;
  readonly show: (toast: FailureToast) => void;
}

const SURFACE: ToastSurface = {
  dismiss: panelToasts.dismiss,
  show: showFailureToast,
};

export const makeConnectivityToast = (
  connectivity: Pick<Connectivity, "recheck" | "status" | "subscribe">,
  surface: ToastSurface = SURFACE
) => {
  let outageShown = false;
  const retry = () => {
    connectivity
      .recheck()
      .then(showOutage)
      .catch(() => undefined);
  };
  const showOutage = () => {
    const status = connectivity.status();
    if (status !== "unreachable" && status !== "offline") {
      return;
    }
    outageShown = true;
    surface.show({
      ...OUTAGE_COPY[status],
      id: CONNECTIVITY_TOAST_ID,
      action:
        status === "unreachable" ? { label: "Retry", run: retry } : undefined,
    });
  };
  connectivity.subscribe(() => {
    if (connectivity.status() === "online" && outageShown) {
      outageShown = false;
      surface.dismiss(CONNECTIVITY_TOAST_ID);
      return;
    }
    showOutage();
  });
  return {
    actionFailed: (shown: ErrorToast, rerun?: () => void) => {
      if (outageShown) {
        return;
      }
      surface.show({
        id: CONNECTIVITY_TOAST_ID,
        title: shown.title,
        detail: shown.description ?? undefined,
        action: rerun && { label: "Retry", run: rerun },
      });
    },
  };
};
