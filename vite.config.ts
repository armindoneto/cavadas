import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pacote from './package.json'

export default defineConfig({
  plugins: [react()],
  // Versão exibida no rodapé do menu (vem do package.json)
  define: { __VERSAO__: JSON.stringify(pacote.version) },
})
