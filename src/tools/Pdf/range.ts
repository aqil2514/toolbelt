/** "1-3, 7" menjadi [1, 2, 3, 7]. `null` bila tulisannya tidak bisa dipahami. */
export function parseRange(text: string, total: number): number[] | null {
  const pages = new Set<number>();
  for (const part of text.split(",")) {
    if (!part.trim()) continue;
    const match = /^\s*(\d+)\s*(?:[-–]\s*(\d+)\s*)?$/.exec(part);
    if (!match) return null;
    const first = Number(match[1]);
    const last = match[2] ? Number(match[2]) : first;
    if (first < 1 || last > total || first > last) return null;
    for (let page = first; page <= last; page++) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}

/** Kebalikan `parseRange`. `pages` harus sudah berurutan. */
export function formatRange(pages: number[]) {
  const parts: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const first = pages[i];
    while (pages[i + 1] === pages[i] + 1) i++;
    parts.push(first === pages[i] ? `${first}` : `${first}-${pages[i]}`);
  }
  return parts.join(", ");
}
