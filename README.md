# Página de livros do Trivia Brasil Quiz

Página com os links de afiliado dos livros do canal [@TriviaBrasilQuiz](https://www.youtube.com/@TriviaBrasilQuiz). Está no ar em <https://canaltriviabrasil.github.io/livros/>. É HTML e CSS puros: não há nada para instalar nem compilar.

- `index.html`: os textos e os links
- `estilo.css`: o visual
- `img/`: capa, ícone e thumbnails

## Adicionar um livro

1. Salve a thumbnail do vídeo em `img/`, com 960 × 540. Com o ffmpeg:

   ```
   ffmpeg -i thumbnail.png -vf scale=960:-2 -c:v libwebp -quality 82 img/nome-do-livro.webp
   ```

2. Em `index.html`, copie um bloco `<article class="livro">` inteiro e cole acima dos outros.
3. Troque o `id`, o link do vídeo, a imagem, os textos e os dois links de loja. O nome do livro também aparece nos trechos `so-leitor`, usados por leitores de tela.
4. Envie a mudança:

   ```
   git add -A
   git commit -m "Adiciona o livro NOME"
   git push
   ```

O GitHub Pages atualiza a página alguns minutos depois do push.

## Link direto para um livro

Cada livro tem um endereço próprio, útil na descrição do vídeo:

- <https://canaltriviabrasil.github.io/livros/#o-poder-do-habito>
- <https://canaltriviabrasil.github.io/livros/#habitos-atomicos>
- <https://canaltriviabrasil.github.io/livros/#mindset>
