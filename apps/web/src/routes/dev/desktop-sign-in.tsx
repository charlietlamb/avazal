import { createFileRoute } from "@tanstack/react-router";
import { DesktopSignIn } from "@/components/auth/desktop-sign-in";

export const Route = createFileRoute("/dev/desktop-sign-in")({
  component: DesktopSignIn,
});
