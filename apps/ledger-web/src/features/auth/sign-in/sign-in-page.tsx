import { EmailForm } from "@/features/auth/email-form";
import { GoogleButton } from "@/features/auth/google-button";
import { AuthScreen } from "@/features/auth/layout/auth-screen";

export function SignInPage() {
  return (
    <AuthScreen>
      <AuthScreen.Mark />
      <AuthScreen.Heading title="Sign in to Avazal" />
      <AuthScreen.Actions>
        <GoogleButton variant="primary" />
        <AuthScreen.Divider />
        <EmailForm label="Continue with email" variant="outline" />
      </AuthScreen.Actions>
    </AuthScreen>
  );
}
