import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxyTarget = (env.VITE_API_PROXY_TARGET || 'http://localhost:1880').replace(
    /\/+$/,
    '',
  )
  const apiProxyContext = env.VITE_API_PROXY_CONTEXT || '/api'
  const createApiProxy = () => ({
    [apiProxyContext]: {
      target: apiProxyTarget,
      changeOrigin: true,
    },
  })

  return {
    plugins: [react()],
    server: {
      port: 4000,
      open: false,
      watch: {
        ignored: [
          '**/node_modules/**',
          '**/.git/**',
          '**/backend/**',
          '**/*.crdownload',
          '**/*.crdownload/**',
          '**/*.tmp',
          '**/*.download',
        ],
      },
      proxy: createApiProxy(),
    },
    preview: {
      proxy: createApiProxy(),
    },
  }
})
