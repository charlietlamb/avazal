import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { LinkExpiredPage } from "@/features/auth/sign-in/link-expired-page";

export const Route = createFileRoute("/sign-in/expired")({
  validateSearch: z.object({ email: z.string().catch("") }),
  component: LinkExpiredPage,
});
