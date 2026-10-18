import { ThreadId } from "@avazal/schema/mail";
import { createFileRoute } from "@tanstack/react-router";
import { ThreadReader } from "@/components/mail/thread-reader";
import { threadQuery } from "@/mail/mail-queries";

export const Route = createFileRoute("/_authed/mail/$view/$threadId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      threadQuery(ThreadId.make(params.threadId))
    ),
  component: ThreadRoute,
});

function ThreadRoute() {
  const { threadId } = Route.useParams();
  return <ThreadReader threadId={ThreadId.make(threadId)} />;
}
