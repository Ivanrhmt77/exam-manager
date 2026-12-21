export type MathPart = { text: string; kind: "text" | "sup" | "sub" }

const MATH =
  /(?<=[\p{L}\p{N})\]])(?:\^\{([^{}]+)\}|_\{([^{}]+)\}|\^([+\-−]?(?:\d+(?:[.,]\d+)?|\p{L}))|_([\p{L}\p{N}])(?![\p{L}\p{N}]))/gu

export function mathParts(text: string): MathPart[] {
  const parts: MathPart[] = []
  let start = 0
  for (const match of text.matchAll(MATH)) {
    const index = match.index ?? 0
    if (index > start) parts.push({ text: text.slice(start, index), kind: "text" })
    const sup = match[1] ?? match[3]
    parts.push(sup ? { text: sup, kind: "sup" } : { text: match[2] ?? match[4], kind: "sub" })
    start = index + match[0].length
  }
  if (start < text.length) parts.push({ text: text.slice(start), kind: "text" })
  return parts
}
