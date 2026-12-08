export interface SourceFile {
  id: string
  file: File
  url: string
  width: number
  height: number
}

let seq = 0

export function uid(): string {
  seq += 1
  return `${Date.now().toString(36)}-${seq}`
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function baseName(name: string): string {
  const stripped = name.replace(/\.[^.]+$/, '')
  return stripped.trim() || 'image'
}

export function extensionFor(mime: string): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 15000)
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다. 지원하지 않는 형식일 수 있어요.'))
    img.src = src
  })
}

export async function toSourceFile(file: File): Promise<SourceFile> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImageElement(url)
    return {
      id: uid(),
      file,
      url,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('파일을 만드는 데 실패했습니다.'))),
      type,
      quality,
    )
  })
}

/** JPG는 투명 영역이 검게 나오므로 흰 배경을 깔아 변환한다. */
export function canvasToBlobWithBackground(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  if (type !== 'image/jpeg') return canvasToBlob(canvas, type, quality)
  const flat = document.createElement('canvas')
  flat.width = canvas.width
  flat.height = canvas.height
  const ctx = flat.getContext('2d')
  if (!ctx) return canvasToBlob(canvas, type, quality)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, flat.width, flat.height)
  ctx.drawImage(canvas, 0, 0)
  return canvasToBlob(flat, type, quality)
}

export function drawToCanvas(img: HTMLImageElement, maxWidth: number): HTMLCanvasElement {
  const naturalW = img.naturalWidth || img.width
  const naturalH = img.naturalHeight || img.height
  const scale = maxWidth > 0 ? Math.min(1, maxWidth / naturalW) : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(naturalW * scale))
  canvas.height = Math.max(1, Math.round(naturalH * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)
}
