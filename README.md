# 이미지·PDF 도구 모음 (image-pdf-tools)

브라우저에서 바로 쓰는 이미지·PDF 유틸리티. **모든 처리는 브라우저 안에서만** 일어나며 사진이 서버로 전송되지 않습니다.

- 라이브: https://yeonggyulim.github.io/image-pdf-tools/

## 기능

| 탭 | 설명 |
| --- | --- |
| 🖌️ 사진 모자이크 | 브러시/박스로 얼굴·번호판 등 모자이크·블러 처리, 강도·브러시 크기 조절, 되돌리기, 원본 해상도 PNG/JPG 저장 |
| 🗜️ 용량 줄이기 | 여러 장 동시 압축, 품질 10~100%·최대 너비(원본/1920/1280/800px), 원본 대비 절감률 표시, 개별·ZIP 다운로드 |
| 🔄 포맷 변환 | WebP·JPG·PNG 일괄 변환, 결과 용량 표시, 개별·ZIP 다운로드 |
| 📄 PDF 합치기 | 사진 여러 장 순서 조정 → A4 세로 맞춤(여백 선택) 또는 이미지 원본 크기로 하나의 PDF 생성 |

## 스택

- React 18 + TypeScript + Vite 5
- `pdf-lib` — 이미지 → PDF (PNG/JPG 직접 임베드, 그 외 형식은 캔버스에서 JPG로 변환)
- `jszip` — 일괄 ZIP 다운로드
- Canvas 2D — 모자이크/블러/리사이즈/포맷 변환

## 개발

```bash
npm install
npm run dev      # http://localhost:5173/image-pdf-tools/
npm run build    # tsc --noEmit && vite build
npm run preview
```

## 배포

GitHub Pages 주소: **https://yeonggyulim.github.io/image-pdf-tools/**

현재 배포는 `gh-pages` 브랜치에 빌드 산출물(`dist/`)을 올리는 방식입니다.

```bash
npm run build
rm -rf .deploy && mkdir .deploy && cp -r dist/. .deploy/
touch .deploy/.nojekyll
git worktree add -B gh-pages .deploy-page
git -C .deploy-page rm -rf . >/dev/null 2>&1 || true
cp -r .deploy/. .deploy-page/
git -C .deploy-page add -A && git -C .deploy-page commit -m "deploy: $(date +%F)"
git -C .deploy-page push -f origin gh-pages
git worktree remove .deploy-page --force && rm -rf .deploy
```

`.github/workflows/deploy.yml`(Actions 자동 배포)은 저장소에 푸시 권한(`workflows`)이 있는 계정에서
활성화하면 그대로 쓸 수 있습니다. 그때는 Pages 설정을 `Source = GitHub Actions`로 바꾸면 됩니다.
