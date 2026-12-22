# Retro Vibe Art

**Português** | [English](README.en.md)

Efeitos de monitor CRT do [cool-retro-term](https://github.com/Swordfish90/cool-retro-term) aplicados a **fotos, vídeos, câmera ao vivo e jogos**, com preview em tempo real no navegador (WebGL2).

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # gera dist/ (site estático); npm run preview para testar
npm run profiles     # regenera public/profiles/profiles.json
```

Precisa de um navegador com WebGL2 (Chrome, Edge ou Firefox recentes).

Online: <https://reginaldosnunes.github.io/retro-vibe-art/> · Código-fonte: <https://github.com/reginaldosnunes/retro-vibe-art>

## Uso

- Abra ou arraste uma foto, um vídeo ou um perfil `.json` do cool-retro-term. Há mais perfis feitos pela comunidade em [Third-Party Themes](https://github.com/Swordfish90/cool-retro-term/wiki/Third-Party-Themes) (link também no painel, abaixo do perfil).
- Escolha um perfil e ajuste os controles no painel lateral.
- A interface está em **português** e **inglês**. O idioma segue o do navegador, e dá para trocar em **PT | EN** no rodapé do painel (a escolha fica salva).
- **Logo no canto:** com um vídeo aberto ou uma captura de tela, uma logo de emissora aparece no canto superior direito, como nas TVs dos anos 90. Ela entra no sinal, por isso recebe scanlines, a cor do fósforo e a curvatura, e sai no PNG e no vídeo exportados. Na sidebar, abaixo de "Abrir…", dá para desligá-la ou trocar pela sua própria imagem (um PNG com transparência fica melhor). A escolha fica salva neste navegador.
- **Usar a câmera** aplica o efeito ao vivo na webcam. É possível escolher o dispositivo, espelhar e incluir o microfone na gravação. **Gravar/Parar** (ou a tecla **R**) salva o vídeo. O áudio do microfone vai só para o arquivo, nunca para os alto-falantes.
- **Capturar tela** aplica o efeito em vídeos do YouTube, Vimeo, Reels do Instagram ou de qualquer outro site. Clique em "Capturar tela…" e escolha no seletor do navegador uma **aba**, uma **janela** ou a **tela inteira** (marque "Compartilhar áudio" para gravar o som). As faixas pretas em volta do vídeo (vídeo vertical, tela de outra proporção) são cortadas automaticamente, o que pode ser desligado em "Cortar faixas pretas". A logo no canto também vale aqui, e **Gravar/Parar** (ou **R**) salva o resultado. Funciona no Chrome, Edge e Firefox no computador; navegadores de celular não permitem captura. O app não baixa nada das plataformas: ele só vê o que é capturado.
  - **Vídeo em tela cheia:** abra o vídeo numa **janela separada** (arraste a aba para fora da janela do Retro Vibe Art), coloque-o em tela cheia e capture essa janela ou aba. Depois volte à janela do Retro Vibe Art; com dois monitores fica ainda mais confortável.
  - **Por que não numa aba da mesma janela:** o Chrome tira a outra aba da tela cheia assim que você volta para o Retro Vibe Art, e a captura passa a mostrar a página inteira do site. E se a aba já estiver sendo capturada quando entrar em tela cheia, o Chrome faz uma "tela cheia dentro da aba": o vídeo ocupa só a área da aba na janela, não o monitor, e pode chegar com faixas pretas nas laterais. Esse comportamento é do navegador e não pode ser mudado pela página que captura.
- **Proporção:** na sidebar, abaixo das fontes, escolha uma proporção (4:3, 16:9, 1:1, 9:16, 2.39:1…) ou digite uma personalizada, como `1.85:1` ou `5:4`. O centro da imagem é cortado nessa proporção, seja foto, vídeo, câmera, captura de tela ou jogo, e o resultado vale também para o PNG e o vídeo exportados. "Original" mantém a proporção da mídia. Na captura de tela, escolher uma proporção desliga o corte automático das faixas pretas.
- **Jogar (NES)** roda um emulador de NES ([jsnes](https://github.com/bfirsh/jsnes)) como fonte ao vivo. Todos os efeitos, a opacidade, o PNG e a gravação (com o som do jogo) funcionam nele. Abra uma ROM `.nes` pelo botão, pelo "Abrir…" ou arrastando o arquivo. As linhas virtuais vão para 240, uma por linha do console, e a imagem sai em 4:3. Ao desligar, o valor anterior volta.
  - O teclado vai para o jogo só com a tela focada (clique nela): **setas** direcional, **X** A, **Z** B, **Enter** Start, **Shift** Select. **Esc** devolve o teclado ao app. **Espaço** pausa, **R** grava e **F** põe em tela cheia.
  - Gamepads (layout padrão) funcionam direto: o A do NES fica no botão da direita e o B no de baixo, como no RetroArch.
  - Nenhum jogo vem junto: use suas próprias ROMs. O arquivo é lido localmente e não é enviado a lugar nenhum.
- O painel abre e recolhe pelo botão no topo ou com **Ctrl+B**. Recolhido, mostra só os ícones dos grupos, e clicar num ícone reabre o painel naquele grupo. O estado fica salvo.
- **Opacidade do efeito** (abaixo do perfil) mistura o efeito com a imagem original em resolução cheia. Em 0, sobra só a geometria (curvatura e moldura). Vale para preview, PNG e vídeo, e não entra no perfil salvo.
- **Roda do mouse sobre o preview** troca o perfil: para baixo vai ao seguinte, para cima ao anterior, com o nome do perfil aparecendo na tela. A rolagem de dois dedos no touchpad também funciona. Ctrl+roda continua sendo o zoom do navegador.
- **No toque (celular/tablet):** arrastar o preview para o lado troca o perfil (para a esquerda vai ao seguinte). Arrastar para cima ou para baixo ajusta a opacidade do efeito. Toques nas bordas são ignorados.
- **Original** (segurar) mostra a imagem sem efeito. **F** ou duplo clique entra em tela cheia. **Espaço** faz play/pause.
- **Salvar PNG** exporta o frame atual na resolução de saída.
- **Exportar vídeo** grava o vídeo inteiro com áudio (MP4 ou WebM, conforme o navegador). Para foto, grava um loop animado de 6 s.
- **Salvar** (perfil) baixa um JSON compatível com o cool-retro-term.
- Perfis importados (abertos, arrastados ou salvos) ficam no `localStorage` deste navegador, no grupo **Importados**. O menu **⋯** ao lado de Salvar exclui o perfil importado selecionado (com **Desfazer**), exporta todos num único `.json` e importa perfis. Use isso para fazer backup ou levar a coleção para outro navegador.

## Linha de comando (CLI)

Aplica os efeitos em imagens sem abrir a interface. A CLI abre o Chrome sem janela e roda o **mesmo pipeline WebGL2 do app**, por meio de uma página mínima (`render.html`). Por isso o resultado é idêntico ao do site. Precisa do Chrome ou Chromium instalado (ou de `CHROME_PATH`) e do build do app.

```bash
npm install && npm run build
npm run cli -- profiles                                   # lista os 27 perfis
npm run cli -- render foto.jpg -p "Deep Blue" -o foto-crt.png
npm run cli -- render prints/*.png -p "Monochrome Green" -p "Default Amber" -o saida/
npm run cli -- render foto.jpg -p all -s 720 -f webp -o galeria/
npm run cli -- --help                                     # todas as opções
```

- `-p` aceita um perfil embutido (pode repetir, e `all` usa todos). `--profile-file` aceita um `.json` do cool-retro-term.
- `--size`, `--lines`, `--opacity`, `--original-colors`, `--pixelated` e `--set chave=valor` correspondem aos controles do painel.
- `--time` fixa o instante do ruído e do flicker. O mesmo comando gera sempre a mesma imagem.
- Sem GPU, o WebGL roda por software (SwiftShader). Leva cerca de 1 s por imagem em 1080p. `--gpu` usa a placa de vídeo.
- Em contêineres onde o sandbox do Chrome não sobe, use `--no-sandbox` (ou `RETRO_NO_SANDBOX=1`).

## Estrutura

Vite + React + TypeScript, Tailwind CSS v4 e componentes [shadcn/ui](https://ui.shadcn.com) (estilo new-york, configurados em `components.json`).

| Caminho | O que é |
|---|---|
| `src/lib/crt/shaders.js` | Shaders `terminal_static`, `terminal_dynamic`, `terminal_frame` e `burn_in` portados de GLSL 440 (Qt RHI) para GLSL ES 3.00 |
| `src/lib/crt/renderer.js` | Pipeline WebGL2: tela virtual → burn-in / bloom → static → dynamic (+ moldura) |
| `src/lib/crt/settings.js` | Perfis e fórmulas de `ApplicationSettings.qml` / `ShaderTerminal.qml` → uniforms |
| `src/engine/engine.ts` | Núcleo sem UI: mídia, loop de renderização, exportação, tela cheia. A UI assina o estado via `useSyncExternalStore` |
| `src/engine/controls.ts` | Definição dos controles do painel (dados) |
| `src/i18n/` | Traduções: `pt.ts` (referência), `en.ts` (tipado a partir do português: faltar uma chave quebra o build) e `t()` / `useLang()` |
| `src/emulators/` | Emuladores atrás de uma interface comum (`EmulatorAdapter` em `types.ts`). `jsnes-adapter.ts` roda o NES. Para testar outra biblioteca, basta um novo adaptador em `index.ts` |
| `src/components/` | Interface: `app-sidebar`, `preview-toolbar`, `preview`, `status-bar`, `control-row` |
| `src/components/ui/` | Componentes shadcn (sidebar, slider, select, dialog…) |
| `public/assets/allNoise512.png` | Textura de ruído original do cool-retro-term |
| `public/profiles/profiles.json` | Perfis gerados por `scripts/build-profiles.mjs` (14 presets do QML + 13 da comunidade, em `cool-retro-term-profiles/*.json`) |
| `render.html` + `src/render/main.ts` | Página de renderização sem interface usada pela CLI (`window.retroRender`) |
| `packages/cli/` | CLI `retro-vibe-art` (workspace npm próprio, com `puppeteer-core`). Não entra no bundle do site |

Para adicionar componentes shadcn: `npx shadcn@latest add <componente>`.

### Publicação (GitHub Pages)

O workflow `.github/workflows/deploy.yml` roda o build e publica a pasta `dist/` a cada push na `main` (ou manualmente, na aba Actions). Para ativar, uma única vez: **Settings → Pages → Source: GitHub Actions**. O `base: "./"` do Vite deixa os caminhos relativos, então o mesmo build funciona em `/retro-vibe-art/`, na raiz ou num domínio próprio.

### Diferenças em relação ao terminal

- **Linhas virtuais**: no terminal, a "resolução virtual" é a grade de caracteres. Aqui a foto ou o vídeo é reamostrado para N linhas, o que define a densidade das scanlines e dos pixels.
- **Cores originais**: pula a conversão para a cor do fósforo (`convertWithChroma`).
- As grandezas em "pixels de janela" (aberração RGB, grão do ruído, raio da moldura) são calculadas como se a saída fosse uma janela de 1024 px. Assim, o preview e a exportação ficam iguais em qualquer resolução.
- O bloom usa um blur gaussiano separável no lugar do `FastBlur` do Qt.
- Perfis antigos (`rbgShift`, `frameName`) são convertidos automaticamente.

### Limitações

A câmera só funciona em `https://` ou em `localhost`. Para acessar pelo celular na rede local, sirva com HTTPS. O navegador não cria uma "webcam virtual". Para usar o efeito em videochamadas, capture a janela com o OBS e use a câmera virtual dele.

O emulador foi pensado para desktop (teclado ou gamepad). Ainda não há controle na tela para celular, nem save states. O jsnes suporta os mappers mais comuns. Jogos com mappers raros podem não abrir ou apresentar falhas.

A exportação de vídeo usa `MediaRecorder` em tempo real. Se a GPU não renderizar a resolução escolhida na taxa do vídeo, frames são descartados. Nesse caso, reduza a resolução de saída.

## Licença

Os shaders e a textura de ruído vêm do cool-retro-term (© Filippo Scognamiglio, GPL-3.0-or-later). Por isso, este projeto também é GPL-3.0-or-later (texto em [`LICENSE`](LICENSE)). A interface traz o link para este código-fonte e o crédito ao projeto original.

O subtítulo usa a fonte [VT323](https://fonts.google.com/specimen/VT323) (© The VT323 Project Authors, SIL Open Font License 1.1), incluída via `@fontsource/vt323`.

O emulador de NES usa o [jsnes](https://github.com/bfirsh/jsnes) (© Ben Firshman e colaboradores, Apache-2.0, compatível com a GPL-3.0), carregado só quando é usado.
