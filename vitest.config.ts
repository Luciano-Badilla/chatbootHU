import { defineConfig } from "vitest/config"

// Configuración propia de las pruebas del frontend: no usa vite.config.js
// (que levanta el plugin de Laravel y lee el .env del servidor).
export default defineConfig({
  test: {
    environment: "node",
    include: ["resources/js/**/*.test.ts"],
  },
})
