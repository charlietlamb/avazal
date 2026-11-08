import { ListActions } from "@avazal/ui/components/list/list-actions";
import { ListContent } from "@avazal/ui/components/list/list-content";
import { ListDescription } from "@avazal/ui/components/list/list-description";
import { ListEmpty } from "@avazal/ui/components/list/list-empty";
import { ListFootnote } from "@avazal/ui/components/list/list-footnote";
import { ListFootnoteText } from "@avazal/ui/components/list/list-footnote-text";
import { ListGroup } from "@avazal/ui/components/list/list-group";
import { ListHeading } from "@avazal/ui/components/list/list-heading";
import { ListLane } from "@avazal/ui/components/list/list-lane";
import { ListMark } from "@avazal/ui/components/list/list-mark";
import { ListMeta } from "@avazal/ui/components/list/list-meta";
import { ListProvider } from "@avazal/ui/components/list/list-provider";
import { ListRoot } from "@avazal/ui/components/list/list-root";
import { ListRow } from "@avazal/ui/components/list/list-row";
import { ListRowLink } from "@avazal/ui/components/list/list-row-link";
import { ListSkeleton } from "@avazal/ui/components/list/list-skeleton";
import { ListSwap } from "@avazal/ui/components/list/list-swap";
import { ListText } from "@avazal/ui/components/list/list-text";
import { ListTitle } from "@avazal/ui/components/list/list-title";

export const List = Object.assign(ListRoot, {
  Actions: ListActions,
  Content: ListContent,
  Description: ListDescription,
  Empty: ListEmpty,
  Footnote: ListFootnote,
  FootnoteText: ListFootnoteText,
  Group: ListGroup,
  Heading: ListHeading,
  Lane: ListLane,
  Mark: ListMark,
  Meta: ListMeta,
  Provider: ListProvider,
  Row: ListRow,
  RowLink: ListRowLink,
  Skeleton: ListSkeleton,
  Swap: ListSwap,
  Text: ListText,
  Title: ListTitle,
});
