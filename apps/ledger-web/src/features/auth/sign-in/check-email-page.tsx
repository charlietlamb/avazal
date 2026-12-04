import { getRouteApi, Link } from "@tanstack/react-router";
import {
  envelopeGlyph,
  gmailGlyph,
} from "@/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/components/icon/icon";
import { authButtonClass } from "@/features/auth/auth-button-class";
import { AuthScreen } from "@/features/auth/layout/auth-screen";
import { ResendLink } from "@/features/auth/sign-in/resend-link";

const routeApi = getRouteApi("/sign-in/check-email");

const GMAIL_URL = "https://mail.google.com/mail/u/0/#search/from%3Aavazal";

export function CheckEmailPage() {
  const { email, sentAt } = routeApi.useSearch();

  return (
    <AuthScreen>
      <AuthScreen.Badge glyph={envelopeGlyph} size={20} />
      <AuthScreen.Heading title="Check your email">
        {`Sign-in link sent to ${email}`}
      </AuthScreen.Heading>
      <AuthScreen.Actions>
        <a
          className={authButtonClass("outline")}
          href={GMAIL_URL}
          rel="noreferrer"
          target="_blank"
        >
          <Icon glyph={gmailGlyph} height={12} />
          Open Gmail
        </a>
        <div className="flex h-7 shrink-0 items-center justify-between text-label/4.5">
          <Link
            className="text-ink-muted outline-none hover:text-ink focus-visible:text-ink"
            to="/sign-in"
          >
            Use a different email
          </Link>
          <ResendLink email={email} sentAt={sentAt} />
        </div>
      </AuthScreen.Actions>
    </AuthScreen>
  );
}
