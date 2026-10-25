import type { ConversationTab } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";

export const PILOT_PLAN_ID = ExternalId.make("F0PILOTPLAN");
export const LAUNCH_TRACKER_ID = ExternalId.make("F0Q4TRACKER");

export const FIXTURE_TABS: Readonly<
  Record<string, readonly ConversationTab[]>
> = {
  C0DESIGN: [
    { kind: "canvas", label: "Pilot plan", fileId: PILOT_PLAN_ID },
    { kind: "list", label: "Q4 launch tracker", fileId: LAUNCH_TRACKER_ID },
    { kind: "files", label: "Files", fileId: null },
    { kind: "pins", label: "Pins", fileId: null },
  ],
};
