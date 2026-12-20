type Props = { id: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }

export default function AnswerKeyOption({ id, checked, disabled, onChange }: Props) {
  return (
    <label htmlFor={id} className="flex items-start gap-3 rounded-lg border border-neutral-200 px-4 py-3">
      <input
        id={id}
        type="checkbox"
        className="mt-1 size-4 accent-primary-600"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block type-label-lg text-neutral-900">Tampilkan kunci jawaban dan pembahasan</span>
        <span className="block type-body-sm text-neutral-500">
          Mahasiswa dapat membuka kunci jawaban dan pembahasan setelah jadwal ujian berakhir.
        </span>
      </span>
    </label>
  )
}
