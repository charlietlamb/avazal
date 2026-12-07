const TOKENS = /"(?:[^"\\]|\\.)*"|[{}[\],]/g;
const KEY_AFTER = new Set(["{", ","]);

export const duplicateKey = (json: string): string | undefined => {
  const objects: (Set<string> | null)[] = [];
  let previous = "";
  for (const [token] of json.matchAll(TOKENS)) {
    const keys = objects.at(-1);
    if (token.startsWith('"') && keys && KEY_AFTER.has(previous)) {
      const key: string = JSON.parse(token);
      if (keys.has(key)) {
        return key;
      }
      keys.add(key);
    } else if (token === "{" || token === "[") {
      objects.push(token === "{" ? new Set() : null);
    } else if (token === "}" || token === "]") {
      objects.pop();
    }
    previous = token;
  }
};
