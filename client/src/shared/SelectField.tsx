import type { ComponentProps } from "react"
import { AlertCircle, ChevronDown } from "lucide-react"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type Option = { value: string; label: string }

type SelectFieldProps = Omit<ComponentProps<"select">, "children"> & {
  id: string
  label?: string
  options: Option[]
  placeholder?: string
  error?: string
  required?: boolean
}

const selectClassName =
  "h-9 w-full appearance-none rounded-md border border-input bg-surface pr-9 pl-3 text-sm text-fg outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive"

export default function SelectField({
  id,
  label,
  options,
  placeholder,
  error,
  required,
  className,
  ...props
}: SelectFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      {label && (
        <Label htmlFor={id} className="type-label text-fg">
          {label}
          {required && (
            <span className="text-danger-600" aria-hidden="true">
              *
            </span>
          )}
        </Label>
      )}
      <div className="relative">
        <select
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(selectClassName, label && "h-11", className)}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="flex items-center gap-1.5 type-caption text-danger-600">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}
