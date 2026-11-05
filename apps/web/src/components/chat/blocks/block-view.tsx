import type { ComponentType } from "react";
import type { AppBlock } from "@/chat/app-content/app-content";
import { ActionsBlock } from "@/components/chat/blocks/actions-block";
import type {
  BlockKind,
  BlockProps,
} from "@/components/chat/blocks/block-props";
import { CallBlock } from "@/components/chat/blocks/call-block";
import { CardBlock } from "@/components/chat/blocks/card-block";
import { CarouselBlock } from "@/components/chat/blocks/carousel-block";
import { ChartBlock } from "@/components/chat/blocks/chart-block";
import { ContainerBlock } from "@/components/chat/blocks/container-block";
import { ContextBlock } from "@/components/chat/blocks/context-block";
import { DataTableBlock } from "@/components/chat/blocks/data-table-block";
import { DividerBlock } from "@/components/chat/blocks/divider-block";
import { FieldsBlock } from "@/components/chat/blocks/fields-block";
import { FileBlock } from "@/components/chat/blocks/file-block";
import { HeadingBlock } from "@/components/chat/blocks/heading-block";
import { ImageBlock } from "@/components/chat/blocks/image-block";
import { InputBlock } from "@/components/chat/blocks/input-block";
import { PlanBlock } from "@/components/chat/blocks/plan-block";
import { AppRichBlock } from "@/components/chat/blocks/rich-block";
import { TaskBlock } from "@/components/chat/blocks/task-block";
import { TextBlock } from "@/components/chat/blocks/text-block";
import { UnknownBlock } from "@/components/chat/blocks/unknown-block";
import { VideoBlock } from "@/components/chat/blocks/video-block";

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
