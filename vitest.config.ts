import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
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
    projects: [
      {
        test: {
          name: 'node',
          include: ['src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'ui',
          include: ['src/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['src/test/setup.ts'],
        },
      },
    ],
  },
});
