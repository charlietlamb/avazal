import { AuthActions } from "@/features/auth/layout/auth-actions";
import { AuthBadge } from "@/features/auth/layout/auth-badge";
import { AuthDivider } from "@/features/auth/layout/auth-divider";
import { AuthHeading } from "@/features/auth/layout/auth-heading";
import { AuthMark } from "@/features/auth/layout/auth-mark";
import { AuthScreenRoot } from "@/features/auth/layout/auth-screen-root";
import { AuthSignedIn } from "@/features/auth/layout/auth-signed-in";

export const AuthScreen = Object.assign(AuthScreenRoot, {
  Actions: AuthActions,
  Badge: AuthBadge,
  Divider: AuthDivider,
  Heading: AuthHeading,
  Mark: AuthMark,
  SignedIn: AuthSignedIn,
});
