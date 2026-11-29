import { ShareToken } from "@avazal/schema/refs/viewable-share";
import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";
import { SharedPage } from "@/viewables/shared/shared-page";
import { SharedUnavailable } from "@/viewables/shared/shared-unavailable";

const isToken = Schema.is(ShareToken);

export const Route = createFileRoute("/share/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Avazal" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedRoute,
});

function SharedRoute() {
  const { token } = Route.useParams();
  return (
    <main className="flex h-dvh min-h-0 w-full min-w-0 flex-col bg-panel">
      {isToken(token) ? <SharedPage token={token} /> : <SharedUnavailable />}
    </main>
  );
}
