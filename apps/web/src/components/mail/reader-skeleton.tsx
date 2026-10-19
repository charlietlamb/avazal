import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { ThreadReader } from "@/components/mail/thread-reader";
import { PLACEHOLDER_THREAD } from "@/mail/placeholder-rows";
import { seedDetail } from "@/mail/thread-seed";

const PLACEHOLDER = seedDetail(PLACEHOLDER_THREAD);
const PLACEHOLDER_NOW = new Date(0);

export function ReaderSkeleton() {
  return (
    <SkeletonScope>
      <ThreadReader
        detail={PLACEHOLDER}
        labels={[]}
        loading
        now={PLACEHOLDER_NOW}
        ownerEmail={null}
        threads={[]}
      />
    </SkeletonScope>
  );
}
