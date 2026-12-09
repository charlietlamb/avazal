import {
  GithubLogo,
  ScheduleGlyph,
  SlackLogo,
} from "@/components/triggers/when/when-icons";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { SourceTag } from "@/triggers/trigger-model";

export function SourceMark({
  size,
  tag,
}: {
  readonly size: 13 | 14;
  readonly tag: SourceTag;
}) {
  switch (tag) {
    case "GmailReceived":
      return <SourceIcon kind="gmail" size={size} />;
    case "Message":
      return <SlackLogo height={size} width={size} />;
    case "Github":
      return <GithubLogo className="text-ink" height={size} width={size} />;
    case "Schedule":
      return <ScheduleGlyph className="text-icon" height={size} width={size} />;
    default:
      return tag satisfies never;
  }
}
