import { ComposerFrameBar } from "@avazal/ui/components/composer-frame/composer-frame-bar";
import { ComposerFrameCaret } from "@avazal/ui/components/composer-frame/composer-frame-caret";
import { ComposerFrameChip } from "@avazal/ui/components/composer-frame/composer-frame-chip";
import { ComposerFrameChipLabel } from "@avazal/ui/components/composer-frame/composer-frame-chip-label";
import { ComposerFrameField } from "@avazal/ui/components/composer-frame/composer-frame-field";
import { ComposerFrameNote } from "@avazal/ui/components/composer-frame/composer-frame-note";
import { ComposerFrameNoteAction } from "@avazal/ui/components/composer-frame/composer-frame-note-action";
import { ComposerFrameNotes } from "@avazal/ui/components/composer-frame/composer-frame-notes";
import { ComposerFramePrompt } from "@avazal/ui/components/composer-frame/composer-frame-prompt";
import { ComposerFrameRoot } from "@avazal/ui/components/composer-frame/composer-frame-root";
import { ComposerFrameSpacer } from "@avazal/ui/components/composer-frame/composer-frame-spacer";

export const ComposerFrame = Object.assign(ComposerFrameRoot, {
  Bar: ComposerFrameBar,
  Caret: ComposerFrameCaret,
  Chip: ComposerFrameChip,
  ChipLabel: ComposerFrameChipLabel,
  Field: ComposerFrameField,
  Note: ComposerFrameNote,
  NoteAction: ComposerFrameNoteAction,
  Notes: ComposerFrameNotes,
  Prompt: ComposerFramePrompt,
  Spacer: ComposerFrameSpacer,
});
