import { Menu } from "@base-ui/react/menu"
import { Separator } from "@base-ui/react/separator"
import { MoreHorizontal, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type MenuAction = {
  label: string
  icon: LucideIcon
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  hidden?: boolean
}

export function ActionMenu({
  label,
  actions,
  triggerLabel,
}: {
  label: string
  actions: MenuAction[]
  triggerLabel?: string
}) {
  const visible = actions.filter((action) => !action.hidden)
  const regular = visible.filter((action) => !action.danger)
  const danger = visible.filter((action) => action.danger)
  if (visible.length === 0) return null

  const item = (action: MenuAction) => (
    <Menu.Item
      key={action.label}
      onClick={action.onSelect}
      disabled={action.disabled}
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 type-label outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        action.danger
          ? "text-danger-700 data-highlighted:bg-danger-50"
          : "text-fg-secondary data-highlighted:bg-surface-hover data-highlighted:text-fg",
      )}
    >
      <action.icon className="size-4 shrink-0" aria-hidden="true" />
      {action.label}
    </Menu.Item>
  )

  return (
    <Menu.Root>
      <Menu.Trigger
        render={
          triggerLabel ? (
            <Button variant="outline" />
          ) : (
            <Button variant="ghost" size="icon-sm" aria-label={label} title="Aksi lain" />
          )
        }
      >
        <MoreHorizontal aria-hidden="true" />
        {triggerLabel}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-50">
          <Menu.Popup className="min-w-48 origin-(--transform-origin) rounded-lg border border-line bg-surface p-1 shadow-lg transition-[opacity,scale] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            {regular.map(item)}
            {regular.length > 0 && danger.length > 0 && <Separator className="my-1 h-px bg-line" />}
            {danger.map(item)}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

type RowActionsProps = {
  name: string
  primary?: { label: string; icon: LucideIcon; onClick: () => void }
  actions: MenuAction[]
}

export default function RowActions({ name, primary, actions }: RowActionsProps) {
  return (
    <div className="flex items-center justify-end gap-1">
      {primary && (
        <Button variant="ghost" size="sm" onClick={primary.onClick} className="text-fg-secondary hover:text-fg">
          <primary.icon aria-hidden="true" />
          {primary.label}
        </Button>
      )}
      <ActionMenu label={`Aksi lain untuk ${name}`} actions={actions} />
    </div>
  )
}
