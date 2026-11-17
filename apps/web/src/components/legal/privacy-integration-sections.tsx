import type { LegalSection } from "@/components/legal/legal-page";

const GOOGLE_USER_DATA_POLICY =
  "https://developers.google.com/terms/api-services-user-data-policy";

export const PRIVACY_INTEGRATION_SECTIONS: readonly LegalSection[] = [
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
];
