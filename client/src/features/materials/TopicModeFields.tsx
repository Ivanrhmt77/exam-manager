import { AlertCircle, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { TOPIC_NAME_MAX } from "@/features/materials/materials"

export type TopicMode = "auto" | "manual"

type TopicModeFieldsProps = {
  idPrefix: string
  mode: TopicMode
  names: string[]
  errors: (string | null)[]
  disabled?: boolean
  onModeChange: (mode: TopicMode) => void
  onNamesChange: (names: string[]) => void
}

const OPTIONS: { value: TopicMode; label: string; description: string }[] = [
  {
    value: "auto",
    label: "Otomatis",
    description: "Sistem menentukan topik dari penomoran judul, daftar isi, atau analisis AI.",
  },
  {
    value: "manual",
    label: "Manual",
    description: "Anda mengisi daftar nama topik; AI memetakan setiap nama ke bagian materi.",
  },
]

export default function TopicModeFields({
  idPrefix,
  mode,
  names,
  errors,
  disabled,
  onModeChange,
  onNamesChange,
}: TopicModeFieldsProps) {
  const setName = (index: number, value: string) => onNamesChange(names.map((name, i) => (i === index ? value : name)))
  const removeName = (index: number) => onNamesChange(names.filter((_, i) => i !== index))

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="mb-2 type-label text-fg">Pembagian topik</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors has-disabled:cursor-not-allowed has-disabled:opacity-50",
              mode === option.value ? "border-primary-500 bg-primary-50" : "border-line hover:bg-surface-muted",
            )}
          >
            <input
              type="radio"
              name={`${idPrefix}-mode`}
              value={option.value}
              checked={mode === option.value}
              onChange={() => onModeChange(option.value)}
              className="mt-1 accent-primary-600"
            />
            <span>
              <span className="block type-label text-fg">{option.label}</span>
              <span className="mt-0.5 block type-caption text-fg-muted">{option.description}</span>
            </span>
          </label>
        ))}
      </div>
      {mode === "manual" && (
        <div className="flex flex-col gap-2">
          <p className="type-caption text-fg-muted">Satu baris untuk satu topik.</p>
          <ol className="flex flex-col gap-2">
            {names.map((name, index) => {
              const id = `${idPrefix}-topic-${index}`
              const error = errors[index]
              return (
                <li key={index} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-right type-label-sm text-fg-subtle tabular-nums">
                      {index + 1}.
                    </span>
                    <Input
                      id={id}
                      value={name}
                      maxLength={TOPIC_NAME_MAX}
                      placeholder="Nama topik"
                      aria-label={`Nama topik ${index + 1}`}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-error` : undefined}
                      onChange={(event) => setName(index, event.target.value)}
                      className="h-9 text-sm"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeName(index)}
                      disabled={names.length === 1}
                      aria-label={`Hapus topik ${index + 1}`}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>
                  {error && (
                    <p id={`${id}-error`} className="ml-8 flex items-center gap-1.5 type-caption text-danger-600">
                      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                      {error}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => onNamesChange([...names, ""])}
          >
            <Plus aria-hidden="true" />
            Tambah topik
          </Button>
        </div>
      )}
    </fieldset>
  )
}
