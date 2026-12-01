import type { ViewableKind } from "@avazal/schema/refs/viewable";
import {
  CheckSquareIcon,
  FileIcon,
  FileTextIcon,
  GlobeIcon,
  type Icon,
  ImagesIcon,
  ListChecksIcon,
  NoteIcon,
} from "@phosphor-icons/react";

export const VIEWABLE_KINDS: {
  readonly [K in ViewableKind]: { readonly icon: Icon; readonly noun: string };
} = {
  canvas: { icon: NoteIcon, noun: "Canvas" },
  list: { icon: ListChecksIcon, noun: "To-do list" },
  todo: { icon: CheckSquareIcon, noun: "To-do" },
  page: { icon: GlobeIcon, noun: "Page" },
  images: { icon: ImagesIcon, noun: "Screenshots" },
  report: { icon: FileTextIcon, noun: "Report" },
  file: { icon: FileIcon, noun: "File" },
};
