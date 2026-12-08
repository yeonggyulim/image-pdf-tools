import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import Dropzone from '../components/Dropzone'
import {
  baseName,
  canvasToBlobWithBackground,
  downloadBlob,
  formatBytes,
  loadImageElement,
  toSourceFile,
  type SourceFile,
} from '../lib/utils'

type Effect = 'mosaic' | 'blur'
type Tool = 'brush' | 'box'
type Point = { x: number; y: number }

interface Op {
  effect: Effect
  tool: Tool
  radius: number
  points: Point[]
  rect?: { x: number; y: number; w: number; h: number }
}

export default function MosaicTab() {
  const [source, setSource] = useState<SourceFile | null>(null)
  const [tool, setTool] = useState<Tool>('brush')
  const [effect, setEffect] = useState<Effect>('mosaic')
  const [brushPct, setBrushPct] = useState(9)
  const [strength, setStrength] = useState(35)
  const [opCount, setOpCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const displayRef = useRef<HTMLCanvasElement | null>(null)
  const opsRef = useRef<Op[]>([])
  const strokeRef = useRef<Op | null>(null)
  const rafRef = useRef(0)
  const strengthRef = useRef(strength)
  strengthRef.current = strength

  const canvases = useMemo(
    () => ({
      orig: document.createElement('canvas'),
      mosaicLayer: document.createElement('canvas'),
      blurLayer: document.createElement('canvas'),
      mosaicMask: document.createElement('canvas'),
      blurMask: document.createElement('canvas'),
      mosaicBackup: document.createElement('canvas'),
      blurBackup: document.createElement('canvas'),
      tmp: document.createElement('canvas'),
      small: document.createElement('canvas'),
    }),
    [],
  )

  const composite = useCallback(() => {
    const canvas = displayRef.current
    if (!canvas) return
    const { orig, mosaicLayer, blurLayer, mosaicMask, blurMask, tmp } = canvases
    const w = orig.width
    const h = orig.height
    if (!w || !h) return
    const ctx = canvas.getContext('2d')
    const tctx = tmp.getContext('2d')
    if (!ctx || !tctx) return

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(orig, 0, 0)

    const pairs: Array<[HTMLCanvasElement, HTMLCanvasElement]> = [
      [mosaicLayer, mosaicMask],
      [blurLayer, blurMask],
    ]
    for (const [layer, mask] of pairs) {
      tctx.globalCompositeOperation = 'source-over'
      tctx.clearRect(0, 0, w, h)
      tctx.drawImage(layer, 0, 0)
      tctx.globalCompositeOperation = 'destination-in'
      tctx.drawImage(mask, 0, 0)
      tctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(tmp, 0, 0)
    }
  }, [canvases])

  /** 원본에서 모자이크/블러 레이어를 만든다. (canvas filter 미지원 브라우저에서도 동작하도록 축소·확대 사용) */
  const buildLayers = useCallback(() => {
    const { orig, mosaicLayer, blurLayer, small } = canvases
    const w = orig.width
    const h = orig.height
    if (!w || !h) return
    const block = Math.max(4, Math.round((w / 200) * (strengthRef.current / 20)))

    // 모자이크: 또렷한 픽셀 블록
    small.width = Math.max(1, Math.ceil(w / block))
    small.height = Math.max(1, Math.ceil(h / block))
    const sctx = small.getContext('2d')
    if (!sctx) return
    sctx.clearRect(0, 0, small.width, small.height)
    sctx.drawImage(orig, 0, 0, small.width, small.height)

    mosaicLayer.width = w
    mosaicLayer.height = h
    const mctx = mosaicLayer.getContext('2d')
    if (!mctx) return
    mctx.imageSmoothingEnabled = false
    mctx.clearRect(0, 0, w, h)
    mctx.drawImage(small, 0, 0, w, h)

    // 블러: 부드러운 축소·확대
    const factor = Math.max(2, Math.round(block / 2))
    small.width = Math.max(1, Math.ceil(w / factor))
    small.height = Math.max(1, Math.ceil(h / factor))
    const sctx2 = small.getContext('2d')
    if (!sctx2) return
    sctx2.clearRect(0, 0, small.width, small.height)
    sctx2.drawImage(orig, 0, 0, small.width, small.height)

    blurLayer.width = w
    blurLayer.height = h
    const bctx = blurLayer.getContext('2d')
    if (!bctx) return
    bctx.imageSmoothingEnabled = true
    bctx.imageSmoothingQuality = 'high'
    bctx.clearRect(0, 0, w, h)
    bctx.drawImage(small, 0, 0, w, h)
  }, [canvases])

  const maskCtxFor = useCallback(
    (e: Effect): CanvasRenderingContext2D | null =>
      (e === 'mosaic' ? canvases.mosaicMask : canvases.blurMask).getContext('2d'),
    [canvases],
  )

  const paintOp = useCallback((op: Op, ctx: CanvasRenderingContext2D) => {
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#ffffff'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (op.tool === 'box' && op.rect) {
      ctx.fillRect(op.rect.x, op.rect.y, op.rect.w, op.rect.h)
      return
    }
    const pts = op.points
    if (pts.length === 1) {
      ctx.beginPath()
      ctx.arc(pts[0].x, pts[0].y, op.radius, 0, Math.PI * 2)
      ctx.fill()
      return
    }
    ctx.lineWidth = op.radius * 2
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.stroke()
  }, [])

  const rebuildMasks = useCallback(() => {
    const { orig, mosaicMask, blurMask } = canvases
    const w = orig.width
    const h = orig.height
    const mctx = mosaicMask.getContext('2d')
    const bctx = blurMask.getContext('2d')
    if (!mctx || !bctx) return
    mctx.clearRect(0, 0, w, h)
    bctx.clearRect(0, 0, w, h)
    for (const op of opsRef.current) paintOp(op, op.effect === 'mosaic' ? mctx : bctx)
  }, [canvases, paintOp])

  const schedulePaint = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      composite()
    })
  }, [composite])

  // 이미지 로드
  useEffect(() => {
    if (!source) return
    let cancelled = false
    setLoading(true)
    setError('')
    const {
      orig,
      mosaicLayer,
      blurLayer,
      mosaicMask,
      blurMask,
      mosaicBackup,
      blurBackup,
      tmp,
    } = canvases

    ;(async () => {
      try {
        const img = await loadImageElement(source.url)
        if (cancelled) return
        const w = img.naturalWidth || source.width
        const h = img.naturalHeight || source.height
        orig.width = w
        orig.height = h
        const octx = orig.getContext('2d')
        if (!octx) return
        octx.clearRect(0, 0, w, h)
        octx.drawImage(img, 0, 0, w, h)
        for (const c of [mosaicLayer, blurLayer, mosaicMask, blurMask, mosaicBackup, blurBackup, tmp]) {
          c.width = w
          c.height = h
        }
        opsRef.current = []
        strokeRef.current = null
        setOpCount(0)
        buildLayers()
        rebuildMasks()
        composite()
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : '이미지를 불러오지 못했습니다.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [source, canvases, buildLayers, rebuildMasks, composite])

  // 강도 변경 → 레이어 다시 만들기
  useEffect(() => {
    if (!canvases.orig.width) return
    buildLayers()
    composite()
  }, [strength, canvases, buildLayers, composite])

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    },
    [],
  )

  const onDropFiles = async (files: File[]) => {
    const file = files[0]
    if (!file) return
    setError('')
    try {
      const sf = await toSourceFile(file)
      setSource(sf)
    } catch (err) {
      setError(err instanceof Error ? err.message : '이미지를 불러오지 못했습니다.')
    }
  }

  const toPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const canvas = e.currentTarget
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    }
  }

  const brushRadius = () => Math.max(3, Math.round(((canvases.orig.width || 1200) * brushPct) / 200))

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!source || loading) return
    if ((e.pointerType === 'mouse' && e.button !== 0) || !e.isPrimary) return
    const p = toPoint(e)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
    const radius = brushRadius()
    const op: Op =
      tool === 'brush'
        ? { effect, tool, radius, points: [p] }
        : { effect, tool, radius, points: [p], rect: { x: p.x, y: p.y, w: 0, h: 0 } }
    strokeRef.current = op

    if (tool === 'box') {
      const w = canvases.orig.width
      const h = canvases.orig.height
      for (const [backup, mask] of [
        [canvases.mosaicBackup, canvases.mosaicMask],
        [canvases.blurBackup, canvases.blurMask],
      ] as const) {
        const bctx = backup.getContext('2d')
        if (!bctx) continue
        bctx.globalCompositeOperation = 'source-over'
        bctx.clearRect(0, 0, w, h)
        bctx.drawImage(mask, 0, 0)
      }
    } else {
      const ctx = maskCtxFor(effect)
      if (ctx) paintOp(op, ctx)
      schedulePaint()
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const op = strokeRef.current
    if (!op) return
    const p = toPoint(e)
    const last = op.points[op.points.length - 1]
    if (Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) return
    op.points.push(p)

    if (op.tool === 'brush') {
      const ctx = maskCtxFor(op.effect)
      if (!ctx) return
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = '#ffffff'
      ctx.fillStyle = '#ffffff'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.lineWidth = op.radius * 2
      ctx.beginPath()
      ctx.moveTo(last.x, last.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(p.x, p.y, op.radius, 0, Math.PI * 2)
      ctx.fill()
    } else {
      const start = op.points[0]
      op.rect = {
        x: Math.min(start.x, p.x),
        y: Math.min(start.y, p.y),
        w: Math.abs(p.x - start.x),
        h: Math.abs(p.y - start.y),
      }
      const mask = maskCtxFor(op.effect)
      const backup = op.effect === 'mosaic' ? canvases.mosaicBackup : canvases.blurBackup
      if (!mask) return
      mask.globalCompositeOperation = 'source-over'
      mask.clearRect(0, 0, mask.canvas.width, mask.canvas.height)
      mask.drawImage(backup, 0, 0)
      paintOp(op, mask)
    }
    schedulePaint()
  }

  const onPointerUp = () => {
    const op = strokeRef.current
    if (!op) return
    strokeRef.current = null
    if (op.tool === 'box' && (!op.rect || (op.rect.w < 3 && op.rect.h < 3))) {
      // 드래그 없이 탭만 한 경우 무시
      rebuildMasks()
      composite()
      return
    }
    opsRef.current.push(op)
    setOpCount(opsRef.current.length)
    schedulePaint()
  }

  const undo = () => {
    if (!opsRef.current.length) return
    opsRef.current.pop()
    setOpCount(opsRef.current.length)
    rebuildMasks()
    composite()
  }

  const reset = () => {
    opsRef.current = []
    setOpCount(0)
    rebuildMasks()
    composite()
  }

  const download = async (type: 'image/png' | 'image/jpeg') => {
    const canvas = displayRef.current
    if (!canvas || !source) return
    try {
      const blob = await canvasToBlobWithBackground(canvas, type, 0.95)
      downloadBlob(blob, `${baseName(source.file.name)}-모자이크.${type === 'image/png' ? 'png' : 'jpg'}`)
    } catch {
      setError('저장에 실패했습니다. 다른 사진으로 다시 시도해 주세요.')
    }
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>사진 모자이크</h2>
        <p>
          얼굴·번호판·주소처럼 가려야 할 부분을 손가락이나 마우스로 칠하면 모자이크/블러 처리돼요. 원본 해상도
          그대로 저장되니 인쇄해도 깨지지 않습니다.
        </p>
      </div>

      {error && <p className="alert">{error}</p>}

      {!source ? (
        <Dropzone
          title="가릴 사진 선택"
          hint="JPG · PNG · WebP — 눌러서 선택하거나 끌어다 놓으세요"
          onFiles={onDropFiles}
        />
      ) : (
        <>
          <div className="toolbar">
            <div className="seg" role="group" aria-label="도구 선택">
              <button type="button" className={tool === 'brush' ? 'on' : ''} onClick={() => setTool('brush')}>
                🖌️ 브러시
              </button>
              <button type="button" className={tool === 'box' ? 'on' : ''} onClick={() => setTool('box')}>
                ▭ 박스
              </button>
            </div>
            <div className="seg" role="group" aria-label="효과 선택">
              <button type="button" className={effect === 'mosaic' ? 'on' : ''} onClick={() => setEffect('mosaic')}>
                모자이크
              </button>
              <button type="button" className={effect === 'blur' ? 'on' : ''} onClick={() => setEffect('blur')}>
                블러
              </button>
            </div>
          </div>

          <div className="stage">
            <canvas
              ref={displayRef}
              className="stage-canvas"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
            {loading && <div className="stage-loading">불러오는 중…</div>}
          </div>

          <div className="sliders">
            <label className="slider">
              <span>
                브러시 크기 <b>{brushPct}%</b>
              </span>
              <input
                type="range"
                min={2}
                max={30}
                value={brushPct}
                onChange={(e) => setBrushPct(Number(e.target.value))}
              />
            </label>
            <label className="slider">
              <span>
                {effect === 'mosaic' ? '모자이크 강도' : '블러 강도'} <b>{strength}</b>
              </span>
              <input
                type="range"
                min={5}
                max={100}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="actions">
            <button type="button" className="btn ghost" onClick={undo} disabled={!opCount}>
              ↶ 되돌리기
            </button>
            <button type="button" className="btn ghost" onClick={reset} disabled={!opCount}>
              초기화
            </button>
            <button type="button" className="btn primary" onClick={() => download('image/png')}>
              PNG 저장
            </button>
            <button type="button" className="btn primary" onClick={() => download('image/jpeg')}>
              JPG 저장
            </button>
          </div>

          <p className="meta">
            원본 {formatBytes(source.file.size)} · {source.width}×{source.height}px · 적용 {opCount}개
          </p>

          <Dropzone compact title="다른 사진 선택" onFiles={onDropFiles} />
        </>
      )}
    </section>
  )
}
