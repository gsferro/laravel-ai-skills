/**
 * Conferidor de acessibilidade e de diagramas do site construído — portado do
 * verifica-acessibilidade.mjs do gsferro/filament-starter-kit-easy.
 *
 * Roda contra a PRÉVIA (`astro preview`) do site já construído e reprova o job em:
 *
 *  1. violação axe `serious` ou `critical` (WCAG 2.0/2.1 A e AA), em TODAS as páginas e nos DOIS
 *     temas. No kit, um defeito de cor era impecável no escuro e ilegível no claro; só a conferência
 *     nos dois pegou. Este site tem ~20 páginas, então os dois temas varrem tudo (o kit amostra o claro).
 *  2. bloco Mermaid que não virou <svg>, que virou o diagrama de erro do astro-mermaid, ou página
 *     com número de diagramas diferente do que a fonte gerada tem (src/content/docs). Erro de
 *     sintaxe do Mermaid nem sempre aparece no console — por isso a contagem contra a fonte.
 *  3. erro de console em qualquer página.
 *  4. diagrama que não re-renderiza ao trocar o tema, ou nó com texto e fundo da mesma cor
 *     (o CT-B02 do kit, aqui aplicado ao primeiro diagrama do site).
 *  5. a demo interativa (`/demo/fluxo-interativo.html`): todos os quadros dos nove cenários, nos dois
 *     temas — ela é página nossa,
 *     publicada junto, e não passa pelo Starlight.
 *
 * Exceção única, de seletor exato: `label-content-name-mismatch` no botão de busca do Starlight
 * (`button[data-open-modal]`). O axe 4.14 passou a ler como rótulo visível só o atalho "Ctrl K"
 * (o texto "Pesquisar" é aria-hidden), e o atalho já está em aria-keyshortcuts; o axe 4.13 do kit
 * não acusa. É marcação do Starlight, não deste site. Qualquer outro nó com a mesma regra reprova.
 *
 * O que ficou de fora do original, por ser específico do kit: os IDs `DG-nn` dos diagramas, o
 * piso de diagramas por idioma (este site é só pt-BR), a medição de fonte mínima dentro do SVG e o
 * mapa interativo. Pisos de população garantem que a varredura não fica verde por não olhar.
 *
 * Uso (o CI faz igual):
 *   npx astro preview &  npx wait-on http://localhost:4321${DOCS_BASE}/  &&  node verifica-acessibilidade.mjs
 * Argumento opcional: a porta da prévia (padrão 4321). Local sem o Chromium do Playwright:
 *   PW_CHANNEL=chrome node verifica-acessibilidade.mjs 4330
 */
import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PORTA = process.argv[2] || '4321';
const DIST = resolve('dist');
const FONTE = resolve('src/content/docs');
const AXE = readFileSync(resolve('node_modules/axe-core/axe.min.js'), 'utf8');
const BASE = (process.env.DOCS_BASE || '').replace(/\/+$/, '');
const MERMAID_TIMEOUT_MS = 15_000;
const DEMO = '/demo/fluxo-interativo.html';

// Rotas do site: cada index.html do dist, fora os diretórios de ativos e a demo.
function rotas(dir = DIST, prefixo = '') {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      return ['_astro', 'pagefind', 'demo'].includes(nome) ? [] : rotas(caminho, `${prefixo}/${nome}`);
    }
    return nome === 'index.html' ? [`${prefixo}/`] : [];
  });
}
const todas = rotas();

// Quantos blocos ```mermaid cada rota tem na fonte gerada — o oráculo da contagem.
function blocosNaFonte() {
  const porRota = {};
  const coletar = (dir) =>
    readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? coletar(join(dir, n)) : n.endsWith('.md') ? [join(dir, n)] : []));
  for (const arquivo of coletar(FONTE)) {
    // Conta só blocos de primeiro nível: um ```mermaid dentro de uma cerca ````markdown é exemplo, não diagrama.
    let n = 0;
    let cerca = null;
    for (const l of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
      const m = l.match(/^\s*(`{3,}|~{3,})(.*)$/);
      if (!m) continue;
      if (!cerca) {
        cerca = m[1];
        if (/^mermaid\s*$/.test(m[2])) n++;
      } else if (m[1][0] === cerca[0] && m[1].length >= cerca.length && m[2].trim() === '') {
        cerca = null;
      }
    }
    if (!n) continue;
    let rel = arquivo.slice(FONTE.length).replace(/\\/g, '/').replace(/\.md$/, '');
    rel = rel.replace(/\/?index$/, '');
    porRota[`${rel}/`] = n;
  }
  return porRota;
}
const esperados = blocosNaFonte();

const navegador = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const violacoes = [];
let conferidas = 0;
let diagramas = 0;
let quadrosDemo = 0;

async function axe(pagina, rotulo) {
  await pagina.addScriptTag({ content: AXE });
  const r = await pagina.evaluate(async () => {
    const res = await window.axe.run(document, {
      resultTypes: ['violations'],
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    const excecao = (v, n) => v.id === 'label-content-name-mismatch' && document.querySelector(n.target[0])?.matches('button[data-open-modal]');
    return res.violations
      .map((v) => ({ v, nos: v.nodes.filter((n) => !excecao(v, n)) }))
      .filter(({ nos }) => nos.length)
      .map(({ v, nos }) => ({ id: v.id, impacto: v.impact, quantos: nos.length, exemplo: nos[0].html?.slice(0, 120) ?? '' }));
  });
  conferidas++;
  for (const v of r.filter((v) => v.impacto === 'serious' || v.impacto === 'critical')) {
    violacoes.push(`${rotulo} — ${v.id} (${v.impacto}, ${v.quantos}×): ${v.exemplo}`);
  }
}

for (const tema of ['dark', 'light']) {
  const contexto = await navegador.newContext({ colorScheme: tema });
  const pagina = await contexto.newPage();
  let atual = null;
  pagina.on('console', (m) => { if (m.type() === 'error') violacoes.push(`${tema} ${atual} — console error: ${m.text().slice(0, 200)}`); });
  pagina.on('pageerror', (e) => violacoes.push(`${tema} ${atual} — erro de script: ${String(e).slice(0, 200)}`));

  for (const rota of todas) {
    atual = rota;
    await pagina.goto(`http://localhost:${PORTA}${BASE}${rota}`, { waitUntil: 'domcontentloaded' });
    // O Starlight guarda o tema em data-theme; o astro-mermaid (autoTheme) o segue.
    await pagina.evaluate((t) => document.documentElement.setAttribute('data-theme', t), tema);
    try {
      await pagina.waitForFunction(() => document.querySelectorAll('pre.mermaid:not([data-processed])').length === 0, null, { timeout: MERMAID_TIMEOUT_MS });
    } catch {
      violacoes.push(`${tema} ${rota} — mermaid: bloco(s) não renderizaram em ${MERMAID_TIMEOUT_MS} ms`);
    }
    const blocos = await pagina.evaluate(() =>
      [...document.querySelectorAll('pre.mermaid')].map((b, i) => ({ i, svg: !!b.querySelector('svg'), erro: !!b.querySelector(':scope > div > strong') })));
    for (const b of blocos.filter((b) => !b.svg || b.erro)) {
      violacoes.push(`${tema} ${rota} — mermaid bloco #${b.i}: ${b.erro ? 'diagrama de erro do astro-mermaid' : 'sem SVG'}`);
    }
    const n = esperados[rota] ?? 0;
    if (blocos.length !== n) violacoes.push(`${tema} ${rota} — ${blocos.length} diagrama(s) renderizado(s); a fonte tem ${n}`);
    if (tema === 'dark') diagramas += blocos.length;
    await axe(pagina, `${tema} ${rota}`);
  }

  // A demo: TODOS os quadros de TODOS os cenários — cada quadro acende cores próprias (veredito
  // reprovado, selos de artefato, passo ativo), então conferir só a abertura não prova o resto.
  // O tema dela vem do parâmetro `tema` (ela não usa o seletor do Starlight).
  const url = `http://localhost:${PORTA}${BASE}${DEMO}`;
  atual = DEMO;
  await pagina.goto(url, { waitUntil: 'load' });
  const cenarios = await pagina.evaluate(() => (window.__cenarios ?? []).map((c) => c.id));
  if (cenarios.length < 9) violacoes.push(`${tema} ${DEMO} — só ${cenarios.length} cenário(s) em window.__cenarios; a demo tem 9`);
  const vistos = new Set();
  for (const id of cenarios) {
    await pagina.goto(`${url}?tema=${tema}&cenario=${id}`, { waitUntil: 'load' });
    const total = await pagina.evaluate(() => document.querySelectorAll('.seg').length);
    for (let i = 0; i < total; i++) {
      atual = `${DEMO} ${id}#${i + 1}`;
      await pagina.evaluate((k) => document.querySelectorAll('.seg')[k].click(), i);
      // Os itens entram com animação de opacidade; conferir no meio dela acusa contraste falso.
      await pagina.waitForFunction(() => document.getAnimations().filter((a) => a.effect?.target?.classList?.contains('reveal')).every((a) => a.playState === 'finished'), null, { timeout: 15_000 });
      const antes = violacoes.length;
      await axe(pagina, `${tema} ${atual}`);
      quadrosDemo++;
      // O mesmo defeito se repete em dezenas de quadros: guarda só a primeira ocorrência.
      for (const v of violacoes.splice(antes)) {
        const chave = v.replace(/^.*? — /, '');
        if (!vistos.has(chave)) { vistos.add(chave); violacoes.push(v); }
      }
    }
  }
  await contexto.close();
}

// CT-B02 do kit: o diagrama re-renderiza ao trocar o tema e o nó não fica com texto e fundo iguais.
async function conferirTrocaDeTema() {
  // Nó com classDef tem cor fixa de propósito (ex.: status dos tickets); mede-se o primeiro nó
  // só com as classes padrão do Mermaid, que precisa seguir o tema.
  for (const rota of Object.keys(esperados)) {
    if (await medirTrocaDeTema(rota)) return;
  }
  violacoes.push('[troca de tema] nenhum diagrama com nó sem classDef para medir');
}
async function medirTrocaDeTema(rota) {
  const contexto = await navegador.newContext({ colorScheme: 'light' });
  const pagina = await contexto.newPage();
  await pagina.goto(`http://localhost:${PORTA}${BASE}${rota}`, { waitUntil: 'domcontentloaded' });
  await pagina.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await pagina.waitForFunction(() => document.querySelectorAll('pre.mermaid:not([data-processed])').length === 0, null, { timeout: MERMAID_TIMEOUT_MS });
  const medir = () => pagina.evaluate(() => {
    const svg = document.querySelector('pre.mermaid svg');
    const no = [...(svg?.querySelectorAll('.node') ?? [])].find((n) => [...n.classList].every((c) => c === 'node' || c === 'default')) ?? null;
    const forma = no?.querySelector('rect, polygon, circle, ellipse, path') ?? null;
    const rotulo = no?.querySelector('.nodeLabel, .label, foreignObject, text') ?? null;
    return { id: svg?.id ?? null, fill: forma ? getComputedStyle(forma).fill : null, texto: rotulo ? getComputedStyle(rotulo).color : null };
  });
  const claro = await medir();
  if (claro.fill === null) {
    await contexto.close();
    return false;
  }
  await pagina.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  try {
    await pagina.waitForFunction((antigo) => { const s = document.querySelector('pre.mermaid svg'); return !!s && s.id !== antigo; }, claro.id, { timeout: MERMAID_TIMEOUT_MS });
  } catch {
    violacoes.push(`[troca de tema] ${rota} — o diagrama não re-renderizou depois da troca para o escuro`);
  }
  // O astro-mermaid 2.2 troca o SVG mais de uma vez; o id novo não garante que o estilo final chegou.
  // Espera o preenchimento mudar; se não mudar no prazo, a comparação abaixo reprova.
  await pagina
    .waitForFunction(
      (antes) => {
        const n = [...(document.querySelector('pre.mermaid svg')?.querySelectorAll('.node') ?? [])].find((x) => [...x.classList].every((c) => c === 'node' || c === 'default'));
        const forma = n?.querySelector('rect, polygon, circle, ellipse, path');
        return !!forma && getComputedStyle(forma).fill !== antes;
      },
      claro.fill,
      { timeout: 5_000 },
    )
    .catch(() => {});
  const escuro = await medir();
  await contexto.close();
  console.log(`[troca de tema] ${rota} claro: fill=${claro.fill} texto=${claro.texto} · escuro: fill=${escuro.fill} texto=${escuro.texto}`);
  if (escuro.fill === null) { violacoes.push(`[troca de tema] ${rota} — o nó sumiu depois da troca de tema`); return true; }
  if (claro.fill === escuro.fill) violacoes.push(`[troca de tema] ${rota} — o preenchimento do nó não mudou entre os temas (${claro.fill})`);
  if (claro.texto === claro.fill) violacoes.push(`[troca de tema] ${rota} — claro: texto e fundo do nó na mesma cor (${claro.fill})`);
  if (escuro.texto === escuro.fill) violacoes.push(`[troca de tema] ${rota} — escuro: texto e fundo do nó na mesma cor (${escuro.fill})`);
  return true;
}
await conferirTrocaDeTema();
await navegador.close();

// Pisos: varredura que não olhou nada não pode ficar verde.
const PISO_PAGINAS = 20;
const PISO_DIAGRAMAS = 2;
if (todas.length < PISO_PAGINAS) violacoes.push(`só ${todas.length} páginas no dist; o piso é ${PISO_PAGINAS}`);
if (diagramas < PISO_DIAGRAMAS) violacoes.push(`só ${diagramas} diagrama(s) renderizado(s); o piso é ${PISO_DIAGRAMAS}`);
if (!existsSync(join(DIST, DEMO))) violacoes.push(`a demo ${DEMO} não está no dist`);

console.log(`conferências do axe: ${conferidas} (${todas.length} rotas × 2 temas + ${quadrosDemo} quadros da demo nos 2 temas)`);
// Piso: os nove cenários somam 102 quadros por tema hoje; abaixo de 100 algo deixou de ser percorrido.
if (quadrosDemo < 2 * 100) violacoes.push(`só ${quadrosDemo} quadros da demo conferidos; o piso é 200 (2 temas)`);
console.log(`diagramas renderizados (tema escuro): ${diagramas}`);
if (violacoes.length) {
  console.error(`\nREPROVADO — ${violacoes.length} problema(s):`);
  for (const v of violacoes) console.error(`  - ${v}`);
  process.exitCode = 1;
} else console.log('\nOK — axe (WCAG 2.1 AA) nos dois temas, diagramas, console e troca de tema conferidos.');
