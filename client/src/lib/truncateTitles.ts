const CLIPPED = ".truncate, [class*='line-clamp-']"

function isClipped(element: HTMLElement) {
  return element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1
}

export function showClippedText() {
  document.addEventListener("mouseover", (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(CLIPPED) : null
    if (!target || (target.title && !target.dataset.autoTitle)) return
    const text = target.textContent?.trim() ?? ""
    if (text && isClipped(target)) {
      target.title = text
      target.dataset.autoTitle = "true"
    } else if (target.dataset.autoTitle) {
      target.removeAttribute("title")
      delete target.dataset.autoTitle
    }
  })
}
