import {
  type FocusEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { type DraftSegment, emptyGapIds } from "@/mail/drafts/draft-body";
import { useMailUiDispatch } from "@/mail/state/use-mail-ui";

const presenceOf = (
  stale: boolean,
  focused: boolean,
  segments: readonly DraftSegment[]
) => (stale ? null : { focused, emptyGaps: emptyGapIds(segments).length });

export function useDraftPresence({
  editorRef,
  latest,
  stale,
}: {
  readonly editorRef: RefObject<HTMLDivElement | null>;
  readonly latest: RefObject<readonly DraftSegment[]>;
  readonly stale: boolean;
}) {
  const dispatch = useMailUiDispatch();
  const [composing, setComposing] = useState(false);
  const focused = useRef(false);
  const staleNow = useRef(stale);
  staleNow.current = stale;

  const publish = (nextFocused: boolean) => {
    focused.current = nextFocused;
    dispatch({
      type: "draft",
      draft: presenceOf(staleNow.current, nextFocused, latest.current),
    });
  };

  useEffect(() => {
    dispatch({
      type: "draft",
      draft: presenceOf(stale, focused.current, latest.current),
    });
  }, [dispatch, latest, stale]);

  useEffect(() => () => dispatch({ type: "draft", draft: null }), [dispatch]);

  return {
    composing,
    edited: () => publish(focused.current),
    focusWithin: {
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setComposing(false);
          publish(false);
        }
      },
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (editorRef.current?.contains(event.target)) {
          setComposing(true);
          publish(true);
        }
      },
    },
  };
}
