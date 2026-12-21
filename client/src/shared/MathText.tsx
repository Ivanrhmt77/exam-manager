import { Fragment } from "react"
import { mathParts } from "@/shared/math"

export default function MathText({ text }: { text: string }) {
  return (
    <>
      {mathParts(text).map((part, index) =>
        part.kind === "sup" ? (
          <sup key={index}>{part.text}</sup>
        ) : part.kind === "sub" ? (
          <sub key={index}>{part.text}</sub>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </>
  )
}
