import type { MouseEvent } from "react";
import {
  type SectionAnchor,
  useActiveSection,
} from "@/components/legal/use-active-section";

const jumpTo = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
  event.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  history.replaceState(null, "", `#${id}`);
};

export function LegalContents({
  anchors,
}: {
  readonly anchors: readonly SectionAnchor[];
}) {
  const { active, select } = useActiveSection(anchors);
  return (
    <nav
      aria-label="On this page"
      className="sticky top-24 hidden w-58 shrink-0 flex-col gap-3.5 self-start pt-1.5 lg:flex"
    >
      <p className="font-medium text-foreground text-label">On this page</p>
      <ul className="flex flex-col">
        {anchors.map(({ heading, id }) => (
          <li key={id}>
            <a
              aria-current={id === active ? "location" : undefined}
              className="block border-border border-l py-1.25 pl-4 text-label text-muted-foreground transition-[color,border-color] duration-hover ease-out hover:text-foreground aria-[current]:border-foreground aria-[current]:font-medium aria-[current]:text-foreground"
              href={`#${id}`}
              onClick={(event) => {
                select(id);
                jumpTo(event, id);
              }}
            >
              {heading}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
