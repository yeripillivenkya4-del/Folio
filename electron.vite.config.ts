import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    esbuild: {
      drop: ['debugger'],
      legalComments: 'none'
    },
    build: {
      minify: 'esbuild',
      sourcemap: false,
      reportCompressedSize: false,
      rollupOptions: {
        external: ['better-sqlite3']
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    esbuild: {
      drop: ['debugger'],
      legalComments: 'none'
    },
    build: {
      minify: 'esbuild',
      sourcemap: false,
      reportCompressedSize: false
    }
  },
  renderer: {
    root: resolve('src/renderer'),
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react()],
    esbuild: {
      drop: ['debugger'],
      legalComments: 'none'
    },
    build: {
      target: 'esnext',
      minify: 'esbuild',
      cssCodeSplit: true,
      sourcemap: false,
      reportCompressedSize: false,
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'charts-vendor': ['recharts'],
            'icons-vendor': ['lucide-react'],
            'state-vendor': ['zustand', 'clsx', 'tailwind-merge']
          }
        }
      }
    }
  }
})
