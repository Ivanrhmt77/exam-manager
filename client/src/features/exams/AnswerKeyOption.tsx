type Props = { id: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }

export default function AnswerKeyOption({ id, checked, disabled, onChange }: Props) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-4 py-3 transition-colors hover:bg-surface-muted"
    >
      <input
        id={id}
        type="checkbox"
        className="mt-1 size-4 accent-primary-600"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block type-label text-fg">Tampilkan kunci jawaban dan pembahasan</span>
        <span className="block type-caption text-fg-muted">
          Mahasiswa dapat melihatnya setelah jadwal ujian berakhir.
        </span>
      </span>
    </label>
  )
}
