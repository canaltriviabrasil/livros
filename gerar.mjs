// Monta o blog: lê os textos de posts/ e escreve as páginas HTML prontas.
// Uso: node gerar.mjs
//
// Segurança: as páginas saem sem nenhum JavaScript. Todo texto é escapado, só
// entram links https das lojas e do YouTube nos campos certos, e cada página é
// conferida antes de ser gravada. Se algo estiver errado, nada é gravado.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const POSTS_POR_PAGINA = 2;

const RAIZ = dirname(fileURLToPath(import.meta.url));
const SITE = 'https://canaltriviabrasil.github.io/livros/';
const CANAL = 'https://www.youtube.com/@TriviaBrasilQuiz';
const FONTES = 'https://fonts.googleapis.com/css2?family=Bangers&amp;family=Barlow:wght@500;700&amp;display=swap';
const MARCA = 'Página montada por gerar.mjs. Não edite aqui: mude o texto em posts/ e rode de novo.';
const PASTAS_RESERVADAS = ['img', 'pagina', 'posts'];

// O navegador obedece a esta lista: sem script, sem formulário, sem iframe, e
// imagens só do próprio site.
const REGRAS_DO_NAVEGADOR = [
  "default-src 'none'",
  "script-src 'none'",
  "img-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const LOJAS = {
  amazon: ['link.amazon', 'amzn.to', 'amazon.com.br'],
  mercadolivre: ['meli.la', 'mercadolivre.com.br', 'mercadolivre.com'],
};

const CAMPOS = ['titulo', 'livro', 'autor', 'data', 'etiqueta', 'resumo', 'ciencia', 'imagem', 'video', 'duracao'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// ---------- Leitura dos posts ----------

function escapar(texto) {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function lerLink(endereco, dominios, onde) {
  let url;
  try {
    url = new URL(endereco);
  } catch {
    throw new Error(`${onde}: "${endereco}" não é um link completo.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${onde}: o link precisa começar com https:// (veio "${endereco}").`);
  }
  if (dominios && !dominios.some((d) => url.hostname === d || url.hostname.endsWith(`.${d}`))) {
    throw new Error(`${onde}: o link aponta para ${url.hostname}, mas só vale ${dominios.join(', ')}.`);
  }
  return url.href;
}

// Largura e altura da imagem, para a página não pular enquanto carrega.
function medirWebp(nome, onde) {
  if (!/^[a-z0-9-]+\.webp$/.test(nome)) {
    throw new Error(`${onde}: "${nome}" precisa ser um .webp com nome em minúsculas, números e hífens.`);
  }
  const caminho = join(RAIZ, 'img', nome);
  if (!existsSync(caminho)) throw new Error(`${onde}: não achei img/${nome}.`);
  const b = readFileSync(caminho);
  const tipo = b.toString('latin1', 12, 16);
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') {
    throw new Error(`${onde}: img/${nome} não é uma imagem WebP de verdade.`);
  }
  if (tipo === 'VP8 ') return { largura: b.readUInt16LE(26) & 0x3fff, altura: b.readUInt16LE(28) & 0x3fff };
  if (tipo === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { largura: (bits & 0x3fff) + 1, altura: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { largura: b.readUIntLE(24, 3) + 1, altura: b.readUIntLE(27, 3) + 1 };
}

function lerData(texto, onde) {
  const [ano, mes, dia] = texto.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto) || data.getUTCDate() !== dia || data.getUTCMonth() !== mes - 1) {
    throw new Error(`${onde}: a data precisa ser como 2026-12-19 (veio "${texto}").`);
  }
  return { iso: texto, curta: `${dia} ${MESES[mes - 1].slice(0, 3)}`, longa: `${dia} de ${MESES[mes - 1]} de ${ano}`, ano };
}

function lerPost(arquivo) {
  const onde = `posts/${arquivo}`;
  const slug = arquivo.replace(/\.md$/, '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || PASTAS_RESERVADAS.includes(slug)) {
    throw new Error(`${onde}: use só minúsculas, números e hífens no nome do arquivo.`);
  }

  const texto = readFileSync(join(RAIZ, 'posts', arquivo), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const partes = texto.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!partes) throw new Error(`${onde}: falta a ficha entre as linhas --- no começo do arquivo.`);

  const ficha = {};
  for (const linha of partes[1].split('\n').filter((l) => l.trim())) {
    const campo = linha.match(/^([a-z]+):\s*(.*)$/);
    if (!campo) throw new Error(`${onde}: não entendi a linha "${linha}" da ficha.`);
    if (!CAMPOS.includes(campo[1]) && !(campo[1] in LOJAS)) throw new Error(`${onde}: o campo "${campo[1]}" não existe.`);
    ficha[campo[1]] = campo[2].trim();
  }
  for (const campo of CAMPOS) if (!ficha[campo]) throw new Error(`${onde}: falta preencher "${campo}".`);

  const video = new URL(lerLink(ficha.video, ['youtube.com', 'youtu.be'], `${onde}, video`));
  const idVideo = video.hostname === 'youtu.be' ? video.pathname.slice(1) : video.searchParams.get('v');
  if (!/^[\w-]{11}$/.test(idVideo ?? '')) throw new Error(`${onde}: não achei o código do vídeo em "${ficha.video}".`);

  const lojas = {};
  for (const loja of Object.keys(LOJAS)) {
    if (ficha[loja]) lojas[loja] = escapar(lerLink(ficha[loja], LOJAS[loja], `${onde}, ${loja}`));
  }

  const palavras = partes[2].split('\n## Fontes')[0].split(/\s+/).length;
  return {
    slug,
    idVideo,
    lojas,
    data: lerData(ficha.data, onde),
    imagem: { nome: ficha.imagem, ...medirWebp(ficha.imagem, onde) },
    minutos: Math.max(1, Math.round(palavras / 200)),
    corpo: montarTexto(partes[2], onde),
    ...Object.fromEntries(['titulo', 'livro', 'autor', 'etiqueta', 'resumo', 'ciencia', 'duracao'].map((c) => [c, escapar(ficha[c])])),
  };
}

// ---------- Texto do post ----------

function formatar(texto, onde) {
  return escapar(texto)
    .replace(/\[([^\]]+)\]\(([^)\s]*)\)/g, (_, rotulo, destino) => {
      const link = lerLink(destino.replace(/&amp;/g, '&'), null, onde);
      return `<a href="${escapar(link)}" target="_blank" rel="noopener">${rotulo}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function montarTexto(markdown, onde) {
  return markdown
    .trim()
    .split(/\n{2,}/)
    .map((bloco) => {
      const linhas = bloco.split('\n').map((l) => l.trim());
      const todas = (regra) => linhas.every((l) => regra.test(l));
      const itens = (regra) => linhas.map((l) => `\n          <li>${formatar(l.replace(regra, ''), onde)}</li>`).join('');

      const imagem = bloco.match(/^!\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (imagem) {
        const { largura, altura } = medirWebp(imagem[2], onde);
        return `<img class="cena" src="../img/${imagem[2]}" width="${largura}" height="${altura}" alt="${escapar(imagem[1])}" loading="lazy">`;
      }
      if (bloco === '## Fontes') return '<h2 class="fontes">Fontes</h2>';
      if (linhas.length === 1 && bloco.startsWith('## ')) return `<h2>${formatar(bloco.slice(3), onde)}</h2>`;
      if (todas(/^> /)) return `<div class="fala"><p>${formatar(linhas.map((l) => l.slice(2)).join(' '), onde)}</p></div>`;
      if (todas(/^- /)) return `<ul>${itens(/^- /)}\n        </ul>`;
      if (todas(/^\d+\. /)) return `<ol>${itens(/^\d+\. /)}\n        </ol>`;
      return `<p>${formatar(linhas.join(' '), onde)}</p>`;
    })
    .join('\n        ');
}

// ---------- Páginas ----------

function pagina({ raiz, titulo, descricao, endereco, cabeca = '', compartilhar, topo, conteudo, lateral }) {
  return `<!DOCTYPE html>
<!-- ${MARCA} -->
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${REGRAS_DO_NAVEGADOR}">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${titulo}</title>
  <meta name="description" content="${descricao}">
  <meta name="theme-color" content="#ffc928">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:title" content="${titulo}">
  <meta property="og:description" content="${descricao}">
  <meta property="og:url" content="${SITE}${endereco}">
  <meta property="og:image" content="${compartilhar.url}">
  <meta property="og:image:width" content="${compartilhar.largura}">
  <meta property="og:image:height" content="${compartilhar.altura}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="canonical" href="${SITE}${endereco}">${cabeca}
  <link rel="icon" type="image/png" href="${raiz}img/icone.png">
  <link rel="apple-touch-icon" href="${raiz}img/icone.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="${FONTES}">
  <link rel="stylesheet" href="${raiz}estilo.css">
</head>
<body>

  <nav class="barra" aria-label="Principal">
    <a class="barra-marca" href="${raiz || './'}"><img src="${raiz}img/icone.png" width="180" height="180" alt="">Trivia Brasil Quiz</a>
    <a href="#estante">Estante</a>
    <a href="${CANAL}">Canal</a>
  </nav>

  ${topo}

  <div class="grade">
    <main>
      ${conteudo}
    </main>

    <aside class="lateral">
      ${lateral}
      <section class="quadro canal">
        <img src="${raiz}img/icone.png" width="180" height="180" alt="" loading="lazy">
        <div>
          <h2>Assista no canal</h2>
          <p>Cada livro, do começo ao fim, conferido com a ciência.</p>
          <a class="botao botao-canal" href="${CANAL}?sub_confirmation=1">Inscrever-se</a>
        </div>
      </section>
    </aside>
  </div>

  <footer class="rodape">
    <div class="rodape-dentro">
      <h2>Qual livro você quer ver no canal?</h2>
      <p>Conte nos comentários de qualquer vídeo.</p>
      <p class="legal">Os links de livros são de afiliado e rendem comissão ao canal. Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas.</p>
    </div>
  </footer>

</body>
</html>
`;
}

function botoesDasLojas(post) {
  const nomes = { amazon: ['botao-amazon', 'Comprar na Amazon'], mercadolivre: ['botao-ml', 'Comprar no Mercado Livre'] };
  return Object.entries(post.lojas)
    .map(([loja, link]) => `<a class="botao ${nomes[loja][0]}" href="${link}" target="_blank" rel="sponsored noopener">${nomes[loja][1]}<span class="so-leitor">: ${post.livro}</span></a>`)
    .join('\n          ');
}

function capa(post, raiz, preguica) {
  const { nome, largura, altura } = post.imagem;
  return `<img src="${raiz}img/${nome}" width="${largura}" height="${altura}" alt=""${preguica ? ' loading="lazy"' : ''}>`;
}

// A estante lista todos os livros. Quem não aparece na página leva o id aqui,
// para os links antigos (…/livros/#mindset) continuarem funcionando.
function estante(posts, raiz, jaNaPagina, atual) {
  const itens = posts.map((p) => {
    const id = jaNaPagina.includes(p) ? '' : ` id="${p.slug}"`;
    return `
          <li${id}><a href="${raiz}${p.slug}/"${p === atual ? ' aria-current="page"' : ''}><strong>${p.livro}</strong> <span>${p.autor}</span></a></li>`;
  });
  return `<section class="estante" id="estante">
        <h2>Todos os livros</h2>
        <ul>${itens.join('')}
        </ul>
      </section>`;
}

function cartao(post, raiz, destaque, primeiro) {
  return `<article class="livro${destaque ? ' livro-destaque' : ''}" id="${post.slug}">
        <time class="estouro" datetime="${post.data.iso}">${post.data.curta} <span>${post.data.ano}</span></time>
        <a class="livro-capa" href="${raiz}${post.slug}/">
          ${capa(post, raiz, !primeiro)}
          <span>Ler o post<span class="so-leitor">: ${post.titulo}</span></span>
        </a>
        <div class="livro-texto">
          <p class="etiqueta">${post.etiqueta}</p>
          <h2><a href="${raiz}${post.slug}/">${post.titulo}</a></h2>
          <p class="autor">${post.livro}, de ${post.autor}</p>
          <p>${post.resumo}</p>
        </div>
        <div class="livro-ciencia">
          <h3>O que a ciência diz</h3>
          <p>${post.ciencia}</p>
        </div>
        <div class="livro-lojas">
          ${botoesDasLojas(post)}
        </div>
      </article>`;
}

function enderecoDaPagina(n) {
  return n === 1 ? '' : `pagina/${n}/`;
}

function paginacao(atual, total, raiz) {
  if (total === 1) return '';
  const link = (n) => raiz + enderecoDaPagina(n) || './';
  const visiveis = Array.from({ length: total }, (_, i) => i + 1).filter((n) => n === 1 || n === total || Math.abs(n - atual) <= 1);
  const numeros = visiveis.map((n, i) => {
    const salto = i && n - visiveis[i - 1] > 1 ? '<li class="salto">…</li>' : '';
    const rotulo = `<span class="so-leitor">Página </span>${n}`;
    return `${salto}<li>${n === atual ? `<a href="${link(n)}" aria-current="page">${rotulo}</a>` : `<a href="${link(n)}">${rotulo}</a>`}</li>`;
  });
  return `
      <nav class="paginas" aria-label="Páginas do blog">
        ${atual > 1 ? `<a class="botao" rel="prev" href="${link(atual - 1)}">Mais novos</a>` : ''}
        <ol>${numeros.join('')}</ol>
        ${atual < total ? `<a class="botao" rel="next" href="${link(atual + 1)}">Mais antigos</a>` : ''}
      </nav>`;
}

function paginaDeLista(posts, n, total) {
  const raiz = n === 1 ? '' : '../../';
  const daPagina = posts.slice((n - 1) * POSTS_POR_PAGINA, n * POSTS_POR_PAGINA);
  const vizinhas = [
    n > 1 && `\n  <link rel="prev" href="${SITE}${enderecoDaPagina(n - 1)}">`,
    n < total && `\n  <link rel="next" href="${SITE}${enderecoDaPagina(n + 1)}">`,
  ];

  const topo = n === 1
    ? `<header class="topo">
    <a class="topo-capa" href="${CANAL}">
      <picture>
        <source media="(max-width: 640px)" srcset="img/capa-celular.webp" width="900" height="406">
        <img src="img/capa.webp" width="1600" height="424" alt="Trivia Brasil Quiz: livros e curiosidades explicados. Abrir o canal no YouTube">
      </picture>
    </a>
  </header>`
    : `<header class="topo topo-titulo">
    <h1>Os livros dos vídeos</h1>
    <p class="etiqueta">Página ${n} de ${total}</p>
  </header>`;

  const abertura = n === 1
    ? `<div class="abertura">
        <h1>Os livros dos vídeos</h1>
        <p>Cada livro daqui tem um vídeo no canal que vai do começo ao fim e confere as ideias com a ciência.</p>
        <p class="aviso"><strong>#publi</strong> Os links das lojas são de afiliado e rendem comissão ao canal.</p>
      </div>`
    : `<div class="abertura">
        <p class="aviso"><strong>#publi</strong> Os links das lojas são de afiliado e rendem comissão ao canal.</p>
      </div>`;

  return pagina({
    raiz,
    topo,
    titulo: `Livros do Trivia Brasil Quiz${n > 1 ? `, página ${n}` : ''}`,
    descricao: 'Os livros que viraram vídeo no canal Trivia Brasil Quiz, com o que os estudos confirmam e os links para comprar na Amazon e no Mercado Livre.',
    endereco: enderecoDaPagina(n),
    cabeca: `\n  <meta property="og:type" content="website">${vizinhas.filter(Boolean).join('')}`,
    compartilhar: { url: `${SITE}img/compartilhar.jpg`, largura: 1200, altura: 630 },
    conteudo: `${abertura}

      ${daPagina.map((p, i) => cartao(p, raiz, n === 1 && i === 0, i === 0)).join('\n\n      ')}
${paginacao(n, total, raiz)}`,
    lateral: estante(posts, raiz, daPagina),
  });
}

function paginaDoPost(posts, i) {
  const post = posts[i];
  const vizinho = (p, rotulo, rel) => p && `<a class="vizinho" rel="${rel}" href="../${p.slug}/">
          ${capa(p, '../', true)}
          <span><small>${rotulo}</small> ${p.titulo}</span>
        </a>`;
  const vizinhos = [vizinho(posts[i - 1], 'Post mais novo', 'next'), vizinho(posts[i + 1], 'Post mais antigo', 'prev')];

  return pagina({
    raiz: '../',
    titulo: `${post.titulo} | Trivia Brasil Quiz`,
    descricao: post.resumo,
    endereco: `${post.slug}/`,
    cabeca: `\n  <meta property="og:type" content="article">\n  <meta property="article:published_time" content="${post.data.iso}">`,
    compartilhar: { url: `https://i.ytimg.com/vi/${post.idVideo}/maxresdefault.jpg`, largura: 1280, altura: 720 },
    topo: `<header class="topo topo-titulo">
    <h1>${post.titulo}</h1>
    <p class="etiqueta">${post.livro}, de ${post.autor}</p>
  </header>`,
    conteudo: `<article class="post">
        <a class="livro-capa livro-video" href="https://www.youtube.com/watch?v=${post.idVideo}">
          ${capa(post, '../', false)}
          <span>Ver o vídeo de ${post.duracao}<span class="so-leitor"> sobre ${post.livro}</span></span>
        </a>
        <div class="post-texto">
        <p class="post-data"><time datetime="${post.data.iso}">${post.data.longa}</time>, ${post.minutos} min de leitura</p>
        ${post.corpo}
        </div>
        <section class="livro-lojas">
          <h2>Quer ler o livro inteiro?</h2>
          ${botoesDasLojas(post)}
          <p class="aviso"><strong>#publi</strong> Os links das lojas são de afiliado e rendem comissão ao canal.</p>
        </section>
      </article>

      <nav class="vizinhos" aria-label="Outros posts">
        ${vizinhos.filter(Boolean).join('\n        ')}
      </nav>`,
    lateral: estante(posts, '../', [], post),
  });
}

// ---------- Conferência e gravação ----------

// Última barreira: mesmo que um erro aqui em cima deixe passar algo, uma página
// com cara de código executável não é gravada.
function conferir(caminho, html) {
  for (const tag of html.match(/<[^>]*>/g)) {
    if (/^<\/?(script|iframe|frame|object|embed|applet|form|input|button|base|svg|math|style|template)\b/i.test(tag)) {
      throw new Error(`${caminho}: a página não pode ter ${tag}`);
    }
    if (/\s(on\w+|style|srcdoc)\s*=/i.test(tag.replace(/"[^"]*"/g, '""'))) {
      throw new Error(`${caminho}: atributo proibido em ${tag}`);
    }
    for (const [, destino] of tag.matchAll(/(?:href|src|srcset)="([^"]*)"/g)) {
      if (/^(\/|\\|[a-z][a-z0-9+.-]*:)/i.test(destino) && !destino.startsWith('https://')) {
        throw new Error(`${caminho}: link proibido em ${tag}`);
      }
    }
  }
}

// Apaga páginas de posts que saíram ou mudaram de nome. Só mexe em index.html
// que tenha a marca deste gerador.
function apagarSobras(paginas) {
  const subpastas = (p) => (existsSync(join(RAIZ, p)) ? readdirSync(join(RAIZ, p), { withFileTypes: true }) : [])
    .filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => (p ? `${p}/${e.name}` : e.name));
  for (const pasta of [...subpastas(''), ...subpastas('pagina')]) {
    const caminho = `${pasta}/index.html`;
    const completo = join(RAIZ, caminho);
    if (paginas.has(caminho) || !existsSync(completo) || !readFileSync(completo, 'utf8').includes(MARCA)) continue;
    unlinkSync(completo);
    if (!readdirSync(join(RAIZ, pasta)).length) rmdirSync(join(RAIZ, pasta));
    console.log(`  apagada  ${caminho}`);
  }
}

try {
  const posts = readdirSync(join(RAIZ, 'posts')).filter((a) => a.endsWith('.md')).map(lerPost)
    .sort((a, b) => b.data.iso.localeCompare(a.data.iso) || a.slug.localeCompare(b.slug));
  if (!posts.length) throw new Error('Não há nenhum post em posts/.');

  const total = Math.ceil(posts.length / POSTS_POR_PAGINA);
  const paginas = new Map();
  for (let n = 1; n <= total; n++) paginas.set(`${enderecoDaPagina(n)}index.html`, paginaDeLista(posts, n, total));
  posts.forEach((p, i) => paginas.set(`${p.slug}/index.html`, paginaDoPost(posts, i)));

  for (const [caminho, html] of paginas) conferir(caminho, html);
  for (const [caminho, html] of paginas) {
    mkdirSync(dirname(join(RAIZ, caminho)), { recursive: true });
    writeFileSync(join(RAIZ, caminho), html);
    console.log(`  gravada  ${caminho}`);
  }
  apagarSobras(paginas);
  console.log(`\nPronto: ${posts.length} posts em ${total} página(s) de lista.`);
} catch (erro) {
  console.error(`\nNada foi gravado.\n${erro.message}`);
  process.exitCode = 1;
}
