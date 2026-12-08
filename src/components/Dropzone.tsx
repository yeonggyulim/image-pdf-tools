import { useRef, useState } from 'react'
import type { DragEvent } from 'react'

interface Props {
  onFiles: (files: File[]) => void
  multiple?: boolean
  accept?: string
  title: string
  hint?: string
  compact?: boolean
}

export default function Dropzone({
  onFiles,
  multiple = false,
  accept = 'image/*',
  title,
  hint,
  compact = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handle = (list: FileList | null) => {
    if (!list || list.length === 0) return
    const files = Array.from(list)
    onFiles(multiple ? files : files.slice(0, 1))
    if (inputRef.current) inputRef.current.value = ''
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    handle(e.dataTransfer.files)
  }

  return (
    <div
      className={`dropzone${dragging ? ' is-dragging' : ''}${compact ? ' is-compact' : ''}`}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => handle(e.target.files)}
        hidden
      />
      <div className="dropzone-icon" aria-hidden="true">
        {compact ? '＋' : '🖼️'}
      </div>
      <div className="dropzone-title">{title}</div>
      {hint && <div className="dropzone-hint">{hint}</div>}
    </div>
  )
}
