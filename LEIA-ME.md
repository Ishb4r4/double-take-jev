# Double Take 5.0 · Dá para ouvir o logo?

**[Jogar a última cena](https://ishb4r4.github.io/double-take-jev/?lang=pt#cut-124)** · [Cortar o filme](https://ishb4r4.github.io/double-take-jev/?lang=pt#film) · [Conferir um arquivo](https://ishb4r4.github.io/double-take-jev/example/Receiver.html?lang=pt) · [Execução gravada](example/evidence.json) · [English](README.md)

[![Biti na mesa de som. As quatro teclas mostram pausa, pausa, B, pausa. Oito pontos guardam a batida. Abra a imagem inteira no Remix para ouvi-la.](assets/cover.jpg)](https://ishb4r4.github.io/double-take-jev/?lang=pt#cut-124-bb2)

O [desafio do Zach](https://x.com/prodnotgod/status/2132626327610278035) era usar o Jev para encontrar o logo da TypeSafe. Meu código reduziu 1.430 formas a nove finalistas. **Uma requisição ao Jev** trouxe quatro escolhas de linha, uma caixa de localização e uma confirmação de presença. Transformei as quatro escolhas em música. O filme toca a melodia e o editor deixa você apagá-la. A última nota é sua.

## Experimente em um minuto

1. [Escolha um disco](https://ishb4r4.github.io/double-take-jev/?lang=pt#cut-124). Uma nota combina com três formas. Toque em A, B ou C para completar o par. Vale usar **Ver referência**. O jogo lê o som e confere os pixels. Dá para jogar no mudo.
2. **Faça um dueto.** Ao acertar, toque em **Ouvir dueto** e acompanhe o Biti na percussão. Salve as duas vozes em um WAV de 8,64 segundos. Em **Passar a vez**, a segunda voz e sua batida viram um convite de 4,32 segundos para a próxima pessoa.
3. [Corte o filme](https://ishb4r4.github.io/double-take-jev/?lang=pt#film). Apague dois tempos inteiros, incluindo a bateria. Salve o WAV e abra o arquivo no [leitor independente](https://ishb4r4.github.io/double-take-jev/example/Receiver.html?lang=pt). Ele propõe uma posição antes de consultar a referência. Volte ao editor, apague um terceiro tempo e toque em **Ver prova**.

**A capa também toca.** Salve [o JPEG inteiro](assets/cover.jpg). No [Remix](https://ishb4r4.github.io/double-take-jev/?lang=pt#mix), use **Abrir GIF, WAV…**. As quatro teclas, os oito pontos e as dezesseis barras reconstroem o desafio com uma batida. Experimente o GIF ou o PNG de um amigo. A imagem é muda. O Remix lê seus pixels e sintetiza a música. Cada passe muda o trio. Em quatro passes, a vez volta ao primeiro grupo.

## O que acontece no filme

[Filme em português](assets/duet-pt.mp4) · [Em inglês](assets/duet-en.mp4) · [Editor interativo](https://ishb4r4.github.io/double-take-jev/?lang=pt#film) · [Mapa musical em Dueto → Regras](https://ishb4r4.github.io/double-take-jev/?lang=pt#cut)

| Início | O que se ouve | O que o leitor consegue fazer |
| --- | --- | --- |
| 0,00 s | As quatro escolhas do Jev | Indicar um recorte |
| 4,32 s | Os tempos 2 e 4 somem nas duas repetições | Recuperar a ordem, propor o mesmo recorte e confirmar os pixels |
| 8,64 s | A primeira nota que sobrou muda | Propor outro recorte. A referência rejeita a troca |
| 12,96 s | A banda volta com uma única nota de melodia | Recuperar a ordem e mostrar três candidatos. Você decide |

No editor, **toque no disco dentro do filme** na cena final ou use A, B ou C. O jogo transforma o disco escolhido em nota. Enquanto a foto completa baixa, uma leitura de áudio e uma folha com as nove miniaturas permitem escolher um disco. Para propor a localização, o leitor ainda precisa da foto completa.

**O que se apaga faz diferença.** No [Dueto](src/cut.mjs), você corta só a melodia. Dezesseis sinos ainda descrevem o embaralhamento. No [editor do filme](src/mosaic.mjs), o corte tira todos os instrumentos de um tempo nas duas repetições. Com dois tempos ainda dá para recuperar a ordem graças aos sinos extras. Com um só, até a ordem pode ficar indefinida. [Nove gravações distintas](src/twins.mjs) podem deixar exatamente as mesmas amostras depois dos cortes.

Em navegadores compatíveis o editor decodifica o próprio MP4. Ao silenciar dois tempos, zera 46.080 das 103.680 amostras a 24 kHz e mantém as demais intactas. A compressão do vídeo pode deixar resíduos. Use o WAV para inspecionar os zeros. Se o filme estiver indisponível, o editor avisa que o som foi recriado localmente.

**Trocar solista** lê um quadro aos 3,60 segundos e compara os nove discos com os 36 recortes das [doze tiras enviadas ao Jev](example/plates/). Escolha outro disco para descobrir quais três respostas teriam de mudar. Compare a abertura real e a simulação. A resposta salva continua intacta. A leitura do quadro depende da disposição dos discos neste filme.

## Jogue sem internet

[Baixe o ZIP](https://github.com/Ishb4r4/double-take-jev/archive/refs/heads/main.zip), extraia e abra `example/Double-Take.html` ou `example/Receiver.html` no navegador. O jogo leve recria a trilha do editor. Para ter os dois filmes no mesmo arquivo, abra o site do jogo e use **ⓘ → Incluir os dois filmes → Baixar jogo + filmes**. O navegador confere os três arquivos desta edição antes de montar o HTML no aparelho. Se você estiver gerando o jogo pelo terminal, rode `npm run portable` e abra `media/Double-Take-5.html`. Jogar o arquivo salvo dispensa instalação, cadastro e chave.

## Mais música

1. **Faixa secreta**. Escolha o disco cuja melodia mais se aproxima do baixo. Toque no Biti para pedir duas pistas grátis. Experimente também **De ouvido**. Ao acertar, compare o trecho antes e depois da correção.
2. **Show do Biti**. Toque uma vez por disco, quando o aro rosa encontrar o branco. Clique, toque na tela ou use Espaço. P faz uma pausa. No modo **Sem pressa**, toque na nota diferente da segunda linha ou use as teclas 1 a 4.
3. **Desafiar**. O cartão do show leva a mesma música e seu placar. Mande a imagem inteira. Quem receber pode abri-la em **Remix → Abrir GIF, WAV…** ou em **Show do Biti → Abrir passe**. Vale um duelo amigável. O placar não é autenticado.
4. **Remix**. Gire o disco, toque nas notas ou use 1 a 4. Mude uma letra e depois outra. Salve o som e reabra o WAV. Fotos de cartões também funcionam. Evite cortá-las.
5. **Eco**. Escute e responda com A, B ou C. Dá para acompanhar as luzes, treinar mais devagar ou tocar de ouvido. Cada álbum leva as suas próprias sequências.

O dia, o progresso e o melhor placar usam o armazenamento do navegador quando disponível. Os convites compartilham as jogadas necessárias e, no caso do show, o resultado. Não levam nome, e-mail ou identificador de aparelho. A música do jogo é sintetizada por código no dispositivo. Nenhum jogador usa uma conta de música ou créditos de API.

## Faça um teste sem gabarito

Abra [Receiver.html](example/Receiver.html) e escolha **Abrir clipe**. Selecione [Hidden-Tracks.wav](example/Hidden-Tracks.wav). No site, use **Ler álbum de teste**. O arquivo do leitor contém a foto do desafio e a referência. Ele não carrega as respostas, o tabuleiro embaralhado ou o local do logo.

O baixo repete as escolhas do Jev. As melodias tocam duas vezes. Dezesseis notas agudas guardam a ordem das fileiras. O leitor mede as frequências, reconstrói os grupos e aponta um recorte antes de consultar a referência. Clique em **Conferir pixels**. Depois use **Trocar só o baixo** para experimentar as outras oito hipóteses. **Mover a foto** demonstra o efeito de uma mudança de posição e da recompressão.

O leitor também aceita WAV de 16 bits, cartões e clipes compatíveis com o navegador, com até 20 MiB e 60 segundos. Em uma conexão segura e com permissão, o microfone capta uma frase de outro aparelho por até 15 segundos. O áudio fica no aparelho. Para conferir o álbum inteiro e as duas vozes, use o arquivo.

<details><summary>Ver a solução e os limites</summary>

Na execução salva de `jev-1.14.0` o Jev escolheu **AABA**. Acertou todas. O jogo mudou a terceira letra para C na faixa **07**. A correção de **AACA** leva ao símbolo 02, em **(1176, 599)**, canto superior esquerdo de um recorte de 21 × 30 pixels na foto de 1671 × 941. Duas trocas podem levar a outro símbolo. A posição indicada pelo Jev e a comparação visual permitem rejeitar a resposta errada.

[Registro](example/receipt.json) · [Resposta do modelo](example/evidence.json) · [Imagens originais](example/plates/) · [Perguntas](example/request.json)

</details>

## Mais jogos e provas

- Em **Você × Jev**, escolha as quatro linhas e marque a posição do logo. O placar compara essas cinco respostas com a execução salva. O simulador permite trocar letras em uma cópia do código correto e ver o recorte mudar. Nenhuma nova chamada ao modelo.
- Em **Diário**, encontre o único símbolo que aparece três vezes. Marque a rodada em que ele falta. A data muda à meia-noite UTC (21h em Brasília). Dicas e tentativas erradas custam estrelas. Depois de acertar, escolha outro caso ou tente **Memória**, com uma rodada visível por vez.
- Em **Minta**, escolha um símbolo em segredo, sem clicar. Responda em qual linha ele aparece. Você pode mentir uma vez em quatro rodadas. No teclado, use A, B ou C. Se o palpite falhar, use **Errei o símbolo?** para conferir as divergências. A partir de dois erros, as quatro letras não bastam para saber sua intenção.
- Ao mentir uma vez, toque em **Desafiar amigo**. Passe o celular ou salve o enigma em imagem. No site, o link do convite contém somente a semente e as quatro escolhas. A pessoa que receber o link pode reconstruir a solução. O jogo usa dados locais para retomar a partida e guardar o caso diário. Funciona mesmo quando o navegador bloqueia esse recurso.
- Em **A busca**, pause e arraste a barra para acompanhar o recorte. Em **Ver prova**, altere uma letra e depois duas.
- Em **Ver as 14 imagens**, oculte a marcação, compare as faixas com a referência e mude de rodada com as setas. O botão **Grade** mostra a conferência de posição. **Baixar ZIP** salva os PNGs e os três arquivos JSON para inspeção. A indicação SHA-256 confere os arquivos com o registro desta execução. Ela não autentica o serviço remoto.
- Em **Laboratório**, mova, apague ou duplique o logo. O navegador processa a imagem alterada de novo. O relógio mede a leitura local dos pixels e a análise.
- Em **Imagem original**, use o mouse, o dedo ou as setas para mover a lupa. Clique ou aperte Enter para responder.
- Em **Código 3.0**, clique em **Salvar desafio em imagem** para gerar um cartaz jogável. Ele usa as mesmas quatro rodadas do filme One Lie Allowed. Digite as letras de quem jogou. O código CABC, por exemplo, revela o símbolo 02 e a mentira na terceira rodada. Copie a resposta ou salve um cartão. Para responder em inglês, troque o idioma antes de abrir o painel.

## Conferir a execução sem gastar créditos

Use o Node.js 22.12 ou mais recente. O projeto foi testado com o Node 24.

```sh
npm ci
npm run verify -- example
npm run jury
node scripts/jury.mjs A-B-
node scripts/jury.mjs B-B-
node scripts/jury.mjs --B-
npm run listen -- example/Cut-Two.wav --reference ref.png
npm run listen -- assets/duet-pt.mp4 --bare
npm run listen -- assets/duet-pt.mp4 --reference ref.png
npm run listen -- example/Hidden-Tracks.wav --bare
npm run listen -- example/Hidden-Tracks.wav
npm run build
npm test
npm run test:boards
```

O [teste independente](scripts/jury.mjs) compara os 36 recortes, testa as 54 combinações de duas linhas e localiza as formas na foto original sem importar o código do jogo. Cada traço substitui uma resposta apagada. O [leitor de som](src/trace.mjs) chega à proposta a partir da foto e das amostras de áudio. A referência pode confirmar ou vetar a proposta. Para ler MP4 ou MP3 pelo terminal, instale o FFmpeg.

A opção `--bare` mostra a indicação do áudio antes da conferência visual. O comando `build` valida os arquivos e recria o pacote. Para rodar também os testes de navegador, use `npm run check` com Chromium instalado. O comando `npm run demo -- --seed 901` faz outra partida usando só visão local.

Nos 96 exemplos positivos com deslocamento ou recompressão, aplicar a ordem antiga diretamente acertou a região em 39 casos. Alinhar os recortes com a imagem inicial e verificar a referência recuperou os 96. O leitor rejeitou as 16 versões com o logo apagado e as 16 com duplicação. Uma busca óptica direta também resolveu os 96 positivos. Esse ensaio avalia o leitor local em variações da mesma foto. A precisão do Jev em imagens inéditas continua em aberto.

## Outra execução real, se desejar

Acesse a [TypeSafe](https://console.typesafe.ai/) com sua conta. O desafio exige uma execução com Jev. O rodapé **Visão local** indica uma execução local, que sozinha não satisfaz esse requisito.

1. Use o Node.js 24 ou a partir do 22.12. Na pasta extraída, execute `npm ci`.
2. Configure `TYPESAFE_API_KEY` no ambiente. Outra opção é criar um arquivo privado chamado `.env` ao lado de `package.json`, com uma única linha no formato `TYPESAFE_API_KEY=sua_chave`. Nunca envie esse arquivo nem cole a chave em conversas.
3. Execute `npm start`. O programa faz uma requisição à TypeSafe, sujeita ao preço e à disponibilidade da sua conta. O modo real não troca para uma simulação em caso de erro.
4. Na nova pasta `run-jev-…`, confira o cartão **entry.png**, o recorte **found.png** e o replay **Double-Take.html**. O rodapé precisa indicar **Replay Jev**. Para conferir novamente, rode `npm run verify -- nome-da-pasta`.
5. O arquivo **Double-Take-Jev.zip** reúne o código e a prova. Para um repositório público, use o conteúdo extraído desse ZIP. Ele exclui o arquivo de configuração privado. Nada é publicado automaticamente.

## Gerar música e vídeos

Com Chromium e FFmpeg com libx264, AAC e libmp3lame, execute os comandos abaixo. Os originais têm 1080 × 1350 pixels e 432 quadros. `duet:web` confere os dois arquivos e gera as edições de 720 × 900 para o site. Refaça a compilação para incluir as assinaturas de integridade dos arquivos novos.

```sh
npm run build
npm run duet -- pt render media
npm run duet -- en render media
npm run duet:web
npm run build
npm run test:movie
npm run portable
npm run test:duet-gif -- media/invites
npm run cover -- media
```

Para o álbum da versão 4.0, rode `npm run soundtrack -- media` para o MP3 e o WAV em estéreo. Gere o vídeo completo com `npm run press -- full pt render media` ou o curto com `npm run press -- pocket en render media`. As opções de idioma são `pt` e `en`. Use `npm run test:film -- media/Double-Take-PT.mp4` para testar compressão local. A versão anterior do vídeo do público segue disponível com `npm run movie -- play example media render`.

Biti é uma ilustração original criada com a API de imagens da OpenAI. O logo pertence à TypeSafe. Projeto independente desenvolvido para o [desafio de Zach](https://x.com/prodnotgod/status/2132626327610278035). Veja o [README](README.md) para os detalhes técnicos e as fontes.
