import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * base по умолчанию '/', чтобы локальный dev и preview жили в корне.
 * GitHub Pages отдаёт проект из подкаталога /<репозиторий>/ — путь задаёт
 * workflow через BASE_PATH, поэтому сборка для хостинга не расходится с кодом.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: process.env.BASE_PATH ?? '/',
});
