import { Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { LIMITS } from "@/lib/limits"

type SearchInputProps = {
  value: string
  onChange: (value: string) => void
  placeholder: string
}

export default function SearchInput({ value, onChange, placeholder }: SearchInputProps) {
  return (
    <div className="relative w-full sm:w-72">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={value}
        maxLength={LIMITS.search}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 pl-9 text-sm"
      />
    </div>
  )
}
