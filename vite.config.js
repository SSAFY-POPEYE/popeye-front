import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // 개발 서버에서만 쓴다. 백엔드 경로도 /api로 시작하므로 경로를 그대로 넘긴다 (06 A-1, 12-15 백엔드 #63).
  // changeOrigin을 켜지 않는다. 같은 출처 요청으로 남아야 서버의 CORS 검사를 받지 않는다.
  server: {
    proxy: {
      // 대기열 API(06~10)는 queue-app(8081)에 있다 (12-16 백엔드 #77).
      // core(8080)는 이 경로를 모르는 경로로 보고 401을 준다. 배포에서 나누는 방법은 06 E-7.
      // 앞에 둔 규칙이 먼저 맞는다. 키가 ^로 시작하면 정규식이다.
      '^/api/popups/[^/]+/(me|queue|entry)(/|\\?|$)': {
        target: 'http://localhost:8081',
      },
      '/api': {
        target: 'http://localhost:8080',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
})
