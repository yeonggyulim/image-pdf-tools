import { useEffect, useState } from 'react'
import Dropzone from '../components/Dropzone'
import {
  baseName,
  canvasToBlobWithBackground,
  downloadBlob,
  drawToCanvas,
  extensionFor,
  formatBytes,
  loadImageElement,
  toSourceFile,
  type SourceFile,
} from '../lib/utils'

type TargetFormat = 'image/webp' | 'image/jpeg' | 'image/png'

interface Result {
  blob: Blob
  width: number
  height: number
}

const TARGETS: Array<{ value: TargetFormat; label: string; note: string }> = [
  { value: 'image/webp', label: 'WebP', note: '용량 최소 · 웹 최적' },
  { value: 'image/jpeg', label: 'JPG', note: '어디서나 호환' },
  { value: 'image/png', label: 'PNG', note: '투명 배경 유지' },
]

export default function ConvertTab() {
  const [items, setItems] = useState<SourceFile[]>([])
  const [target, setTarget] = useState<TargetFormat>('image/webp')
  const [results, setResults] = useState<Record<string, Result>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!items.length) {
      setResults({})
      return
    }
    let cancelled = false
    setBusy(true)
    const timer = window.setTimeout(async () => {
      const next: Record<string, Result> = {}
      try {
        for (const item of items) {
          if (cancelled) return
          const img = await loadImageElement(item.url)
          const canvas = drawToCanvas(img, 0)
          const blob = await canvasToBlobWithBackground(canvas, target, 0.92)
          if (cancelled) return
          next[item.id] = { blob, width: canvas.width, height: canvas.height }
        }
        if (cancelled) return
        setResults(next)
        setError('')
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : '변환 중 문제가 발생했습니다.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    }, 200)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [items, target])

  const addFiles = async (files: File[]) => {
    setError('')
    const added: SourceFile[] = []
    for (const file of files) {
      try {
        added.push(await toSourceFile(file))
      } catch {
        setError(`"${file.name}" 파일을 열지 못했어요. 지원하지 않는 형식일 수 있습니다.`)
      }
    }
    if (added.length) setItems((prev) => [...prev, ...added])
  }

  const downloadOne = (item: SourceFile) => {
    const result = results[item.id]
    if (!result) return
    downloadBlob(result.blob, `${baseName(item.file.name)}.${extensionFor(target)}`)
  }

  const downloadZip = async () => {
    const ready = items.filter((item) => results[item.id])
    if (!ready.length) return
    try {
      const JSZip = (await import('jszip')).default
      const zip = new JSZip()
      const used = new Map<string, number>()
      for (const item of ready) {
        const stem = baseName(item.file.name)
        const seen = used.get(stem) ?? 0
        used.set(stem, seen + 1)
        zip.file(`${stem}${seen ? `-${seen + 1}` : ''}.${extensionFor(target)}`, results[item.id].blob)
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(blob, `변환-${extensionFor(target)}-${ready.length}장.zip`)
    } catch {
      setError('ZIP 파일을 만드는 데 실패했습니다.')
    }
  }

  const totalBefore = items.reduce((sum, item) => sum + item.file.size, 0)
  const totalAfter = items.reduce((sum, item) => sum + (results[item.id]?.blob.size ?? 0), 0)

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>포맷 변환 (WebP · JPG · PNG)</h2>
        <p>여러 이미지를 한 번에 원하는 형식으로 바꿔요. 원본 해상도 그대로 변환되고, 결과 용량도 바로 보여드립니다.</p>
      </div>

      {error && <p className="alert">{error}</p>}

      <Dropzone
        multiple
        title="변환할 이미지 선택 (여러 장 가능)"
        hint="JPG · PNG · WebP · GIF(첫 프레임) — 눌러서 선택하거나 끌어다 놓으세요"
        onFiles={addFiles}
      />

      <div className="targets">
        {TARGETS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`target-card${target === option.value ? ' on' : ''}`}
            onClick={() => setTarget(option.value)}
          >
            <span className="target-label">{option.label}</span>
            <span className="target-note">{option.note}</span>
          </button>
        ))}
      </div>

      {items.length > 0 && (
        <>
          <div className="summary">
            <div>
              <span className="summary-label">원본 합계</span>
              <strong>{formatBytes(totalBefore)}</strong>
            </div>
            <span className="summary-arrow">→</span>
            <div>
              <span className="summary-label">{extensionFor(target).toUpperCase()} 후</span>
              <strong className="accent">{formatBytes(totalAfter)}</strong>
            </div>
          </div>

          <ul className="file-list">
            {items.map((item) => {
              const result = results[item.id]
              return (
                <li key={item.id} className="file-row">
                  <img src={item.url} alt="" className="thumb" loading="lazy" />
                  <div className="file-info">
                    <div className="file-name" title={item.file.name}>
                      {item.file.name}
                    </div>
                    <div className="file-sizes">
                      <span className="type-tag">{(item.file.type || 'image').replace('image/', '').toUpperCase()}</span>
                      <span>{formatBytes(item.file.size)}</span>
                      <span className="arrow">→</span>
                      <span className="type-tag accent-tag">{extensionFor(target).toUpperCase()}</span>
                      <span className={result ? 'accent' : ''}>
                        {result ? formatBytes(result.blob.size) : busy ? '…' : '-'}
                      </span>
                    </div>
                  </div>
                  <div className="file-actions">
                    <button type="button" className="btn small" disabled={!result} onClick={() => downloadOne(item)}>
                      저장
                    </button>
                    <button
                      type="button"
                      className="btn small ghost"
                      onClick={() => setItems((prev) => prev.filter((p) => p.id !== item.id))}
                    >
                      ✕
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="actions">
            <button
              type="button"
              className="btn primary"
              onClick={downloadZip}
              disabled={!Object.keys(results).length}
            >
              ZIP 일괄 다운로드 ({Object.keys(results).length}장)
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setItems([])
                setResults({})
              }}
            >
              목록 비우기
            </button>
          </div>
        </>
      )}
    </section>
  )
}
