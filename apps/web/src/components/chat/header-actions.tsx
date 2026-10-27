import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { preferencesSearch } from "@/chat/chat-view";
import { BellIcon } from "@/components/chat/chat-icons";
import { HeaderMoreButton } from "@/components/chat/header-more-button";
import { HEADER_ICON_BUTTON } from "@/components/chat/header-styles";

export function HeaderActions({
  bell = true,
  button = HEADER_ICON_BUTTON,
  label,
  more,
}: {
  readonly bell?: boolean;
  readonly button?: string;
  readonly label: string;
  readonly more?: ReactNode;
}) {
  return (
    <>
      {bell ? (
        <Link
          aria-label="Notifications"
          className={button}
          search={preferencesSearch("notifications")}
          to="."
        >
          <BellIcon />
        </Link>
      ) : null}
      {more ?? <HeaderMoreButton className={button} label={label} />}
    </>
  );
}
