import { createFileRoute } from "@tanstack/react-router";
import { Inbox } from "@/components/inbox/inbox";

export const Route = createFileRoute("/_authed/inbox")({ component: Inbox });
