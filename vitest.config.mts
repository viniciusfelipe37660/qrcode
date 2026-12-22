import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { TEST_DATABASE_URL } from "./tests/database";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "./tests/globalSetup.ts",
    // Os arquivos dividem o mesmo banco: um de cada vez
    fileParallelism: false,
    // Definidas aqui, estas variáveis têm prioridade sobre o .env, então os
    // testes nunca usam o banco real.
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      AUTH_SECRET: "segredo-de-teste-auth",
      QR_TOKEN_SECRET: "segredo-de-teste-qr",
    },
  },
});
