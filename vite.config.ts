import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 배포 경로: https://yeonggyulim.github.io/image-pdf-tools/
export default defineConfig({
  base: '/image-pdf-tools/',
  plugins: [react()],
})
