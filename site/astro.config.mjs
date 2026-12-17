// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import mermaid from 'astro-mermaid';
import { readFileSync } from 'node:fs';

/**
 * Site de documentação da coletânea — mesmo toolchain e mesmo tema do site do
 * gsferro/filament-starter-kit-easy (Astro Starlight + astro-mermaid + kit.css).
 *
 * O conteúdo NÃO é escrito aqui: o `gerar.mjs` monta `src/content/docs/` a partir do README da raiz,
 * dos README de cada skill, do CHANGELOG e do README dos experimentos. Fonte única: quem edita um
 * README edita o site. As únicas páginas próprias do site ficam em `paginas/` (início e demo).
 *
 * O prefixo base vem de `DOCS_BASE` (`/laravel-ai-skills` no deploy, vazio na prévia local). Os links
 * internos gerados são RELATIVOS, então valem com qualquer prefixo — a mesma decisão do kit.
 */
const base = (process.env.DOCS_BASE || '').replace(/\/+$/, '');

// Gerado pelo `gerar.mjs` (que roda antes do `astro build` e do `astro dev`).
const sidebar = JSON.parse(readFileSync(new URL('./sidebar.json', import.meta.url), 'utf8'));

export default defineConfig({
  site: 'https://gsferro.github.io',
  base: base || undefined,
  integrations: [
    // ANTES do starlight(): o astro-mermaid precisa pegar a cerca ```mermaid``` antes do Expressive Code.
    mermaid({ autoTheme: true }),
    starlight({
      title: 'Laravel AI Skills',
      description:
        'Skills de IA para Laravel: da wiki de requisito ao PR com quality gate — feature-wiki, feature-test-design, feature-quality-gate, feature-tickets e requirement-to-rule.',
      // Um idioma só: a coletânea é escrita em português. `root` evita o prefixo /pt/ nas rotas.
      defaultLocale: 'root',
      locales: { root: { label: 'Português', lang: 'pt-BR' } },
      head: [
        // Mesmo script do kit: torna focável por teclado a tabela ou o bloco de código que rola na horizontal.
        {
          tag: 'script',
          content: [
            'const focavel = () => document',
            "  .querySelectorAll('.sl-markdown-content table, .sl-markdown-content pre')",
            '  .forEach((el) => {',
            '    if (el.scrollWidth > el.clientWidth) el.setAttribute("tabindex", "0");',
            '  });',
            "document.addEventListener('DOMContentLoaded', focavel);",
            "document.addEventListener('astro:page-load', focavel);",
          ].join(String.fromCharCode(10)),
        },
      ],
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/gsferro/laravel-ai-skills' }],
      favicon: '/favicon.svg',
      customCss: ['./src/styles/kit.css', './src/styles/skills.css'],
      sidebar,
    }),
  ],
});
