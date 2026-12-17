import { defineCollection } from 'astro:content';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

// O conteúdo é gerado em src/content/docs/ pelo gerar.mjs (pasta ignorada pelo git).
export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
};
