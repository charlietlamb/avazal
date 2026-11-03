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
import { chatAccount } from "./schema/chat/accounts";
import { chatActivityDone } from "./schema/chat/activity-done";
import { chatConversationMember } from "./schema/chat/conversation-members";
import { chatConversation } from "./schema/chat/conversations";
import { chatDelivery } from "./schema/chat/deliveries";
import { chatDraft } from "./schema/chat/drafts";
import { chatEmoji } from "./schema/chat/emoji";
import { chatEvent } from "./schema/chat/events";
import { chatFile } from "./schema/chat/files";
import { chatLater } from "./schema/chat/later";
import { chatMember } from "./schema/chat/members";
import { chatMembership } from "./schema/chat/memberships";
import { chatMention } from "./schema/chat/mentions";
import { chatMessageFile } from "./schema/chat/message-files";
import { chatMessage } from "./schema/chat/messages";
import { chatOrg } from "./schema/chat/orgs";
import { chatPreferences } from "./schema/chat/preferences";
import { chatPresence } from "./schema/chat/presence";
import { chatRateBudget } from "./schema/chat/rate-budgets";
import { chatReaction } from "./schema/chat/reactions";
import {
  chatSidebarImport,
  chatSidebarSection,
  chatSidebarSectionItem,
} from "./schema/chat/sidebar-sections";
import { chatSyncState } from "./schema/chat/sync-states";
import { chatTaskView } from "./schema/chat/task-views";
import { chatThreadState } from "./schema/chat/thread-states";
import { chatUsergroup } from "./schema/chat/usergroups";
import { chatWorkspace } from "./schema/chat/workspaces";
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
export { chatAccount } from "./schema/chat/accounts";
export { chatActivityDone } from "./schema/chat/activity-done";
export { chatConversationMember } from "./schema/chat/conversation-members";
export { chatConversation } from "./schema/chat/conversations";
export { chatDelivery } from "./schema/chat/deliveries";
export { chatDraft } from "./schema/chat/drafts";
export { chatEmoji } from "./schema/chat/emoji";
export { chatEvent } from "./schema/chat/events";
export { chatFile } from "./schema/chat/files";
export { chatLater } from "./schema/chat/later";
export { chatMember } from "./schema/chat/members";
export { chatMembership } from "./schema/chat/memberships";
export { chatMention } from "./schema/chat/mentions";
export { chatMessageFile } from "./schema/chat/message-files";
export { chatMessage } from "./schema/chat/messages";
export { chatOrg } from "./schema/chat/orgs";
export { chatPreferences } from "./schema/chat/preferences";
export { chatPresence } from "./schema/chat/presence";
export { chatRateBudget } from "./schema/chat/rate-budgets";
export { chatReaction } from "./schema/chat/reactions";
export {
  chatSidebarImport,
  chatSidebarSection,
  chatSidebarSectionItem,
} from "./schema/chat/sidebar-sections";
export {
  CHAT_WORKSPACE_RESOURCE,
  chatSyncState,
  chatWorkspaceSyncRow,
} from "./schema/chat/sync-states";
export { chatTaskView } from "./schema/chat/task-views";
export { chatThreadState } from "./schema/chat/thread-states";
export { chatUsergroup } from "./schema/chat/usergroups";
export { chatWorkspace } from "./schema/chat/workspaces";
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
  chatAccount,
  chatActivityDone,
  chatConversationMember,
  chatConversation,
  chatDelivery,
  chatDraft,
  chatEmoji,
  chatEvent,
  chatFile,
  chatLater,
  chatMember,
  chatMembership,
  chatMention,
  chatMessageFile,
  chatMessage,
  chatOrg,
  chatPreferences,
  chatTaskView,
  chatPresence,
  chatRateBudget,
  chatReaction,
  chatSidebarImport,
  chatSidebarSection,
  chatSidebarSectionItem,
  chatSyncState,
  chatThreadState,
  chatUsergroup,
  chatWorkspace,
  dataKey,
};

export { chatBotGrant } from "./schema/chat/bot-grants";

export * from "./schema/chat/operations";
export { chatScheduledMetadata } from "./schema/chat/scheduled-metadata";
