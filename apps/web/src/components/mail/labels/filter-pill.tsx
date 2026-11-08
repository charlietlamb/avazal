import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/shell/mail-link";
import type { MailTarget } from "@/mail/state/mail-navigation";

export function FilterPill({
  active,
  count,
  go,
  label,
  marker,
}: {
  readonly active: boolean;
  readonly count: number;
  readonly go: MailTarget;
  readonly label: string;
  readonly marker: ReactNode;
}) {
  return (
    <Tabs.Tab active={active} data-design="pill" render={<MailLink go={go} />}>
      {marker}
      <Tabs.Label>{label}</Tabs.Label>
      <Tabs.Count>{count}</Tabs.Count>
    </Tabs.Tab>
  );
}
