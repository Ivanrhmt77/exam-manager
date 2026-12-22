import { useMemo } from "react"
import { Combobox } from "@base-ui/react/combobox"
import { AlertCircle, Check, ChevronDown } from "lucide-react"
import { Label } from "@/components/ui/label"

export type ComboboxOption = { value: string; label: string; description?: string; tag?: string }

type ComboboxFieldProps = {
  id: string
  label: string
  options: ComboboxOption[]
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  emptyText?: string
  error?: string
  required?: boolean
  disabled?: boolean
}

function matches(option: ComboboxOption, query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [option.label, option.description ?? "", option.tag ?? ""].some((text) => text.toLowerCase().includes(needle))
}

export default function ComboboxField({
  id,
  label,
  options,
  value,
  onValueChange,
  placeholder,
  emptyText = "Tidak ada hasil.",
  error,
  required,
  disabled,
}: ComboboxFieldProps) {
  const items = useMemo(
    () => Combobox.createItems(options, { getValue: (option) => option.value, getLabel: (option) => option.label }),
    [options],
  )
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="type-label text-fg">
        {label}
        {required && (
          <span className="text-danger-600" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      <Combobox.Root
        items={items}
        value={value || null}
        onValueChange={(next) => onValueChange(typeof next === "string" ? next : "")}
        filter={(option, query) => matches(option, query)}
        autoHighlight
        disabled={disabled}
      >
        <Combobox.InputGroup className="relative">
          <Combobox.Input
            id={id}
            placeholder={placeholder}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className="h-11 w-full rounded-md border border-input bg-surface pr-9 pl-3 text-sm text-fg outline-none placeholder:text-fg-subtle focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive"
          />
          <Combobox.Trigger
            aria-label={`Buka pilihan ${label.toLowerCase()}`}
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-fg-subtle disabled:opacity-50"
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </Combobox.Trigger>
        </Combobox.InputGroup>
        <Combobox.Portal>
          <Combobox.Positioner className="z-60 outline-none" sideOffset={4}>
            <Combobox.Popup className="w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) rounded-lg border border-line bg-surface shadow-lg transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
              <Combobox.Empty>
                <div className="px-3 py-3 type-caption text-fg-muted">{emptyText}</div>
              </Combobox.Empty>
              <Combobox.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto overscroll-contain p-1 outline-0 data-empty:p-0">
                {(option: ComboboxOption) => (
                  <Combobox.Item
                    key={option.value}
                    value={option.value}
                    className="grid cursor-default grid-cols-[1rem_1fr_auto] items-center gap-2 rounded-md px-2 py-2 text-sm text-fg outline-none select-none data-highlighted:bg-primary-50 data-highlighted:text-primary-800"
                  >
                    <Combobox.ItemIndicator className="col-start-1 text-primary-600">
                      <Check className="size-4" aria-hidden="true" />
                    </Combobox.ItemIndicator>
                    <span className="col-start-2 min-w-0">
                      <span className="block truncate">{option.label}</span>
                      {option.description && (
                        <span className="block truncate type-caption text-fg-muted">{option.description}</span>
                      )}
                    </span>
                    {option.tag && (
                      <span className="col-start-3 rounded-full bg-primary-50 px-2 py-0.5 type-overline text-primary-700">
                        {option.tag}
                      </span>
                    )}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
      {error && (
        <p id={`${id}-error`} className="flex items-center gap-1.5 type-caption text-danger-600">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}
