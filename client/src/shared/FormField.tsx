import { useState, type ComponentProps } from "react"
import { AlertCircle, Eye, EyeOff } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type FormFieldProps = ComponentProps<typeof Input> & {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
}

export function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="flex items-center gap-1.5 type-caption text-danger-600">
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
        {error}
      </p>
    )
  }
  if (!hint) return null
  return (
    <p id={`${id}-hint`} className="type-caption text-fg-muted">
      {hint}
    </p>
  )
}

export function FieldLabel({ htmlFor, label, required }: { htmlFor: string; label: string; required?: boolean }) {
  return (
    <Label htmlFor={htmlFor} className="gap-1 type-label text-fg">
      {label}
      {required && (
        <span className="text-danger-600" aria-hidden="true">
          *
        </span>
      )}
    </Label>
  )
}

export default function FormField({
  id,
  label,
  error,
  hint,
  required,
  type,
  className,
  ...inputProps
}: FormFieldProps) {
  const [visible, setVisible] = useState(false)
  const secret = type === "password"
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className="flex flex-col gap-2">
      <FieldLabel htmlFor={id} label={label} required={required} />
      <div className="relative">
        <Input
          id={id}
          type={secret && visible ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={cn("h-11 text-sm placeholder:text-fg-subtle", secret && "pr-11", className)}
          {...inputProps}
        />
        {secret && (
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-fg-muted transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={visible}
          >
            {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        )}
      </div>
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  )
}
