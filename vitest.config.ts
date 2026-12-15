import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Mensajes de Zod en español, como en la app (src/config/env.ts).
    setupFiles: ["src/lib/zod.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      CORS_ORIGIN: "http://localhost:4200",
      WS_PERSONAS_USER: "usuario-test",
      WS_PERSONAS_USER_PW: "clave-test",
      LOG_LEVEL: "silent",
    },
  },
});
