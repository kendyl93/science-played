import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// GitHub Pages serves the repo at /science-played/.
export default defineConfig({
  base: '/science-played/',
  plugins: [
    react(),
    // lab/ and refs/ stay at the repo root, as the docs name them, and are
    // served in dev and copied into dist/ at build time. Third-party images
    // (gitignored in refs/) are never copied.
    viteStaticCopy({
      targets: [
        { src: 'lab', dest: '.' },
        { src: ['refs/*', '!refs/book-*', '!refs/slopwater-*'], dest: '.' },
      ],
    }),
  ],
})
