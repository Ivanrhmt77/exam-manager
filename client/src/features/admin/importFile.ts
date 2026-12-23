export type FieldSpec<K extends string> = { key: K; aliases: string[]; required: boolean }

export type ParseResult<R> = { rows: R[]; error: null } | { rows: []; error: string }

export type ImportSkipped = { line: number; reason: string }

export type ImportResult = { created: unknown[]; skipped: ImportSkipped[] }

const MAX_IMPORT_ROWS = 2000
export const IMPORT_BATCH_SIZE = 100

function detectDelimiter(firstLine: string) {
  const counts = [",", ";", "\t"].map((delimiter) => [delimiter, firstLine.split(delimiter).length] as const)
  return counts.sort((a, b) => b[1] - a[1])[0][0]
}

export function parseCsv(text: string) {
  const source = text.replace(/^\uFEFF/, "")
  const delimiter = detectDelimiter(source.split(/\r?\n/, 1)[0] ?? "")
  const records: { line: number; cells: string[] }[] = []
  let cells: string[] = []
  let cell = ""
  let quoted = false
  let line = 1
  let recordLine = 1

  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        if (char === "\n") line++
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      cells.push(cell)
      cell = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++
      cells.push(cell)
      records.push({ line: recordLine, cells })
      cells = []
      cell = ""
      line++
      recordLine = line
    } else {
      cell += char
    }
  }
  if (cell !== "" || cells.length > 0) {
    cells.push(cell)
    records.push({ line: recordLine, cells })
  }
  return records.filter((record) => record.cells.some((value) => value.trim() !== ""))
}

type RawRecord = { line: number; values: string[] }

function fromRecords<K extends string>(
  fields: FieldSpec<K>[],
  header: string[],
  records: RawRecord[],
): ParseResult<{ line: number } & Record<K, string>> {
  const columns = header.map((name) => {
    const key = name.trim().toLowerCase()
    return fields.find((field) => field.aliases.includes(key))?.key ?? null
  })
  const missing = fields.filter((field) => field.required && !columns.includes(field.key))
  if (missing.length > 0) {
    return { rows: [], error: `Kolom wajib tidak ditemukan: ${missing.map((field) => field.aliases[0]).join(", ")}.` }
  }
  if (records.length === 0) return { rows: [], error: "File tidak berisi data." }
  if (records.length > MAX_IMPORT_ROWS) {
    return { rows: [], error: `Maksimal ${MAX_IMPORT_ROWS} baris per file; file ini berisi ${records.length} baris.` }
  }
  const rows = records.map(({ line, values }) => {
    const row = { line } as { line: number } & Record<K, string>
    for (const field of fields) (row as Record<string, unknown>)[field.key] = ""
    columns.forEach((key, index) => {
      if (key) (row as Record<string, unknown>)[key] = String(values[index] ?? "").trim()
    })
    return row
  })
  return { rows, error: null }
}

function parseCsvRows<K extends string>(fields: FieldSpec<K>[], text: string) {
  const [header, ...records] = parseCsv(text)
  if (!header) return { rows: [], error: "File kosong." } as ParseResult<{ line: number } & Record<K, string>>
  return fromRecords(
    fields,
    header.cells,
    records.map((record) => ({ line: record.line, values: record.cells })),
  )
}

function parseJsonRows<K extends string>(fields: FieldSpec<K>[], text: string) {
  type Result = ParseResult<{ line: number } & Record<K, string>>
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""))
  } catch {
    return { rows: [], error: "File JSON tidak valid." } as Result
  }
  const lists =
    data && typeof data === "object" && !Array.isArray(data) ? Object.values(data).filter(Array.isArray) : []
  const list = Array.isArray(data) ? data : lists.length === 1 ? lists[0] : null
  if (!Array.isArray(list) || list.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
    return { rows: [], error: 'Isi file JSON harus berupa daftar data, misalnya [{"nama": "..."}].' } as Result
  }
  if (list.length === 0) return { rows: [], error: "File tidak berisi data." } as Result
  const keys = Array.from(new Set(list.flatMap((item) => Object.keys(item as object))))
  return fromRecords(
    fields,
    keys,
    list.map((item, index) => ({
      line: index + 1,
      values: keys.map((key) => {
        const value = (item as Record<string, unknown>)[key]
        return value === null || value === undefined ? "" : String(value)
      }),
    })),
  )
}

export function parseImportFile<K extends string>(fields: FieldSpec<K>[], fileName: string, text: string) {
  const name = fileName.toLowerCase()
  if (name.endsWith(".json")) return parseJsonRows(fields, text)
  if (name.endsWith(".csv")) return parseCsvRows(fields, text)
  return { rows: [], error: "Format file tidak didukung. Gunakan .csv atau .json." } as ParseResult<
    { line: number } & Record<K, string>
  >
}

export function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}
