import { MailComposeButton } from "@/components/mail/sidebar/mail-compose-button";

export function MailSidebarHead() {
  return (
    <div
      className="titlebar flex h-11 shrink-0 items-center justify-between gap-1 px-2"
      data-design="sidebar-top"
    >
      <h1 className="truncate pl-0 font-semibold text-ink text-label leading-4.5 tracking-control">
        Mail
      </h1>
      <MailComposeButton />
    </div>
  );
}
