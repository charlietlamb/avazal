import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const authClient = createAuthClient({
  plugins: [organizationClient()],
});

const { signIn } = authClient;

export const signInWithGoogle = () =>
  signIn.social({ provider: "google", callbackURL: "/" });
