import type { UpdateState } from "@avazal/schema/desktop/desktop";

export type UpdateEvent =
  | { readonly _tag: "Available"; readonly version: string }
  | { readonly _tag: "Progress"; readonly percent: number }
  | { readonly _tag: "Downloaded"; readonly version: string }
  | { readonly _tag: "Rejected"; readonly downloadUrl: string }
  | { readonly _tag: "Failed" };

export const IDLE_UPDATE: UpdateState = { status: "idle" };

export const nextUpdate = (
  current: UpdateState,
  event: UpdateEvent
): UpdateState => {
  switch (event._tag) {
    case "Available":
      return current.status === "ready" || current.status === "reinstall"
        ? current
        : { status: "downloading", version: event.version, percent: 0 };
    case "Progress":
      return current.status === "downloading"
        ? { ...current, percent: Math.round(event.percent) }
        : current;
    case "Downloaded":
      return { status: "ready", version: event.version };
    case "Rejected":
      return current.status === "downloading"
        ? {
            status: "reinstall",
            version: current.version,
            downloadUrl: event.downloadUrl,
          }
        : current;
    case "Failed":
      return current.status === "downloading" ? IDLE_UPDATE : current;
    default:
      return current;
  }
};
