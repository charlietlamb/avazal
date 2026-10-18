import { Link } from "@tanstack/react-router";
import { LEGAL_UPDATED, PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import { LegalPage, type LegalSection } from "@/components/legal/legal-page";

const SECTIONS: readonly LegalSection[] = [
  {
    heading: "Agreement",
    body: (
      <p>
        These terms govern your use of avazal.com and the Avazal web
        application. By creating an account or using Avazal, you agree to them.
        If you use Avazal on behalf of an organization, you confirm you are
        authorized to accept these terms for it.
      </p>
    ),
  },
  {
    heading: "Your account",
    body: (
      <p>
        You sign in with Google and are responsible for activity under your
        account. Keep your Google account secure and tell us promptly at{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a> if you believe
        it has been compromised.
      </p>
    ),
  },
  {
    heading: "Connected email accounts",
    body: (
      <>
        <p>
          You may connect a Gmail account so Avazal can sync, sort and draft
          email for you. You can disconnect it at any time. Avazal only sends
          email that you write or approve.
        </p>
        <p>
          You remain responsible for email sent from your account, including
          drafts written by Avazal that you approve. Review drafts before
          sending them.
        </p>
      </>
    ),
  },
  {
    heading: "Acceptable use",
    body: (
      <ul>
        <li>Do not use Avazal to send spam, phishing or unlawful content.</li>
        <li>
          Do not attempt to access other users' data or disrupt the service.
        </li>
        <li>
          Do not reverse engineer, resell or misuse the service or its APIs.
        </li>
        <li>
          Comply with Google's terms and all laws that apply to your email.
        </li>
      </ul>
    ),
  },
  {
    heading: "Your content",
    body: (
      <p>
        You keep ownership of your email and other content. You give us
        permission to process it only as needed to provide Avazal to you, as
        described in our <Link to="/privacy">Privacy Policy</Link>.
      </p>
    ),
  },
  {
    heading: "AI-generated content",
    body: (
      <p>
        Avazal uses AI to sort email and suggest drafts. Suggestions can be
        wrong or incomplete, so check them before relying on or sending them.
      </p>
    ),
  },
  {
    heading: "Availability and changes",
    body: (
      <p>
        We work to keep Avazal available but do not guarantee uninterrupted
        service. We may change or discontinue features, and will give reasonable
        notice of changes that materially affect you.
      </p>
    ),
  },
  {
    heading: "Termination",
    body: (
      <p>
        You can stop using Avazal and delete your account at any time. We may
        suspend or close accounts that breach these terms. On closure we delete
        your data as described in the Privacy Policy.
      </p>
    ),
  },
  {
    heading: "Disclaimers and liability",
    body: (
      <p>
        Avazal is provided "as is" to the extent permitted by law. We are not
        liable for indirect or consequential losses, and our total liability is
        limited to the amount you paid us in the 12 months before the claim.
        Nothing in these terms limits liability that cannot be limited by law.
      </p>
    ),
  },
  {
    heading: "Governing law",
    body: (
      <p>
        These terms are governed by the laws of England and Wales, and the
        courts of England and Wales have exclusive jurisdiction.
      </p>
    ),
  },
  {
    heading: "Contact",
    body: (
      <p>
        Questions about these terms can be sent to{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>.
      </p>
    ),
  },
];

export function TermsOfService() {
  return (
    <LegalPage
      intro={<p>The rules for using Avazal, written as plainly as we can.</p>}
      sections={SECTIONS}
      title="Terms of Service"
      updated={LEGAL_UPDATED}
    />
  );
}
