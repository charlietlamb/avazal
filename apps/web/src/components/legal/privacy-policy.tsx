import { Link } from "@tanstack/react-router";
import { PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import { LegalPage, type LegalSection } from "@/components/legal/legal-page";
import { PRIVACY_INTEGRATION_SECTIONS } from "@/components/legal/privacy-integration-sections";

const SECTIONS: readonly LegalSection[] = [
  {
    heading: "Who we are",
    body: (
      <p>
        Avazal ("we", "us") operates avazal.com and the Avazal web application.
        This policy explains what information we collect when you use Avazal,
        how we use it, and the choices you have. Questions can be sent to{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>.
      </p>
    ),
  },
  {
    heading: "Information we collect",
    body: (
      <ul>
        <li>
          Account information: your name, email address and profile picture from
          Google when you sign in with Google.
        </li>
        <li>
          Organization information: the organization you create or join, its
          members and their roles.
        </li>
        <li>
          Gmail data, only if you choose to connect a Gmail account: message
          headers, message bodies, labels, threads and drafts, as described in
          the next section.
        </li>
        <li>
          Google Calendar data, only if you choose to connect it, as described
          below.
        </li>
        <li>
          Usage and technical information: log data such as IP address, browser
          type, pages visited and error reports, used to operate and secure the
          service.
        </li>
      </ul>
    ),
  },
  ...PRIVACY_INTEGRATION_SECTIONS,
  {
    heading: "Who can see your data",
    body: (
      <>
        <p>
          Our staff do not read your email. A person may access specific
          messages only with your explicit permission, when needed for security
          purposes such as investigating abuse, or to comply with applicable
          law.
        </p>
        <p>Service providers process data to help us run Avazal, including:</p>
        <ul>
          <li>
            Cloud hosting and database providers, which store and process data
            on our behalf.
          </li>
          <li>
            Typesafe, which receives sender and recipient details, subject,
            snippet, up to 4,000 characters of message body, excerpts from up to
            three earlier messages, and account and relationship context for
            inbox sorting. Sorting is part of email sync, not controlled by the
            draft-generation setting.
          </li>
          <li>
            Anthropic, which processes email content and context for reply
            drafts and meeting-related features. We do not guarantee zero
            retention or no training by every AI provider. Typesafe's retention
            and training terms have not yet been verified; we cannot promise a
            retention limit for its processing.
          </li>
          <li>
            Email delivery providers, for account and notification emails.
          </li>
        </ul>
        <p>
          We may also disclose information if required by law or to protect the
          rights and safety of our users.
        </p>
      </>
    ),
  },
  {
    heading: "Security",
    body: (
      <p>
        Email content uses application-level encryption with per-scope data keys
        wrapped by a shared AWS KMS key. OAuth tokens use separate
        application-level encryption. KMS key unwrap requests are not a record
        of every data read: servers cache opened keys for 15 minutes. We do not
        currently provide a complete production data-access audit log.
      </p>
    ),
  },
  {
    heading: "Retention and deletion",
    body: (
      <>
        <p>
          When you disconnect a Gmail account, we stop syncing it and attempt to
          revoke Google access, but revocation can fail. Removing a mailbox
          destroys its scope keys in the live database; its stored mail rows are
          not purged. Attachments use organization keys and are not erased by
          destroying a mailbox key. Other servers may cache keys for up to 15
          minutes, with a further two-minute memory-wipe grace period. Backups
          may retain wrapped keys and allow recovery while the shared KMS key
          remains available. We do not currently offer self-service account or
          organization deletion or an automatic 30-day deletion guarantee.
          Contact us to request deletion and discuss what can be removed and
          what remains in backups.
        </p>
        <p>
          You can also revoke Avazal's access at any time from your{" "}
          <a
            href="https://myaccount.google.com/permissions"
            rel="noreferrer"
            target="_blank"
          >
            Google Account permissions
          </a>
          , or email us to request deletion.
        </p>
      </>
    ),
  },
  {
    heading: "Your rights",
    body: (
      <p>
        Depending on where you live, you may have the right to access, correct,
        export or delete your personal data, and to object to or restrict how we
        process it. To exercise these rights, email{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>. You can also
        complain to your local data protection authority.
      </p>
    ),
  },
  {
    heading: "Changes to this policy",
    body: (
      <p>
        We will post any changes on this page and update the date above. If a
        change materially affects how we use Gmail data, we will ask for your
        consent before applying it. See also our{" "}
        <Link to="/terms">Terms of Service</Link>.
      </p>
    ),
  },
];

export function PrivacyPolicy() {
  return (
    <LegalPage
      intro={
        <p>
          Avazal is built to work with your email, so we treat that data
          carefully. This page explains exactly what we access and why.
        </p>
      }
      sections={SECTIONS}
      title="Privacy Policy"
      updated="17 November 2026"
    />
  );
}
