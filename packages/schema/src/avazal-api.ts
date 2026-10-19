import { HttpApi } from "@effect/platform";
import {
  ComposeApi,
  DraftsApi,
  InboxApi,
  LabelsApi,
  MailEventsApi,
  WebhooksApi,
} from "./mail";
import { MailSettingsApi } from "./mail-settings";
import { OrganizationApi } from "./organization";
import { OutboxApi } from "./outbox-api";

export class AvazalApi extends HttpApi.make("avazal")
  .add(InboxApi)
  .add(LabelsApi)
  .add(DraftsApi)
  .add(ComposeApi)
  .add(OutboxApi)
  .add(MailEventsApi)
  .add(MailSettingsApi)
  .add(OrganizationApi)
  .add(WebhooksApi) {}
