import { useEffect, useState } from "react";

const SHOWN_FOR_MS = 3000;

export function useRotatingLine(lines: readonly string[]) {
  const [turn, setTurn] = useState(0);
  const rotates = lines.length > 1;
  useEffect(() => {
    if (!rotates) {
      return;
    }
    const timer = setInterval(() => setTurn((next) => next + 1), SHOWN_FOR_MS);
    return () => clearInterval(timer);
  }, [rotates]);
  return lines[turn % lines.length] ?? "";
}
