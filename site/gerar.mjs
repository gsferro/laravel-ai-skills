/**
 * Gera o conteúdo do site a partir dos README do repositório — fonte única, nada copiado à mão.
 *
 * Saída (toda ignorada pelo git, refeita a cada `npm run build` e `npm run dev`):
 *   src/content/docs/**.md   páginas do Starlight
 *   sidebar.json             barra lateral, lida pelo astro.config.mjs
 *   public/demo/             a demo interativa, o vídeo e os GIFs de art/fluxo/
 *
 * Fontes:
 *   README.md                 dividido em páginas por seção (SECOES_README)
 *   .ai/skills/{skill}/README.md, CHANGELOG.md, experimentos/README.md   uma página cada
 *   paginas/*.md              as duas páginas próprias do site (início e demo)
 *
 * Links: entre páginas do site viram caminhos RELATIVOS (valem com qualquer DOCS_BASE, como no
 * site do kit); para arquivos que não viram página (SKILL.md, references/, relatórios) viram URL
 * do GitHub. Link para arquivo que não existe é erro — o build para, em vez de publicar 404.
 * Seção nova no README sem regra em SECOES_README também é erro, para não sumir do site.
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import GithubSlugger from 'github-slugger';

const SITE = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(SITE, '..');
const SAIDA = join(SITE, 'src/content/docs');
const DEMO = join(SITE, 'public/demo');
const REPO = 'https://github.com/gsferro/laravel-ai-skills';
const RAW = 'https://raw.githubusercontent.com/gsferro/laravel-ai-skills/main';

const SKILLS = ['feature-wiki', 'feature-test-design', 'feature-quality-gate', 'feature-tickets', 'requirement-to-rule'];

/*
 * Como o README da raiz vira páginas. Cada regra abre uma página no heading de `nivel` cujo texto
 * começa com `prefixo`; o que vem antes do primeiro heading com regra vai para `visao-geral/`.
 * `pagina: 'fluxo/'` aponta para uma página própria (paginas/fluxo.md): a seção não é gerada, mas
 * as âncoras dela continuam resolvendo para lá.
 */
const SECOES_README = [
  { nivel: 3, prefixo: 'Instalar e usar no Codex', rota: 'instalacao/codex/', titulo: 'Instalar e usar no Codex' },
  { nivel: 3, prefixo: 'Executar as regressões', rota: 'contribuir/regressoes/', titulo: 'Regressões da coletânea' },
  { nivel: 2, prefixo: '🎬', rota: 'fluxo/', propria: true },
  { nivel: 2, prefixo: '📚', rota: 'skills/', titulo: 'As skills e o ciclo' },
  { nivel: 2, prefixo: '🏗️', rota: 'contribuir/estrutura/', titulo: 'Estrutura do repositório' },
  { nivel: 2, prefixo: '⚙️', rota: 'instalacao/laravel-boost/', titulo: 'Instalar no Laravel Boost 2.0' },
  { nivel: 2, prefixo: '🤖', rota: 'instalacao/claude-code/', titulo: 'Instalar no Claude Code' },
  { nivel: 2, prefixo: '🔄', rota: 'instalacao/atualizar-3x-para-40/', titulo: 'Atualizar da 3.x para a 4.0' },
  { nivel: 2, prefixo: '📌', rota: 'contribuir/padrao-de-commit/', titulo: 'Padrão de commit' },
  { nivel: 2, prefixo: '🐴', rota: 'integracoes/ponytail-caveman/', titulo: 'Ponytail e Caveman' },
  { nivel: 2, prefixo: '📖', rota: 'documentacao/', titulo: 'Onde está cada documentação' },
  { nivel: 2, prefixo: '📄', rota: 'licenca/', titulo: 'Licença' },
];
const VISAO_GERAL = { rota: 'visao-geral/', titulo: 'Visão geral e novidades' };

// Arquivos que viram uma página inteira cada.
const INTEIROS = [
  ...SKILLS.map((s) => ({ arquivo: `.ai/skills/${s}/README.md`, rota: `skills/${s}/`, titulo: s })),
  { arquivo: 'CHANGELOG.md', rota: 'changelog/', titulo: 'Changelog' },
  { arquivo: 'experimentos/README.md', rota: 'experimentos/', titulo: 'Experimentos e medições' },
];

const SIDEBAR = [
  { label: 'Começar', items: ['visao-geral', 'fluxo', 'skills'] },
  { label: 'Skills', items: SKILLS.map((s) => `skills/${s}`) },
  { label: 'Instalação', items: ['instalacao/codex', 'instalacao/claude-code', 'instalacao/laravel-boost', 'instalacao/atualizar-3x-para-40'] },
  { label: 'Integrações', items: ['integracoes/ponytail-caveman'] },
  { label: 'Contribuir', items: ['contribuir/estrutura', 'contribuir/padrao-de-commit', 'contribuir/regressoes'] },
  { label: 'Projeto', items: ['changelog', 'experimentos', 'documentacao', 'licenca'] },
];

/* ---------------- markdown: linhas fora de cerca de código ---------------- */

/** Percorre as linhas marcando quais estão dentro de bloco de código cercado. */
function marcarCercas(linhas) {
  let cerca = null; // a cerca que abriu o bloco: fecha só com o mesmo caractere e ao menos o mesmo comprimento
  return linhas.map((l) => {
    const m = l.match(/^\s*(`{3,}|~{3,})/);
    if (m) {
      if (!cerca) { cerca = m[1]; return { l, codigo: true }; }
      if (m[1][0] === cerca[0] && m[1].length >= cerca.length) { cerca = null; return { l, codigo: true }; }
    }
    return { l, codigo: !!cerca };
  });
}

/** Texto do heading como o GitHub e o Astro o leem: sem marcação. */
function textoDoHeading(h) {
  return h
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_]/g, '')
    .trim();
}

function heading(linha) {
  const m = linha.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
  return m ? { nivel: m[1].length, texto: textoDoHeading(m[2]) } : null;
}

/* ---------------- montagem das páginas ---------------- */

const paginas = []; // { rota, titulo, arquivo, linhas: [{l, codigo}], ajuste }
const ancoras = new Map(); // `${arquivo}#${slugGithub}` -> { rota, slug }

function novaPagina(rota, titulo, arquivo, ajuste) {
  const p = { rota, titulo, arquivo, linhas: [], ajuste };
  paginas.push(p);
  return p;
}

// README da raiz, dividido.
{
  const arquivo = 'README.md';
  const linhas = marcarCercas(readFileSync(join(RAIZ, arquivo), 'utf8').split(/\r?\n/));
  const slugGit = new GithubSlugger();
  let atual = novaPagina(VISAO_GERAL.rota, VISAO_GERAL.titulo, arquivo, 1);
  const slugsPorPagina = new Map([[atual, new GithubSlugger()]]);
  for (const item of linhas) {
    const h = !item.codigo && heading(item.l);
    if (h) {
      const regra = SECOES_README.find((r) => r.nivel === h.nivel && h.texto.startsWith(r.prefixo));
      if (!regra && h.nivel === 2) throw new Error(`README.md: seção "## ${h.texto}" sem regra em SECOES_README (gerar.mjs).`);
      const sg = slugGit.slug(h.texto);
      if (regra) {
        atual = novaPagina(regra.rota, regra.titulo, arquivo, h.nivel - 1);
        atual.propria = !!regra.propria;
        slugsPorPagina.set(atual, new GithubSlugger());
        ancoras.set(`${arquivo}#${sg}`, { rota: atual.rota, slug: '' });
        continue; // o heading vira o título da página
      }
      if (h.nivel === 1) { ancoras.set(`${arquivo}#${sg}`, { rota: atual.rota, slug: '' }); continue; } // H1 do README sai
      ancoras.set(`${arquivo}#${sg}`, { rota: atual.rota, slug: slugsPorPagina.get(atual).slug(h.texto) });
    }
    atual.linhas.push(item);
  }
}

// Arquivos inteiros.
for (const f of INTEIROS) {
  const linhas = marcarCercas(readFileSync(join(RAIZ, f.arquivo), 'utf8').split(/\r?\n/));
  const p = novaPagina(f.rota, f.titulo, f.arquivo, 0);
  const sg = new GithubSlugger();
  let titulo = null;
  for (let item of linhas) {
    const h = !item.codigo && heading(item.l);
    if (h && h.nivel === 1) {
      // O primeiro H1 vira o título; os seguintes descem a H2 (a página só tem um <h1>).
      if (titulo === null) { titulo = h.texto; continue; }
      item = { ...item, l: item.l.replace(/^#\s/, "## ") };
    }
    if (h) { const s = sg.slug(h.texto); ancoras.set(`${f.arquivo}#${s}`, { rota: p.rota, slug: s }); }
    p.linhas.push(item);
  }
  if (titulo && !SKILLS.includes(f.titulo)) p.titulo = titulo;
}

const rotaDoArquivo = new Map(INTEIROS.map((f) => [f.arquivo, f.rota]));
rotaDoArquivo.set('README.md', VISAO_GERAL.rota);

/* ---------------- links ---------------- */

const erros = [];

function relativo(de, para) {
  if (de === para) return '';
  const r = posix.relative('/' + de, '/' + para);
  return (r || '.') + '/';
}

function reescrever(destino, pagina) {
  if (/^(https?:|mailto:|data:)/i.test(destino)) return destino;
  const [caminho, hashCru] = destino.split('#');
  const hash = hashCru !== undefined ? decodeURIComponent(hashCru) : undefined;
  const arquivo = caminho === '' ? pagina.arquivo : posix.normalize(posix.join(posix.dirname(pagina.arquivo), decodeURI(caminho)));

  // Destino que é página do site.
  if (arquivo === 'README.md' || rotaDoArquivo.has(arquivo)) {
    if (hash !== undefined && hash !== '') {
      const a = ancoras.get(`${arquivo}#${hash}`);
      if (!a) { erros.push(`${pagina.arquivo} → ${destino}: âncora inexistente`); return destino; }
      return relativo(pagina.rota, a.rota) + (a.slug ? '#' + a.slug : '') || './';
    }
    return relativo(pagina.rota, rotaDoArquivo.get(arquivo)) || './';
  }

  // Arquivo do repositório que não vira página: GitHub.
  const disco = join(RAIZ, arquivo);
  if (!existsSync(disco)) { erros.push(`${pagina.arquivo} → ${destino}: arquivo inexistente`); return destino; }
  const tipo = statSync(disco).isDirectory() ? 'tree' : 'blob';
  return `${REPO}/${tipo}/main/${arquivo.split('/').map(encodeURIComponent).join('/')}${hashCru !== undefined ? '#' + hashCru : ''}`;
}

function reescreverImagem(src, pagina) {
  if (/^(https?:|data:)/i.test(src)) return src;
  const arquivo = posix.normalize(posix.join(posix.dirname(pagina.arquivo), src));
  if (!existsSync(join(RAIZ, arquivo))) erros.push(`${pagina.arquivo} → ${src}: imagem inexistente`);
  return `${RAW}/${arquivo}`;
}

function converterLinha(l, pagina) {
  // Código inline (`…`) fica intacto: troca por marcador, reescreve os links (cujo texto pode
  // conter código, como [`x`](y)) e devolve o código no lugar.
  const spans = [];
  const mascarada = l.replace(/(`+)[^`]*?\1/g, (m) => `\u0000${spans.push(m) - 1}\u0000`);
  return converterTrecho(mascarada, pagina).replace(/\u0000(\d+)\u0000/g, (_, i) => spans[+i]);
}

function converterTrecho(l, pagina) {
  return l
    .replace(/(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]+)((?:\s+"[^"]*")?)\)/g, (_, img, txt, url, tit) =>
      `${img}[${txt}](${img ? reescreverImagem(url, pagina) : reescrever(url, pagina)}${tit})`)
    .replace(/(<img\b[^>]*\bsrc=")([^"]+)(")/g, (_, a, src, b) => a + reescreverImagem(src, pagina) + b)
    .replace(/(<a\b[^>]*\bhref=")([^"]+)(")/g, (_, a, href, b) => a + reescrever(href, pagina) + b);
}

/* ---------------- escrita ---------------- */

function descricao(linhas) {
  // Primeiro parágrafo de prosa (linhas seguidas até a linha em branco).
  for (let i = 0; i < linhas.length; i++) {
    const t = linhas[i].l.trim();
    if (linhas[i].codigo || !t || /^(#|<|\||>|-|\*|!\[|```)/.test(t)) continue;
    let par = t;
    while (linhas[i + 1] && !linhas[i + 1].codigo && linhas[i + 1].l.trim()) par += ' ' + linhas[++i].l.trim();
    const limpo = textoDoHeading(par).replace(/\s+/g, ' ');
    if (limpo.length < 40) continue;
    return limpo.length > 180 ? limpo.slice(0, 177).replace(/\s+\S*$/, '') + '…' : limpo;
  }
  return undefined;
}

rmSync(SAIDA, { recursive: true, force: true });
mkdirSync(SAIDA, { recursive: true });

for (const p of paginas) {
  if (p.propria) continue;
  // A prosa é convertida em blocos (linhas seguidas fora de código), porque o texto de um link
  // pode quebrar de linha: `[Como Instalar no Claude\nCode](#…)`.
  const saidaLinhas = [];
  let prosa = [];
  const descarregar = () => { if (prosa.length) saidaLinhas.push(converterLinha(prosa.join('\n'), p)); prosa = []; };
  for (const { l, codigo } of p.linhas) {
    if (codigo) { descarregar(); saidaLinhas.push(l); continue; }
    const h = l.match(/^(#{2,6})(\s.*)$/);
    prosa.push(h && p.ajuste ? '#'.repeat(Math.max(2, h[1].length - p.ajuste)) + h[2] : l);
  }
  descarregar();
  const corpo = saidaLinhas.join('\n').replace(/^\s+/, '');
  const fm = ['---', `title: ${JSON.stringify(p.titulo)}`];
  const d = descricao(p.linhas);
  if (d) fm.push(`description: ${JSON.stringify(d)}`);
  fm.push(`editUrl: ${JSON.stringify(`${REPO}/edit/main/${p.arquivo}`)}`);
  fm.push('---', '');
  const saida = join(SAIDA, p.rota, 'index.md');
  mkdirSync(dirname(saida), { recursive: true });
  const origem = `> Gerada de [\`${p.arquivo}\`](${REPO}/blob/main/${p.arquivo}). Para corrigir esta página, edite o arquivo no repositório.\n\n`;
  writeFileSync(saida, fm.join('\n') + origem + corpo + '\n', 'utf8');
}

// Páginas próprias.
for (const nome of readdirSync(join(SITE, 'paginas'))) {
  const destino = nome === 'index.md' ? join(SAIDA, 'index.md') : join(SAIDA, nome.replace(/\.md$/, ''), 'index.md');
  mkdirSync(dirname(destino), { recursive: true });
  copyFileSync(join(SITE, 'paginas', nome), destino);
}

// Demo, vídeo e GIFs.
rmSync(DEMO, { recursive: true, force: true });
mkdirSync(DEMO, { recursive: true });
const FLUXO = join(RAIZ, 'art/fluxo');
for (const nome of readdirSync(FLUXO)) {
  if (/\.(html|gif|mp4)$/.test(nome)) copyFileSync(join(FLUXO, nome), join(DEMO, nome));
}

// Barra lateral.
const rotas = new Set(paginas.map((p) => p.rota.replace(/\/$/, '')));
for (const g of SIDEBAR) for (const s of g.items) if (!rotas.has(s)) erros.push(`sidebar: rota "${s}" não gerada`);
writeFileSync(join(SITE, 'sidebar.json'), JSON.stringify(SIDEBAR.map((g) => ({ label: g.label, items: g.items.map((slug) => ({ slug })) })), null, 2) + '\n');

if (erros.length) {
  console.error(`gerar.mjs: ${erros.length} problema(s) de link:\n` + erros.map((e) => '  ' + e).join('\n'));
  process.exit(1);
}
console.log(`gerar.mjs: ${paginas.filter((p) => !p.propria).length} páginas geradas, ${readdirSync(DEMO).length} arquivos de demo.`);
