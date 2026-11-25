import { DatabuddyProvider } from "@databuddy/sdk/react";
import { authClient } from "@/lib/auth/auth-client";
import { desktop } from "@/lib/desktop/desktop";

const CLIENT_ID = import.meta.env.VITE_DATABUDDY_CLIENT_ID as
  | string
  | undefined;

const AUTOCAPTURE = { webVitals: true, errors: true, outgoingLinks: true };

type SessionUser = NonNullable<
  ReturnType<typeof authClient.useSession>["data"]
>["user"];

const profileOf = (user: SessionUser | undefined) =>
  user === undefined
    ? null
    : { id: user.id, traits: { email: user.email, name: user.name } };

export function WebsiteAnalytics({ replay }: { readonly replay: boolean }) {
  const session = authClient.useSession();
  if (desktop !== null || CLIENT_ID === undefined || CLIENT_ID === "") {
    return null;
  }
  return (
    <DatabuddyProvider
      autocapture={AUTOCAPTURE}
      clientId={CLIENT_ID}
      replay={replay}
      user={session.isPending ? undefined : profileOf(session.data?.user)}
      userPending={session.isPending}
    />
  );
}
