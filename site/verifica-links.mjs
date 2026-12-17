/**
 * Confere os links internos do site construído: a página existe e a âncora existe dentro dela.
 *
 * Adaptado do verifica-links.mjs do gsferro/filament-starter-kit-easy (mesma forma de publicação),
 * sem a parte de redirects, que este site não tem. Roda no CI antes do envio ao Pages.
 *
 * Por que importa aqui: o gerar.mjs divide o README por seção e muda a forma de cada link — uma
 * âncora do GitHub vira página + âncora do Starlight. Conferir no HTML construído é o único oráculo
 * que não depende de o gerador ter acertado. Rode com o mesmo DOCS_BASE do build: sem ele, link
 * absoluto com prefixo parece quebrado, e link absoluto sem prefixo parece certo.
 */
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve, posix } from 'node:path';

const DIST = resolve('dist');
const BASE = (process.env.DOCS_BASE || '').replace(/\/+$/, '');

const temBase = (c) => BASE === '' || c === BASE || c.startsWith(BASE + '/');
const semBase = (c) => (BASE !== '' && temBase(c) ? c.slice(BASE.length) || '/' : c);

const paginas = (dir) =>
  readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return paginas(caminho);
    return nome.endsWith('.html') ? [caminho] : [];
  });

// Arquivos que só precisam existir (sem âncora para conferir).
const ARQUIVOS = /\.(css|js|png|webp|svg|gif|mp4|xml|json|ico|txt|woff2?|html)$/;

const quebrados = [];
const vistos = new Set();
let conferidos = 0;
const todas = paginas(DIST);

for (const arquivo of todas) {
  // A demo é um HTML autocontido, não página do Starlight: os links dela são só da própria página.
  if (arquivo.includes(`${join('dist', 'demo')}`)) continue;
  const html = readFileSync(arquivo, 'utf8');
  const origem = arquivo.replace(DIST, '').split(/[\\/]/).join('/');

  for (const casou of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const bruto = casou[1].replace(/&amp;/g, '&');
    if (/^(?:[a-z][a-z0-9+.\-]*:|\/\/)/i.test(bruto)) continue;
    const [semQuery] = bruto.split('?');
    const [alvoBruto, ancora] = semQuery.split('#');
    if (!alvoBruto && !ancora) continue;

    conferidos++;
    let emDisco;
    if (!alvoBruto) emDisco = posix.dirname(origem) + '/';
    else if (alvoBruto.startsWith('/')) {
      if (!temBase(alvoBruto)) {
        quebrados.push(`${bruto}  — absoluto SEM o prefixo '${BASE}': em produção sai do site e dá 404 (ex.: ${origem})`);
        continue;
      }
      emDisco = semBase(alvoBruto);
    } else emDisco = posix.resolve(posix.dirname(origem), alvoBruto);

    const chave = emDisco + (ancora ? '#' + ancora : '');
    if (vistos.has(chave)) continue;
    vistos.add(chave);

    if (ARQUIVOS.test(emDisco)) {
      if (!existsSync(join(DIST, emDisco))) quebrados.push(`${bruto} -> ${emDisco}  — arquivo inexistente (ex.: ${origem})`);
      continue;
    }
    const achado = [join(DIST, emDisco, 'index.html'), join(DIST, emDisco + '.html')].find(existsSync);
    if (!achado) {
      quebrados.push(`${bruto} -> ${emDisco}  — página inexistente (ex.: ${origem})`);
      continue;
    }
    // A âncora chega percent-encoded quando o título tem acento; o id do destino é UTF-8 cru.
    const procurada = decodeURIComponent(ancora ?? '');
    if (ancora && !readFileSync(achado, 'utf8').includes(`id="${procurada}"`)) {
      quebrados.push(`${bruto} -> ${chave}  — âncora morta (ex.: ${origem})`);
    }
  }
}

/*
 * Pisos de população: sem eles, um dist/ vazio ou um extrator que não extrai ficariam verdes.
 * Medidos no primeiro build (2026-12-17) com folga para baixo.
 */
const PISO_DE_PAGINAS = 20;
const PISO_DE_LINKS = 300;
const problemas = [];
const paginasDoSite = todas.filter((a) => !a.includes(join('dist', 'demo'))).length;
if (paginasDoSite < PISO_DE_PAGINAS) problemas.push(`o build tem ${paginasDoSite} páginas; o piso é ${PISO_DE_PAGINAS}`);
if (conferidos < PISO_DE_LINKS) problemas.push(`só ${conferidos} links internos conferidos; o piso é ${PISO_DE_LINKS}`);

console.log(`páginas no build: ${paginasDoSite}`);
console.log(`links internos conferidos: ${conferidos} (${vistos.size} distintos)`);
const reprovas = [...problemas, ...quebrados];
if (reprovas.length) {
  console.error(`\nREPROVADO — ${reprovas.length} problema(s):`);
  for (const r of reprovas) console.error(`  - ${r}`);
  process.exitCode = 1;
} else console.log('\nOK — links, âncoras e pisos de população conferidos.');
