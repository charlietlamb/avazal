import { aiSettings } from "./schema/ai/ai-settings";
import { mailClassification } from "./schema/ai/classifications";
import { composeDraft } from "./schema/ai/compose-drafts";
import { mailDraft } from "./schema/ai/drafts";
import { senderOverride } from "./schema/ai/sender-overrides";
import { smartLabelAssignment } from "./schema/ai/smart-label-assignments";
import { smartLabelOverride } from "./schema/ai/smart-label-overrides";
import { smartLabel } from "./schema/ai/smart-labels";
import { account } from "./schema/auth/accounts";
import { invitation } from "./schema/auth/invitations";
import { memberDeparture } from "./schema/auth/member-departures";
import { member } from "./schema/auth/members";
import { organization } from "./schema/auth/organizations";
import { session } from "./schema/auth/sessions";
import { user } from "./schema/auth/users";
import { verification } from "./schema/auth/verifications";
import { calendarCalendar } from "./schema/calendar/calendars";
import { calendarEvent } from "./schema/calendar/events";
import * as chat from "./schema/chat";
import { contactEmail } from "./schema/contacts/contact-emails";
import { contactInteraction } from "./schema/contacts/contact-interactions";
import { contact } from "./schema/contacts/contacts";
import { peopleProfile } from "./schema/contacts/people-profiles";
import { dataKey } from "./schema/crypto/data-keys";
import {
  documentBinding,
  documentDraft,
  documentRevision,
  documentSyncOperation,
  fileNode,
} from "./schema/documents/documents";
import { mailAccount } from "./schema/mail/accounts";
import { mailDeliveryFailure } from "./schema/mail/delivery-failures";
import { mailEvent } from "./schema/mail/events";
import { mailLabel } from "./schema/mail/labels";
import { mailMessageBody } from "./schema/mail/message-bodies";
import { mailMessageLabel } from "./schema/mail/message-labels";
import { mailMessage } from "./schema/mail/messages";
import { mailOutbox } from "./schema/mail/outbox";
import { mailPendingChange } from "./schema/mail/pending-changes";
import { mailRecipientSuppression } from "./schema/mail/recipient-suppressions";
import { mailSendingDomain } from "./schema/mail/sending-domains";
import { googleSyncState } from "./schema/mail/sync-states";
import { mailThread } from "./schema/mail/threads";
import { calendarHold } from "./schema/scheduling/holds";
import { schedulingPreferences } from "./schema/scheduling/preferences";

export { aiSettings } from "./schema/ai/ai-settings";
export { mailClassification } from "./schema/ai/classifications";
export { composeDraft } from "./schema/ai/compose-drafts";
export { mailDraft } from "./schema/ai/drafts";
export { senderOverride } from "./schema/ai/sender-overrides";
export { smartLabelAssignment } from "./schema/ai/smart-label-assignments";
export { smartLabelOverride } from "./schema/ai/smart-label-overrides";
export { smartLabel } from "./schema/ai/smart-labels";
export { account } from "./schema/auth/accounts";
export { invitation } from "./schema/auth/invitations";
export { memberDeparture } from "./schema/auth/member-departures";
export { member } from "./schema/auth/members";
export { organization } from "./schema/auth/organizations";
export { session } from "./schema/auth/sessions";
export { user } from "./schema/auth/users";
export { verification } from "./schema/auth/verifications";
export { calendarCalendar } from "./schema/calendar/calendars";
export { calendarEvent } from "./schema/calendar/events";
export * from "./schema/chat";
export { contactEmail } from "./schema/contacts/contact-emails";
export { contactInteraction } from "./schema/contacts/contact-interactions";
export { contact } from "./schema/contacts/contacts";
export { peopleProfile } from "./schema/contacts/people-profiles";
export { dataKey } from "./schema/crypto/data-keys";
export {
  documentBinding,
  documentDraft,
  documentRevision,
  documentSyncOperation,
  fileNode,
} from "./schema/documents/documents";
export { mailAccount } from "./schema/mail/accounts";
export { mailDeliveryFailure } from "./schema/mail/delivery-failures";
export { mailEvent } from "./schema/mail/events";
export { mailLabel } from "./schema/mail/labels";
export { mailMessageBody } from "./schema/mail/message-bodies";
export { mailMessageLabel } from "./schema/mail/message-labels";
export { mailMessage } from "./schema/mail/messages";
export { mailOutbox } from "./schema/mail/outbox";
export { mailPendingChange } from "./schema/mail/pending-changes";
export { mailRecipientSuppression } from "./schema/mail/recipient-suppressions";
export { mailSendingDomain } from "./schema/mail/sending-domains";
export {
  GMAIL_RESOURCE,
  gmailSyncRow,
  googleSyncState,
} from "./schema/mail/sync-states";
export { mailThread } from "./schema/mail/threads";
export { calendarHold } from "./schema/scheduling/holds";
export { schedulingPreferences } from "./schema/scheduling/preferences";

export const schema = {
  ...chat,
  fileNode,
  documentRevision,
  documentDraft,
  documentBinding,
  documentSyncOperation,
  account,
  invitation,
  member,
  memberDeparture,
  organization,
  session,
  user,
  verification,
  mailAccount,
  mailEvent,
  mailLabel,
  mailMessage,
  mailMessageBody,
  mailMessageLabel,
  mailPendingChange,
  mailOutbox,
  mailDeliveryFailure,
  mailRecipientSuppression,
  mailSendingDomain,
  googleSyncState,
  mailThread,
  mailClassification,
  senderOverride,
  smartLabel,
  smartLabelAssignment,
  smartLabelOverride,
  aiSettings,
  mailDraft,
  composeDraft,
  contact,
  contactEmail,
  peopleProfile,
  contactInteraction,
  calendarCalendar,
  calendarEvent,
  schedulingPreferences,
  calendarHold,
  dataKey,
};
