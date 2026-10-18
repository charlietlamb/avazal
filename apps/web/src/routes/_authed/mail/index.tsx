import { createFileRoute, redirect } from "@tanstack/react-router";
import { DEFAULT_VIEW } from "@/mail/views";

export const Route = createFileRoute("/_authed/mail/")({
  beforeLoad: ({ context }) => {
    if (context.authenticated) {
      throw redirect({ to: "/mail/$view", params: { view: DEFAULT_VIEW } });
    }
  },
});
