export interface StyleCheck {
  readonly expect: Readonly<Record<string, string>>;
  readonly label?: string;
  readonly selector: string;
}

export interface StyleMiss {
  readonly actual: string | null;
  readonly expected: string;
  readonly label: string;
  readonly property: string;
}

export function compareStyles(
  checks: readonly StyleCheck[]
): readonly StyleMiss[] {
  const tolerance = 0.5;
  const isPx = (value: string) =>
    value.endsWith("px") && Number.isFinite(Number.parseFloat(value));
  const same = (actual: string, expected: string) =>
    isPx(actual) && isPx(expected)
      ? Math.abs(Number.parseFloat(actual) - Number.parseFloat(expected)) <=
        tolerance
      : actual.trim() === expected;
  const measure = (element: Element, property: string) => {
    const box = element.getBoundingClientRect();
    if (property === "width") {
      return `${box.width}px`;
    }
    if (property === "height") {
      return `${box.height}px`;
    }
    return getComputedStyle(element).getPropertyValue(property);
  };
  return checks.flatMap(({ expect, label, selector }) => {
    const element = document.querySelector(selector);
    const name = label ?? selector;
    return Object.entries(expect).flatMap(
      ([property, expected]): StyleMiss[] => {
        if (element === null) {
          return [{ actual: null, expected, label: name, property }];
        }
        const actual = measure(element, property);
        return same(actual, expected)
          ? []
          : [{ actual, expected, label: name, property }];
      }
    );
  });
}

if (import.meta.main) {
  console.log(`const compareStyles = ${compareStyles.toString()};`);
}
