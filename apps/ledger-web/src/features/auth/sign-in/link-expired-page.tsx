import { getRouteApi } from "@tanstack/react-router";
import { EmailForm } from "@/features/auth/email-form";
import { GoogleButton } from "@/features/auth/google-button";
import { AuthScreen } from "@/features/auth/layout/auth-screen";

const routeApi = getRouteApi("/sign-in/expired");

export function LinkExpiredPage() {
  const { email } = routeApi.useSearch();

  return (
    <AuthScreen>
      <AuthScreen.Mark />
      <AuthScreen.Heading title="This link has expired" />
      <AuthScreen.Actions>
        <EmailForm
          defaultEmail={email}
          label="Send a new link"
          variant="primary"
        />
        <AuthScreen.Divider />
        <GoogleButton variant="outline" />
      </AuthScreen.Actions>
    </AuthScreen>
  );
}
