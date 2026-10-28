import { SuggestionMenuDetail } from "@avazal/ui/components/suggestion-menu/suggestion-menu-detail";
import { SuggestionMenuEmpty } from "@avazal/ui/components/suggestion-menu/suggestion-menu-empty";
import { SuggestionMenuFooter } from "@avazal/ui/components/suggestion-menu/suggestion-menu-footer";
import { SuggestionMenuItem } from "@avazal/ui/components/suggestion-menu/suggestion-menu-item";
import { SuggestionMenuKey } from "@avazal/ui/components/suggestion-menu/suggestion-menu-key";
import { SuggestionMenuLabel } from "@avazal/ui/components/suggestion-menu/suggestion-menu-label";
import { SuggestionMenuLead } from "@avazal/ui/components/suggestion-menu/suggestion-menu-lead";
import { SuggestionMenuList } from "@avazal/ui/components/suggestion-menu/suggestion-menu-list";
import { SuggestionMenuName } from "@avazal/ui/components/suggestion-menu/suggestion-menu-name";
import { SuggestionMenuPositioner } from "@avazal/ui/components/suggestion-menu/suggestion-menu-positioner";
import { SuggestionMenuRoot } from "@avazal/ui/components/suggestion-menu/suggestion-menu-root";
import { SuggestionMenuSeparator } from "@avazal/ui/components/suggestion-menu/suggestion-menu-separator";

export const SuggestionMenu = Object.assign(SuggestionMenuRoot, {
  Positioner: SuggestionMenuPositioner,
  Detail: SuggestionMenuDetail,
  Empty: SuggestionMenuEmpty,
  Footer: SuggestionMenuFooter,
  Item: SuggestionMenuItem,
  Key: SuggestionMenuKey,
  Label: SuggestionMenuLabel,
  Lead: SuggestionMenuLead,
  List: SuggestionMenuList,
  Name: SuggestionMenuName,
  Separator: SuggestionMenuSeparator,
});
