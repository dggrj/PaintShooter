import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: './',
    publicDir: artifact ? false : 'public',
    build: {
      target: 'es2022',
      sourcemap: false,
      outDir: artifact ? 'dist-artifact' : 'dist',
      emptyOutDir: true,
      // One bundle so the page can be inlined into a single HTML file.
      rollupOptions: artifact ? { output: { inlineDynamicImports: true } } : undefined,
    },
    test: { environment: 'node', include: ['tests/**/*.test.ts'] },
  } as any;
});
