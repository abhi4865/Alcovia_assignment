// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The leak scan makes ~8,000 in-process calls; give it headroom on slow machines.
  test: { testTimeout: 120_000, globals: false },
});
