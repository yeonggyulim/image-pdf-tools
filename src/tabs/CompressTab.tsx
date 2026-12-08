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

type OutputFormat = 'image/jpeg' | 'image/webp' | 'image/png'

interface Result {
  blob: Blob
  width: number
  height: number
}

const WIDTH_OPTIONS = [
  { value: 0, label: '원본' },
  { value: 1920, label: '1920px' },
  { value: 1280, label: '1280px' },
  { value: 800, label: '800px' },
]

const FORMAT_OPTIONS: Array<{ value: OutputFormat; label: string }> = [
  { value: 'image/jpeg', label: 'JPG' },
  { value: 'image/webp', label: 'WebP' },
  { value: 'image/png', label: 'PNG' },
]

export default function CompressTab() {
  const [items, setItems] = useState<SourceFile[]>([])
  const [quality, setQuality] = useState(80)
  const [maxWidth, setMaxWidth] = useState(1920)
  const [format, setFormat] = useState<OutputFormat>('image/jpeg')
  const [results, setResults] = useState<Record<string, Result>>({})
  const [busy, setBusy] = useState(false)
  const [zipping, setZipping] = useState(false)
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
          const canvas = drawToCanvas(img, maxWidth)
          const blob = await canvasToBlobWithBackground(canvas, format, quality / 100)
          if (cancelled) return
          next[item.id] = { blob, width: canvas.width, height: canvas.height }
        }
        if (cancelled) return
        setResults(next)
        setError('')
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : '압축 중 문제가 발생했습니다.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [items, quality, maxWidth, format])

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

  const removeItem = (id: string) => setItems((prev) => prev.filter((item) => item.id !== id))
  const clearAll = () => {
    setItems([])
    setResults({})
  }

  const doneCount = items.filter((item) => results[item.id]).length
  const totalOriginal = items.reduce((sum, item) => sum + item.file.size, 0)
  const totalCompressed = items.reduce((sum, item) => sum + (results[item.id]?.blob.size ?? 0), 0)
  const totalSaving =
    totalOriginal > 0 && totalCompressed > 0
      ? Math.round((1 - totalCompressed / totalOriginal) * 100)
      : 0

  const downloadOne = (item: SourceFile) => {
    const result = results[item.id]
    if (!result) return
    const ext = extensionFor(format)
    downloadBlob(result.blob, `${baseName(item.file.name)}-${result.width}px.${ext}`)
  }

  const downloadZip = async () => {
    if (!doneCount) return
    setZipping(true)
    try {
      const JSZip = (await import('jszip')).default
      const zip = new JSZip()
      const ext = extensionFor(format)
      const used = new Map<string, number>()
      for (const item of items) {
        const result = results[item.id]
        if (!result) continue
        const stem = `${baseName(item.file.name)}-${result.width}px`
        const seen = used.get(stem) ?? 0
        used.set(stem, seen + 1)
        zip.file(`${stem}${seen ? `-${seen + 1}` : ''}.${ext}`, result.blob)
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      downloadBlob(blob, `압축이미지-${doneCount}장.zip`)
    } catch {
      setError('ZIP 파일을 만드는 데 실패했습니다.')
    } finally {
      setZipping(false)
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>이미지 용량 줄이기</h2>
        <p>
          여러 장을 한 번에 압축하고 원본과 비교해 보세요. 품질과 최대 너비를 조절하면 결과가 바로 갱신됩니다.
        </p>
      </div>

      {error && <p className="alert">{error}</p>}

      <Dropzone
        multiple
        title="압축할 사진 선택 (여러 장 가능)"
        hint="JPG · PNG · WebP — 눌러서 선택하거나 끌어다 놓으세요"
        onFiles={addFiles}
      />

      <div className="controls">
        <label className="slider">
          <span>
            품질 <b>{quality}%</b>
          </span>
          <input
            type="range"
            min={10}
            max={100}
            step={1}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </label>

        <div className="control-group">
          <span className="control-label">최대 너비</span>
          <div className="seg" role="group" aria-label="최대 너비">
            {WIDTH_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={maxWidth === option.value ? 'on' : ''}
                onClick={() => setMaxWidth(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <span className="control-label">저장 형식</span>
          <div className="seg" role="group" aria-label="저장 형식">
            {FORMAT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={format === option.value ? 'on' : ''}
                onClick={() => setFormat(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <>
          <div className="summary">
            <div>
              <span className="summary-label">원본 합계</span>
              <strong>{formatBytes(totalOriginal)}</strong>
            </div>
            <span className="summary-arrow">→</span>
            <div>
              <span className="summary-label">압축 후</span>
              <strong className="accent">{formatBytes(totalCompressed)}</strong>
            </div>
            <div className={`summary-saving${totalSaving > 0 ? ' good' : ''}`}>
              {busy && !totalCompressed ? '계산 중…' : totalSaving > 0 ? `-${totalSaving}%` : '0%'}
            </div>
          </div>

          <ul className="file-list">
            {items.map((item) => {
              const result = results[item.id]
              const saving =
                result && item.file.size > 0
                  ? Math.round((1 - result.blob.size / item.file.size) * 100)
                  : null
              return (
                <li key={item.id} className="file-row">
                  <img src={item.url} alt="" className="thumb" loading="lazy" />
                  <div className="file-info">
                    <div className="file-name" title={item.file.name}>
                      {item.file.name}
                    </div>
                    <div className="file-sizes">
                      <span>{formatBytes(item.file.size)}</span>
                      <span className="arrow">→</span>
                      <span className={result ? 'accent' : ''}>
                        {result ? formatBytes(result.blob.size) : busy ? '…' : '-'}
                      </span>
                      {saving !== null && (
                        <span className={`badge-saving${saving > 0 ? ' good' : ''}`}>
                          {saving > 0 ? `-${saving}%` : `${saving}%`}
                        </span>
                      )}
                    </div>
                    {result && (
                      <div className="file-dims">
                        {result.width}×{result.height}px
                      </div>
                    )}
                  </div>
                  <div className="file-actions">
                    <button
                      type="button"
                      className="btn small"
                      disabled={!result}
                      onClick={() => downloadOne(item)}
                    >
                      저장
                    </button>
                    <button type="button" className="btn small ghost" onClick={() => removeItem(item.id)}>
                      ✕
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="actions">
            <button type="button" className="btn primary" onClick={downloadZip} disabled={!doneCount || zipping}>
              {zipping ? 'ZIP 만드는 중…' : `ZIP 일괄 다운로드 (${doneCount}장)`}
            </button>
            <button type="button" className="btn ghost" onClick={clearAll}>
              목록 비우기
            </button>
          </div>
        </>
      )}
    </section>
  )
}
