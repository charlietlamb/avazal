import { ShareableRef } from "@avazal/schema/access/object-ref";
import { createFileRoute } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { SHARE_STATES, type ShareFixture } from "@/components/dev/dev-states";
import { SharePreviewPage } from "@/components/dev/share/share-preview-page";

const isState = (value: unknown): value is ShareFixture =>
  SHARE_STATES.some((state) => state === value);

const decodeRef = Schema.decodeUnknownOption(ShareableRef);

export const Route = createFileRoute("/dev/share")({
  validateSearch: (search: {
    readonly id?: unknown;
    readonly kind?: unknown;
    readonly state?: unknown;
  }): {
    readonly id?: string;
    readonly kind?: string;
    readonly state: ShareFixture;
  } => ({
    state: isState(search.state) ? search.state : "owner",
    ...(typeof search.kind === "string" ? { kind: search.kind } : {}),
    ...(typeof search.id === "string" ? { id: search.id } : {}),
  }),
  component: DevShareRoute,
});

function DevShareRoute() {
  const { id, kind, state } = Route.useSearch();
  const live = Option.getOrNull(decodeRef({ _tag: kind, id }));
  return (
    <SharePreviewPage
      key={live === null ? state : `${live._tag}:${live.id}`}
      live={live}
      state={state}
    />
  );
}
