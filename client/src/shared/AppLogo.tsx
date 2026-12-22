import { GraduationCap } from "lucide-react"

const AppLogo = () => {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-500">
        <GraduationCap size={20} className="text-white" />
      </div>
      <p className="type-item-title">ExamManager</p>
    </div>
  )
}

export default AppLogo
