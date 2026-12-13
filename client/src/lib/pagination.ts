export const PAGE_SIZE = 10

export function pageCount(total: number, size = PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size))
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const last = pageCount(items.length, size)
  const current = Math.min(Math.max(1, page), last)
  const start = (current - 1) * size
  return { page: current, pages: last, items: items.slice(start, start + size), start }
}

export function matchesQuery(query: string, ...values: (string | null | undefined)[]) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return values.some((value) => value?.toLowerCase().includes(needle))
}
