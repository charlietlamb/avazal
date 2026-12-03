import { createFileRoute } from "@tanstack/react-router";
import type { DesktopHandoff } from "@/components/desktop/handoff-client";
import { HandoffSignIn } from "@/components/desktop/handoff-sign-in";

const text = (value: unknown) => (typeof value === "string" ? value : "");

export const Route = createFileRoute("/desktop/sign-in")({
  validateSearch: (search): DesktopHandoff => ({
    client_id: text(search.client_id),
    code_challenge: text(search.code_challenge),
    code_challenge_method: text(search.code_challenge_method),
    state: text(search.state),
    flow: search.flow === "addAccount" ? "addAccount" : "signIn",
  }),
  head: () => ({ meta: [{ title: "Sign in · Avazal for Mac" }] }),
  component: SignInRoute,
});

function SignInRoute() {
  return <HandoffSignIn handoff={Route.useSearch()} />;
}
