import {
  LAUNCH_TRACKER_FILE,
  PILOT_PLAN_FILE,
} from "@avazal/fixtures/chat-board-surfaces";
import type { ConversationTab } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";

export const FIXTURE_TAB_TITLES: Readonly<Record<string, string | null>> = {
  [PILOT_PLAN_FILE.id]: "Pilot plan",
  F0TODO: "Todo",
  F0PLANNING: "Planning",
  F0PRDCONTRACTS: "PRD: Contracts",
  F0RETRO: "Retro notes",
  F0HIRING: "Hiring loop",
  F0SPRINT: "Sprint board",
  F0BRAND: "Brand refresh",
  F0UNTITLED: null,
};

const untitledCanvas = (fileId: string): ConversationTab => ({
  kind: "canvas",
  label: "",
  fileId: ExternalId.make(fileId),
});

export const FIXTURE_TABS: Readonly<
  Record<string, readonly ConversationTab[]>
> = {
  C0DESIGN: [
    untitledCanvas(PILOT_PLAN_FILE.id),
    { kind: "list", label: "Launch tracker", fileId: LAUNCH_TRACKER_FILE.id },
    { kind: "list", label: "", fileId: ExternalId.make("F0SPRINT") },
    { kind: "files", label: "Files", fileId: null },
    { kind: "pins", label: "Pins", fileId: null },
    untitledCanvas("F0TODO"),
    untitledCanvas("F0PLANNING"),
    untitledCanvas("F0PRDCONTRACTS"),
    untitledCanvas("F0RETRO"),
    untitledCanvas("F0HIRING"),
    untitledCanvas("F0BRAND"),
    untitledCanvas("F0UNTITLED"),
  ],
};
