import { DialogFailure } from "@avazal/ui/components/dialog-frame/dialog-failure";
import { DialogFrameClose } from "@avazal/ui/components/dialog-frame/dialog-frame-close";
import { DialogFrameDescription } from "@avazal/ui/components/dialog-frame/dialog-frame-description";
import { DialogFrameHeader } from "@avazal/ui/components/dialog-frame/dialog-frame-header";
import { DialogFrameHeading } from "@avazal/ui/components/dialog-frame/dialog-frame-heading";
import { DialogFrameNote } from "@avazal/ui/components/dialog-frame/dialog-frame-note";
import { DialogFrameRoot } from "@avazal/ui/components/dialog-frame/dialog-frame-root";
import { DialogFrameTitle } from "@avazal/ui/components/dialog-frame/dialog-frame-title";

export const DialogFrame = Object.assign(DialogFrameRoot, {
  Close: DialogFrameClose,
  Description: DialogFrameDescription,
  Failure: DialogFailure,
  Header: DialogFrameHeader,
  Heading: DialogFrameHeading,
  Note: DialogFrameNote,
  Title: DialogFrameTitle,
});
