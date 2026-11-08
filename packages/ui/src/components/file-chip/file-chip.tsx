import { FileChipBody } from "@avazal/ui/components/file-chip/file-chip-body";
import { FileChipIcon } from "@avazal/ui/components/file-chip/file-chip-icon";
import { FileChipMeta } from "@avazal/ui/components/file-chip/file-chip-meta";
import { FileChipName } from "@avazal/ui/components/file-chip/file-chip-name";
import { FileChipProgress } from "@avazal/ui/components/file-chip/file-chip-progress";
import { FileChipRemove } from "@avazal/ui/components/file-chip/file-chip-remove";
import { FileChipRoot } from "@avazal/ui/components/file-chip/file-chip-root";

export const FileChip = Object.assign(FileChipRoot, {
  Body: FileChipBody,
  Icon: FileChipIcon,
  Meta: FileChipMeta,
  Name: FileChipName,
  Progress: FileChipProgress,
  Remove: FileChipRemove,
});
