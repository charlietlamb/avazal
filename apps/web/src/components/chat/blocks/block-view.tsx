import type { ComponentType } from "react";
import type { AppBlock } from "@/chat/app-content/app-content";
import type {
  BlockKind,
  BlockProps,
} from "@/components/chat/blocks/block-props";
import { ChartBlock } from "@/components/chat/blocks/charts/chart-block";
import { DataTableBlock } from "@/components/chat/blocks/data-table/data-table-block";
import { IssueBlock } from "@/components/chat/blocks/issue/issue-block";
import { ActionsBlock } from "@/components/chat/blocks/layout/actions-block";
import { CardBlock } from "@/components/chat/blocks/layout/card-block";
import { CarouselBlock } from "@/components/chat/blocks/layout/carousel-block";
import { ContainerBlock } from "@/components/chat/blocks/layout/container-block";
import { ContextBlock } from "@/components/chat/blocks/layout/context-block";
import { DividerBlock } from "@/components/chat/blocks/layout/divider-block";
import { FieldsBlock } from "@/components/chat/blocks/layout/fields-block";
import { HeadingBlock } from "@/components/chat/blocks/layout/heading-block";
import { InputBlock } from "@/components/chat/blocks/layout/input-block";
import { CallBlock } from "@/components/chat/blocks/media/call-block";
import { FileBlock } from "@/components/chat/blocks/media/file-block";
import { ImageBlock } from "@/components/chat/blocks/media/image-block";
import { VideoBlock } from "@/components/chat/blocks/media/video-block";
import { AppRichBlock } from "@/components/chat/blocks/rich-block";
import { PlanBlock } from "@/components/chat/blocks/tasks/plan-block";
import { TaskBlock } from "@/components/chat/blocks/tasks/task-block";
import { TextBlock } from "@/components/chat/blocks/text-block";
import { UnknownBlock } from "@/components/chat/blocks/unknown-block";

const BLOCK: { readonly [K in BlockKind]: ComponentType<BlockProps<K>> } = {
  container: ContainerBlock,
  card: CardBlock,
  carousel: CarouselBlock,
  data_table: DataTableBlock,
  chart: ChartBlock,
  plan: PlanBlock,
  task: TaskBlock,
  actions: ActionsBlock,
  call: CallBlock,
  context: ContextBlock,
  divider: DividerBlock,
  fields: FieldsBlock,
  file: FileBlock,
  heading: HeadingBlock,
  image: ImageBlock,
  input: InputBlock,
  issue: IssueBlock,
  rich: AppRichBlock,
  text: TextBlock,
  unknown: UnknownBlock,
  video: VideoBlock,
};

export function BlockView({
  block,
  id,
}: {
  readonly block: AppBlock;
  readonly id: string;
}) {
  const View = BLOCK[block.kind] as ComponentType<BlockProps<BlockKind>>;
  return <View block={block} id={id} />;
}
