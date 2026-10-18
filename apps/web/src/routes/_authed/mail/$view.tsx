import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { MailWorkspace } from "@/components/mail/mail-workspace";
import { viewThreadsQuery } from "@/mail/mail-queries";
import { isViewId, type ViewId } from "@/mail/views";

export const Route = createFileRoute("/_authed/mail/$view")({
  params: {
    parse: ({ view }): { view: ViewId } => {
      if (!isViewId(view)) {
        throw notFound();
      }
      return { view };
    },
    stringify: ({ view }) => ({ view }),
  },
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(viewThreadsQuery(params.view)),
  component: ViewLayout,
});

function ViewLayout() {
  const { view } = Route.useParams();
  return (
    <MailWorkspace view={view}>
      <Outlet />
    </MailWorkspace>
  );
}
