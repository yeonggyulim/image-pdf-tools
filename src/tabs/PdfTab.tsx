import { useEffect, useRef, useState } from 'react'
import type { PDFDocument, PDFImage } from 'pdf-lib'
import Dropzone from '../components/Dropzone'
import {
  baseName,
  canvasToBlobWithBackground,
  downloadBlob,
  drawToCanvas,
  formatBytes,
  loadImageElement,
  toSourceFile,
  type SourceFile,
} from '../lib/utils'

type PageMode = 'a4' | 'original'
type Margin = 0 | 18 | 36

const A4 = { w: 595.28, h: 841.89 }
const PX_TO_PT = 0.75 // 96dpi 기준

async function embedImage(pdf: PDFDocument, item: SourceFile): Promise<PDFImage> {
  const type = (item.file.type || '').toLowerCase()
  try {
    if (type === 'image/jpeg' || type === 'image/jpg') {
      return await pdf.embedJpg(await item.file.arrayBuffer())
    }
    if (type === 'image/png') {
      return await pdf.embedPng(await item.file.arrayBuffer())
    }
  } catch {
    // 인터레이스 PNG, 16bit PNG 등은 캔버스를 거쳐 JPG로 변환해 넣는다.
  }
  const img = await loadImageElement(item.url)
  const canvas = drawToCanvas(img, 2400)
  const blob = await canvasToBlobWithBackground(canvas, 'image/jpeg', 0.92)
  return await pdf.embedJpg(await blob.arrayBuffer())
}

export default function PdfTab() {
  const [items, setItems] = useState<SourceFile[]>([])
  const [mode, setMode] = useState<PageMode>('a4')
  const [margin, setMargin] = useState<Margin>(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const pdfUrlRef = useRef<string | null>(null)

  useEffect(() => {
    setPdfBlob(null)
    if (pdfUrlRef.current) {
      URL.revokeObjectURL(pdfUrlRef.current)
      pdfUrlRef.current = null
    }
  }, [items, mode, margin])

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

  const move = (index: number, dir: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev]
      const target = index + dir
      if (target < 0 || target >= next.length) return prev
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    })
  }

  const build = async () => {
    if (!items.length || busy) return
    setBusy(true)
    setError('')
    try {
      const pdfLib = await import('pdf-lib')
      const pdf = await pdfLib.PDFDocument.create()
      for (const item of items) {
        const image = await embedImage(pdf, item)
        if (mode === 'a4') {
          const page = pdf.addPage([A4.w, A4.h])
          const usableW = A4.w - margin * 2
          const usableH = A4.h - margin * 2
          const scale = Math.min(usableW / image.width, usableH / image.height)
          const drawW = image.width * scale
          const drawH = image.height * scale
          page.drawImage(image, {
            x: (A4.w - drawW) / 2,
            y: (A4.h - drawH) / 2,
            width: drawW,
            height: drawH,
          })
        } else {
          const drawW = image.width * PX_TO_PT
          const drawH = image.height * PX_TO_PT
          const page = pdf.addPage([drawW, drawH])
          page.drawImage(image, { x: 0, y: 0, width: drawW, height: drawH })
        }
      }
      pdf.setTitle('이미지 PDF')
      pdf.setProducer('image-pdf-tools')
      const bytes = await pdf.save()
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current)
      pdfUrlRef.current = URL.createObjectURL(blob)
      setPdfBlob(blob)
    } catch {
      setError('PDF를 만드는 데 실패했습니다. 사진 수를 줄이거나 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const download = () => {
    if (!pdfBlob || !items.length) return
    const name = items.length === 1 ? baseName(items[0].file.name) : `사진-${items.length}장`
    downloadBlob(pdfBlob, `${name}.pdf`)
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>이미지 → PDF 합치기</h2>
        <p>
          사진 여러 장을 순서대로 하나의 PDF로 묶어요. 서류 제출용은 A4 세로 맞춤, 원본 비율 그대로가 필요하면 이미지
          원본 크기를 고르세요.
        </p>
      </div>

      {error && <p className="alert">{error}</p>}

      <Dropzone
        multiple
        title="PDF로 묶을 사진 선택 (여러 장 가능)"
        hint="JPG · PNG · WebP — 선택한 순서대로 페이지가 됩니다"
        onFiles={addFiles}
      />

      {items.length > 0 && (
        <>
          <ol className="file-list reorder-list">
            {items.map((item, index) => (
              <li key={item.id} className="file-row">
                <span className="page-no">{index + 1}</span>
                <img src={item.url} alt="" className="thumb" loading="lazy" />
                <div className="file-info">
                  <div className="file-name" title={item.file.name}>
                    {item.file.name}
                  </div>
                  <div className="file-sizes">
                    <span>{formatBytes(item.file.size)}</span>
                    <span>·</span>
                    <span>
                      {item.width}×{item.height}px
                    </span>
                  </div>
                </div>
                <div className="file-actions">
                  <button type="button" className="btn small ghost" onClick={() => move(index, -1)} disabled={index === 0} aria-label="위로">
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => move(index, 1)}
                    disabled={index === items.length - 1}
                    aria-label="아래로"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => setItems((prev) => prev.filter((p) => p.id !== item.id))}
                    aria-label="삭제"
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ol>

          <div className="controls">
            <div className="control-group">
              <span className="control-label">페이지 크기</span>
              <div className="seg" role="group" aria-label="페이지 크기">
                <button type="button" className={mode === 'a4' ? 'on' : ''} onClick={() => setMode('a4')}>
                  A4 세로 맞춤
                </button>
                <button
                  type="button"
                  className={mode === 'original' ? 'on' : ''}
                  onClick={() => setMode('original')}
                >
                  이미지 원본 크기
                </button>
              </div>
            </div>

            {mode === 'a4' && (
              <div className="control-group">
                <span className="control-label">여백</span>
                <div className="seg" role="group" aria-label="여백">
                  <button type="button" className={margin === 0 ? 'on' : ''} onClick={() => setMargin(0)}>
                    없음
                  </button>
                  <button type="button" className={margin === 18 ? 'on' : ''} onClick={() => setMargin(18)}>
                    보통
                  </button>
                  <button type="button" className={margin === 36 ? 'on' : ''} onClick={() => setMargin(36)}>
                    넓게
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="actions">
            <button type="button" className="btn primary" onClick={build} disabled={busy}>
              {busy ? 'PDF 만드는 중…' : `PDF 만들기 (${items.length}페이지)`}
            </button>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setItems([])
                setPdfBlob(null)
              }}
            >
              목록 비우기
            </button>
          </div>

          {pdfBlob && (
            <div className="result-card">
              <div className="result-icon" aria-hidden="true">
                📄
              </div>
              <div className="result-info">
                <strong>PDF 준비 완료</strong>
                <span>
                  {items.length}페이지 · {formatBytes(pdfBlob.size)}
                </span>
              </div>
              <div className="file-actions">
                <button type="button" className="btn primary" onClick={download}>
                  다운로드
                </button>
                {pdfUrlRef.current && (
                  <a className="btn small ghost" href={pdfUrlRef.current} target="_blank" rel="noreferrer">
                    미리보기
                  </a>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
