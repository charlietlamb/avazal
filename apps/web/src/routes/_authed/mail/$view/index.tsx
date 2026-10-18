import { createFileRoute } from "@tanstack/react-router";
import { EmptyReader } from "@/components/mail/empty-reader";

export const Route = createFileRoute("/_authed/mail/$view/")({
  component: EmptyReader,
});
