import { useEffect, useRef, useState } from "react"
import { ArrowUp } from "lucide-react"
import { Button } from "@/components/ui/button"

const SHOW_AFTER_PX = 400

export default function ScrollTopButton() {
  const anchor = useRef<HTMLSpanElement>(null)
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const main = anchor.current?.closest("main") ?? null
    setContainer(main)
    if (!main) return
    const update = () => setVisible(main.scrollTop > SHOW_AFTER_PX)
    update()
    main.addEventListener("scroll", update, { passive: true })
    return () => main.removeEventListener("scroll", update)
  }, [])

  return (
    <span ref={anchor}>
      {visible && (
        <Button
          size="icon"
          onClick={() => container?.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Kembali ke atas"
          title="Kembali ke atas"
          className="fixed right-6 bottom-6 z-40 size-11 rounded-full shadow-lg"
        >
          <ArrowUp aria-hidden="true" />
        </Button>
      )}
    </span>
  )
}
