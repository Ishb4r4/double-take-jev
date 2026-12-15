# Double Take em português

## Jogar agora

Extraia o ZIP. Abra [Double-Take.html](example/Double-Take.html) no navegador. A página funciona sem conexão e sem instalar nada. O botão PT ou EN troca o idioma.

- Em **Jogar**, escolha um símbolo em segredo, sem clicar. Responda em qual linha ele aparece. Você pode mentir uma vez em quatro rodadas. No teclado, use A, B ou C.
- Em **Ver a busca**, pause e arraste a barra para acompanhar o recorte. Em **Ver prova**, altere uma letra e depois duas.
- Em **Ver as 14 imagens**, oculte a marcação, compare as faixas com a referência e mude de rodada com as setas. O botão **Grade** mostra a conferência de posição. **Baixar ZIP** salva os PNGs e os três arquivos JSON para inspeção. A indicação SHA-256 confere os arquivos com o registro desta execução. Ela não autentica o serviço remoto.
- Em **Laboratório**, mova, apague ou duplique o logo. O navegador processa a imagem alterada de novo. O relógio mede a leitura local dos pixels e a análise.
- Em **Imagem original**, use o mouse, o dedo ou as setas para mover a lupa. Clique ou aperte Enter para responder.
- Em **Código do vídeo**, clique em **Salvar desafio em imagem** para gerar um cartaz jogável. Ele usa as mesmas quatro rodadas do filme One Lie Allowed. Digite as letras de quem jogou. O código CABC, por exemplo, revela o símbolo 02 e a mentira na terceira rodada. Copie a resposta ou salve um cartão. Para responder em inglês, troque o idioma antes de abrir o painel.

## Gerar a prova para o concurso

Acesse a [TypeSafe](https://console.typesafe.ai/) com sua conta. O desafio exige uma execução com Jev. O rodapé **Visão local** indica uma execução local, que sozinha não satisfaz esse requisito.

1. Use o Node.js 24 ou a partir do 22.12. Na pasta extraída, execute `npm ci`.
2. Configure `TYPESAFE_API_KEY` no ambiente. Outra opção é criar um arquivo privado chamado `.env` ao lado de `package.json`, com uma única linha no formato `TYPESAFE_API_KEY=sua_chave`. Nunca envie esse arquivo nem cole a chave em conversas.
3. Execute `npm start`. O programa faz uma requisição à TypeSafe, sujeita ao preço e à disponibilidade da sua conta. O modo real não troca para uma simulação em caso de erro.
4. Na nova pasta `run-jev-…`, confira o cartão **entry.png**, o recorte **found.png** e o replay **Double-Take.html**. O rodapé precisa indicar **Replay Jev**. Para conferir novamente, rode `npm run verify -- nome-da-pasta`.
5. O arquivo **Double-Take-Jev.zip** reúne o código e a prova. Para um repositório público, use o conteúdo extraído desse ZIP. Ele exclui o arquivo de configuração privado. O texto **reply.txt** é um rascunho em inglês. Inclua o link público do código. Nada é publicado automaticamente.

O [post original](https://x.com/prodnotgod/status/2132626327610278035) anunciou uma janela de 48 horas para a solução mais criativa. A publicação ocorreu em 14/12/2026 às 20h58min33s de Brasília. Pelo horário do post, a janela vai até 16/12/2026 às 20h58min33s de Brasília. Só o organizador confirma a premiação.

## Vídeos

O vídeo **One-Lie-Allowed.mp4** é o jogo do público. O vídeo **Double-Take-local.mp4** mostra a busca local e está identificado como tal. Para gerar o filme de uma execução real, use `npm run movie -- hunt nome-da-pasta media render`. Para a edição em português, acrescente `pt` após `render`. Esse recurso opcional depende de Chromium e FFmpeg. O cartão estático já é criado pelo comando principal.

A [documentação técnica](README.md) explica o código de Hamming ternário, os limites dos testes e a integração com o Jev.
