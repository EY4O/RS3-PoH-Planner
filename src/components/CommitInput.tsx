import { useRef, useState, type InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string | number
  type?: 'text' | 'number'
  /** Called one time with the new text: on Enter, when the field loses focus, or on a spinner step. */
  onCommit: (value: string) => void
}

/**
 * A text or number field that keeps what you type to itself until you press Enter or leave
 * the field. The plan then changes one time (one undo step), not at each key. Escape puts
 * the old value back.
 */
export default function CommitInput({ value, type = 'text', onCommit, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const cancelled = useRef(false)
  const finish = () => {
    if (!cancelled.current && draft !== null && draft !== String(value)) onCommit(draft)
    cancelled.current = false
    setDraft(null)
  }
  return (
    <input
      {...rest}
      type={type}
      value={draft ?? String(value)}
      onChange={(e) => {
        // The arrows of a number field (and the arrow keys) are not typing: apply them at once.
        const typed = !!(e.nativeEvent as InputEvent).inputType
        if (type === 'number' && !typed) {
          setDraft(null)
          onCommit(e.target.value)
        } else setDraft(e.target.value)
      }}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape' && draft !== null) {
          // Only this field reacts: the planner must not also clear the selection.
          e.nativeEvent.stopPropagation()
          cancelled.current = true
          e.currentTarget.blur()
        }
      }}
    />
  )
}
