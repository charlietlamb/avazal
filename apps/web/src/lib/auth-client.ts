import {
  genericOAuthClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const authClient = createAuthClient({
  plugins: [organizationClient(), genericOAuthClient()],
});

const { signIn } = authClient;

export const signInWithGoogle = () =>
  signIn.social({ provider: "google", callbackURL: "/" });

export const connectGmail = () =>
  authClient.oauth2.link({ providerId: "gmail", callbackURL: "/inbox" });

export const useSessionUserName = () =>
  authClient.useSession().data?.user.name ?? null;
