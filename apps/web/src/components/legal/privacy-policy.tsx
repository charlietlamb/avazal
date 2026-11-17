import { Link } from "@tanstack/react-router";
import { PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import { LegalPage, type LegalSection } from "@/components/legal/legal-page";

const GOOGLE_USER_DATA_POLICY =
  "https://developers.google.com/terms/api-services-user-data-policy";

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
  {
    heading: "How we use Gmail data",
    body: (
      <>
        <p>
          When you connect a Gmail account, Avazal requests the{" "}
          <code>gmail.modify</code> permission. We use it only to provide
          features you can see and control in the app:
        </p>
        <ul>
          <li>
            Syncing your messages, threads and labels so Avazal can show and
            search them.
          </li>
          <li>Sorting and labelling incoming email.</li>
          <li>
            Writing draft replies in your own writing style, based on emails you
            have sent. Drafts are saved in Avazal and are only sent when you
            approve them.
          </li>
          <li>
            Sending email that you write or approve, from your own account.
          </li>
        </ul>
        <p>
          We do not use Gmail data for advertising, we do not sell it, and we do
          not use it to build or train AI or machine learning models that are
          shared across users. Any model of your writing style is specific to
          your account and is never used for anyone else.
        </p>
      </>
    ),
  },
  {
    heading: "How we use Calendar data",
    body: (
      <>
        <p>
          Calendar access is requested when you connect Gmail, and you can
          untick it on Google's consent screen. You can revoke it at any time
          from your Google Account permissions.
        </p>
        <ul>
          <li>
            Google Calendar (<code>calendar.events</code> and{" "}
            <code>calendar.calendarlist.readonly</code>): we read your calendar
            list and events to show your calendar and suggest meeting times in
            drafts. We create, hold and update events only when you offer or
            accept a time, and send invitations only when you confirm.
          </li>
        </ul>
        <p>
          We treat this data the same way as Gmail data: no advertising, no
          sale, and no training of AI models shared across users.
        </p>
      </>
    ),
  },
  {
    heading: "How we use Slack data",
    body: (
      <>
        <p>
          When you connect Slack, Avazal uses OAuth access to sync workspace,
          channel, member and message data and to perform actions such as
          sending messages and reactions on your behalf.
        </p>
        <p>
          On desktop, signing in to Slack also gives Avazal a Slack web session
          for full-history import and features such as saved items, synced
          drafts, sidebar preferences and live events. The session cookie is
          stored in the device's Chromium profile, and a web token is held in
          memory. Imported messages are sent to Avazal's servers for sync and
          storage. This session can read and act as your Slack user.
        </p>
        <p>
          Disconnecting attempts to revoke Slack OAuth access, but revocation
          can fail and is not the same as signing out of the desktop web session
          or other Slack sessions. Disconnecting the last account for a
          workspace deletes its chat rows and destroys its scope keys in the
          live database, subject to the cache and backup limits below.
        </p>
      </>
    ),
  },
  {
    heading: "Google API Services Limited Use",
    body: (
      <p>
        Avazal's use and transfer of information received from Google APIs to
        any other app will adhere to the{" "}
        <a href={GOOGLE_USER_DATA_POLICY} rel="noreferrer" target="_blank">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Avazal does not use Google
        Workspace API data to develop, improve or train generalized or
        non-personalized AI or machine learning models.
      </p>
    ),
  },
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
