import { Link } from "@tanstack/react-router";
import { LEGAL_UPDATED, PRIVACY_EMAIL } from "@/components/legal/legal-meta";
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
          Google Calendar, Google Contacts and Gmail Postmaster Tools data, only
          if you choose to connect them, as described below.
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
            have sent. Drafts are saved to your Gmail account and are only sent
            when you approve them.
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
    heading: "How we use Calendar, Contacts and Postmaster data",
    body: (
      <>
        <p>
          These permissions are optional. Avazal asks for each one only when you
          turn on the feature that needs it, and you can disconnect it at any
          time.
        </p>
        <ul>
          <li>
            Google Calendar (<code>calendar.readonly</code> and{" "}
            <code>calendar.events</code>): we read your events and free and busy
            times to show your calendar and suggest meeting times in drafts. We
            create, hold and update events only when you offer or accept a time,
            and send invitations only when you confirm.
          </li>
          <li>
            Google Contacts (<code>contacts.readonly</code> and{" "}
            <code>contacts.other.readonly</code>): we read names, email
            addresses and organizations to suggest recipients as you type and to
            show who you are writing to. We never change your contacts.
          </li>
          <li>
            Gmail Postmaster Tools (<code>postmaster.domain</code> and{" "}
            <code>postmaster.traffic.readonly</code>): we read delivery
            statistics for domains you manage, such as spam rate and
            authentication results, to show your sending health.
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
        <p>
          We share data only with service providers that help us run Avazal,
          under contracts that limit their use of it to providing that service:
        </p>
        <ul>
          <li>
            Cloud hosting and database providers, which store and process data
            on our behalf.
          </li>
          <li>
            AI model providers, which process email content to generate sorting
            decisions and drafts. They are contractually prohibited from
            training their models on your data and from retaining it beyond what
            is needed to return a result.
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
        Data is encrypted in transit and at rest. OAuth tokens and email content
        are stored with additional application-level encryption, and access to
        production systems is restricted and logged.
      </p>
    ),
  },
  {
    heading: "Retention and deletion",
    body: (
      <>
        <p>
          We keep your data for as long as your account is active. When you
          disconnect a Gmail account, we stop syncing it, revoke our access and
          delete the email data we stored for it within 30 days. When you delete
          your account, we delete your personal data within 30 days, except
          where we must keep records to meet legal obligations.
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
      updated={LEGAL_UPDATED}
    />
  );
}
