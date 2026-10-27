import { formatSize } from "@avazal/schema/attachment";
import type { FileEntry } from "@avazal/schema/chat-surfaces";
import { Button } from "@avazal/ui/components/button";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { IconButton } from "@avazal/ui/components/icon-button";
import { SidePane } from "@avazal/ui/components/side-pane";
import { clock12, dayLabel } from "@avazal/ui/lib/time-label";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { fileTitle, isImageFile, isPdfFile } from "@/chat/file-kinds";
import { fileLinkAttributes } from "@/chat/file-links";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import type { FileLabels } from "@/components/chat/files/use-file-labels";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";
import { FileTile } from "@/components/chat/surfaces/file-tile";
import { LINE_BUTTON } from "@/components/chat/surfaces/provider-link";
import { CloseIcon } from "@/components/mail/nav-icons";

function Fact({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string | null;
}) {
  return (
    <div className="flex">
      <dt className="w-24 shrink-0 text-ink-faint text-xs leading-4.5">
        {label}
      </dt>
      <dd className="min-w-0 truncate text-ink-body text-xs leading-4.5">
        {value ?? "—"}
      </dd>
    </div>
  );
}

function Preview({ entry }: { readonly entry: FileEntry }) {
  const href = useFileHref()(entry.file, "full");
  const tile = (
    <FileTile className="size-12 rounded-lg text-2xs" file={entry.file} />
  );
  if (isImageFile(entry.file)) {
    return <FileImage file={entry.file} fit="contain" variant="full" />;
  }
  if (isPdfFile(entry.file) && href !== null) {
    return (
      <object
        aria-label={fileTitle(entry.file)}
        className="flex size-full items-center justify-center"
        data={href}
        type="application/pdf"
      >
        {tile}
      </object>
    );
  }
  return tile;
}

export function FilePreviewPane({
  entry,
  labels,
}: {
  readonly entry: FileEntry;
  readonly labels: FileLabels;
}) {
  const { now } = useChatDirectory();
  const href = useFileHref()(entry.file, "full");
  const actions: ReactNode[] = [
    href === null ? null : (
      <a
        className={cn(LINE_BUTTON, "h-7.5")}
        href={href}
        key="download"
        {...fileLinkAttributes("download", entry.file.name)}
      >
        Download
      </a>
    ),
    labels.conversation === undefined ? null : (
      <Button
        className="h-7.5"
        key="message"
        nativeButton={false}
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: labels.conversation.id,
              threadId: null,
            }}
          />
        }
        size="mail"
        variant="line"
      >
        Go to message
      </Button>
    ),
  ];
  return (
    <SidePane aria-label="File preview">
      <SidePane.Header size="pane">
        <HeaderBar.Title className="flex-1">
          {fileTitle(entry.file)}
        </HeaderBar.Title>
        <IconButton
          aria-label="Close preview"
          className="[&_svg]:size-3.5"
          onClick={() => setSurfacesUi({ selectedFile: null })}
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      <SidePane.Body className="pt-4">
        <div className="px-5">
          <div className="inset-ring inset-ring-border flex h-75 w-full items-center justify-center overflow-hidden rounded-md bg-raised">
            <Preview entry={entry} />
          </div>
        </div>
        <div className="flex flex-col gap-3.5 px-5 py-4">
          <div className="flex gap-2">{actions}</div>
          <dl className="flex flex-col gap-1.5">
            <Fact label="Shared by" value={labels.sharer} />
            <Fact label="Shared in" value={labels.place} />
            <Fact
              label="Added"
              value={`${dayLabel(entry.sharedAt, now)} at ${clock12(entry.sharedAt)}`}
            />
            <Fact
              label="Size"
              value={
                entry.file.size === null ? null : formatSize(entry.file.size)
              }
            />
          </dl>
        </div>
      </SidePane.Body>
    </SidePane>
  );
}
