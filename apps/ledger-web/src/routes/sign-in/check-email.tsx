import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CheckEmailPage } from "@/features/auth/sign-in/check-email-page";

export const Route = createFileRoute("/sign-in/check-email")({
  validateSearch: z.object({
    email: z.string().catch(""),
    sentAt: z.string().catch(() => new Date().toISOString()),
  }),
  component: CheckEmailPage,
});
