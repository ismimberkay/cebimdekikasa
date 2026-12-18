import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: [
        'src/core/**/*.ts',
        'src/domain/**/*.ts',
        'src/data/**/*.ts',
        'src/services/**/*.ts',
      ],
      exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    },
  },
});
