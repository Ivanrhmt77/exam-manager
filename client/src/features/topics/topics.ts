import type { TopicDetail } from "@/features/topics/api"

export function otherMaterialCount(topic: TopicDetail | undefined, materialId: string) {
  if (!topic) return 0
  return topic.materials.filter((material) => material.material_id !== materialId).length
}

export function emptyTopicIds(topics: TopicDetail[]) {
  return topics.filter((topic) => topic.material_count === 0).map((topic) => topic.id)
}

export function linkedMaterialCount(topics: TopicDetail[]) {
  return new Set(topics.flatMap((topic) => topic.materials.map((material) => material.material_id))).size
}

export type MergeNameChoice = "target" | "source" | "new"

export function mergedName(choice: MergeNameChoice, sourceName: string, targetName: string, newName: string) {
  if (choice === "source") return sourceName
  if (choice === "new") return newName.trim()
  return targetName
}
