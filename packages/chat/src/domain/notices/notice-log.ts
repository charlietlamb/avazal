const DEFAULT_LIMIT = 500;

export const makeNoticeLog = (limit = DEFAULT_LIMIT) => {
  const seen = new Set<string>();
  return {
    fresh: (id: string) => {
      if (seen.has(id)) {
        return false;
      }
      seen.add(id);
      if (seen.size > limit) {
        const [oldest] = seen;
        if (oldest !== undefined) {
          seen.delete(oldest);
        }
      }
      return true;
    },
    has: (id: string) => seen.has(id),
    take: (id: string) => seen.delete(id),
  };
};

export type NoticeLog = ReturnType<typeof makeNoticeLog>;
