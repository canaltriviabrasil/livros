# Blog de livros do Trivia Brasil Quiz

Blog com os livros do canal [@TriviaBrasilQuiz](https://www.youtube.com/@TriviaBrasilQuiz) e os links de afiliado. Está no ar em <https://canaltriviabrasil.github.io/livros/>.

As páginas são HTML e CSS puros, sem JavaScript. Quem escreve o HTML é o `gerar.mjs`, que lê os textos de `posts/`. Ele só precisa do Node, sem instalar mais nada.

- `posts/`: os textos, um arquivo por livro. **É aqui que você mexe.**
- `gerar.mjs`: monta as páginas. No Windows, dá para clicar duas vezes em `gerar.bat`
- `estilo.css`: o visual
- `img/`: capa, ícone, thumbnails e cenas dos vídeos
- `index.html`, `pagina/` e as pastas com nome de livro: páginas prontas. Não edite, porque o gerador escreve por cima

## Adicionar um livro

1. Salve a thumbnail do vídeo em `img/`, com 960 × 540. Com o ffmpeg:

   ```
   ffmpeg -i thumbnail.png -vf scale=960:-2 -c:v libwebp -quality 82 img/nome-do-livro.webp
   ```

2. Copie um arquivo de `posts/` e troque o nome. O nome do arquivo vira o endereço: `posts/mindset.md` aparece em `/livros/mindset/`. Use só minúsculas, números e hífens.
3. Troque a ficha do começo (entre as linhas `---`) e o texto. Os posts são ordenados pela `data`, do mais novo para o mais antigo. `amazon` e `mercadolivre` são opcionais.
4. Monte as páginas com dois cliques em `gerar.bat`, ou:

   ```
   node gerar.mjs
   ```

   Se algo estiver errado, ele diz o que é e não grava nada.

5. Envie a mudança:

   ```
   git add -A
   git commit -m "Adiciona o livro NOME"
   git push
   ```

O GitHub Pages atualiza o blog alguns minutos depois do push.

Para tirar um livro, apague o arquivo dele em `posts/` e rode o gerador: a página antiga sai junto.

## Como escrever o texto

Deixe uma linha em branco entre um bloco e outro.

| Você escreve | Vira |
| --- | --- |
| `## Título` | subtítulo |
| `**palavra**` | negrito |
| `- item` | lista |
| `1. passo` | lista com números |
| `> frase` | balão de fala da personagem |
| `![descrição da cena](arquivo.webp)` | imagem da pasta `img/` |
| `[texto](https://...)` | link |
| `## Fontes` | lista de fontes, em letra menor |

## Quantos livros por página

Mude o número em `const POSTS_POR_PAGINA = 2;`, no começo do `gerar.mjs`, e rode o gerador.

## Segurança

- **Não há JavaScript, formulário, comentário nem iframe.** O visitante não tem onde digitar nada.
- **O navegador bloqueia scripts.** Cada página traz uma regra (Content-Security-Policy) que proíbe qualquer JavaScript, mesmo que alguém consiga colocar um no HTML.
- **O gerador desconfia do texto.** Código colado em um post aparece como texto comum. Links que não sejam `https://`, lojas fora da lista e arquivos que não sejam imagem WebP de verdade são recusados.
- **O único serviço de fora é o Google Fonts**, que entrega só as letras.

O que resta proteger é a conta do GitHub: quem entra nela muda o site. Mantenha a verificação em duas etapas ligada.

O GitHub Pages não deixa configurar cabeçalhos, então não dá para impedir que outro site mostre o blog dentro de uma moldura. Como aqui não há login nem formulário, o risco é baixo.

## Link direto para um livro

Use o endereço do post na descrição do vídeo:

- <https://canaltriviabrasil.github.io/livros/o-pequeno-principe/>
- <https://canaltriviabrasil.github.io/livros/o-poder-do-habito/>
- <https://canaltriviabrasil.github.io/livros/habitos-atomicos/>
- <https://canaltriviabrasil.github.io/livros/mindset/>

Os links antigos, como `/livros/#mindset`, continuam funcionando: eles levam até o livro na página inicial.
