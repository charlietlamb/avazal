import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useState } from "react";
import { ThreadReader } from "@/components/mail/thread-reader";
import { PLACEHOLDER_THREAD } from "@/mail/placeholder-rows";
import { seedDetail } from "@/mail/thread-seed";

const PLACEHOLDER = seedDetail(PLACEHOLDER_THREAD);
export function ReaderSkeleton() {
  const [now] = useState(() => new Date());
  return (
    <SkeletonScope>
      <ThreadReader
        detail={PLACEHOLDER}
        labels={[]}
        loading
        now={now}
        ownerEmail={null}
        threads={[]}
      />
    </SkeletonScope>
  );
}
