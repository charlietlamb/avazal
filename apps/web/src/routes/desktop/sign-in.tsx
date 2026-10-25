import { createFileRoute } from "@tanstack/react-router";
import {
  type DesktopHandoff,
  DesktopSignIn,
} from "@/components/desktop/desktop-handoff";

const text = (value: unknown) => (typeof value === "string" ? value : "");

export const Route = createFileRoute("/desktop/sign-in")({
  head: () => ({ meta: [{ title: "Sign in · Avazal for Mac" }] }),
  validateSearch: (search): DesktopHandoff => ({
    client_id: text(search.client_id),
    code_challenge: text(search.code_challenge),
    code_challenge_method: text(search.code_challenge_method),
    state: text(search.state),
    flow: search.flow === "addAccount" ? "addAccount" : "signIn",
  }),
  ssr: false,
  component: SignInRoute,
});

function SignInRoute() {
  return <DesktopSignIn handoff={Route.useSearch()} />;
}
