import { HeaderBarActions } from "@avazal/ui/components/header-bar/header-bar-actions";
import { HeaderBarNote } from "@avazal/ui/components/header-bar/header-bar-note";
import { HeaderBarRoot } from "@avazal/ui/components/header-bar/header-bar-root";
import { HeaderBarTitle } from "@avazal/ui/components/header-bar/header-bar-title";

export const HeaderBar = Object.assign(HeaderBarRoot, {
  Actions: HeaderBarActions,
  Note: HeaderBarNote,
  Title: HeaderBarTitle,
});
