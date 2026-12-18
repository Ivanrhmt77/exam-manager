import { useState } from "react"
import { useToast } from "@/shared/Toast"
import type { Topic, TopicDetail } from "@/features/topics/api"
import MergeTopicModal from "@/features/topics/MergeTopicModal"
import SplitTopicModal, { type SplitRequest } from "@/features/topics/SplitTopicModal"
import TopicFormModal from "@/features/topics/TopicFormModal"

export function useTopicDialogs(topics: TopicDetail[], onChanged: () => void) {
  const toast = useToast()
  const [editing, setEditing] = useState<Topic | null>(null)
  const [merging, setMerging] = useState<TopicDetail | null>(null)
  const [splitting, setSplitting] = useState<SplitRequest | null>(null)

  const dialogs = (
    <>
      <TopicFormModal
        topic={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          toast("Perubahan topik disimpan.")
          onChanged()
        }}
      />
      <MergeTopicModal
        source={merging}
        topics={topics}
        onClose={() => setMerging(null)}
        onMerged={(name) => {
          setMerging(null)
          toast(`Topik digabungkan menjadi ${name}.`)
          onChanged()
        }}
      />
      <SplitTopicModal
        request={splitting}
        onClose={() => setSplitting(null)}
        onSplit={(name) => {
          setSplitting(null)
          toast(`Topik ${name} dipisahkan kembali.`)
          onChanged()
        }}
      />
    </>
  )

  return {
    edit: setEditing,
    merge: setMerging,
    split: (topic: TopicDetail) => setSplitting({ topic }),
    dialogs,
  }
}
