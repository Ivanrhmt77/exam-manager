import type { ComponentProps } from "react"
import { AlertCircle } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type FormFieldProps = ComponentProps<typeof Input> & {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
}

export default function FormField({ id, label, error, hint, required, ...inputProps }: FormFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="type-label-md text-neutral-700">
        {label}
        {required && <span className="text-danger-600" aria-hidden="true">*</span>}
      </Label>
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className="h-11 text-sm placeholder:text-neutral-400"
        {...inputProps}
      />
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1.5 type-body-sm text-danger-600">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="type-body-sm text-neutral-500">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
