# Retro Vibe

Efeitos de monitor CRT do [cool-retro-term](https://github.com/Swordfish90/cool-retro-term) aplicados a **fotos e vídeos**, com preview em tempo real no navegador (WebGL2).

```bash
npm run dev          # http://localhost:5173  (ou: node scripts/serve.mjs)
npm run profiles     # regenera web/profiles/profiles.json
```

Precisa de um navegador com WebGL2 (Chrome, Edge ou Firefox recentes). Não há dependências npm.

## Uso

- Abra ou arraste uma foto, um vídeo ou um perfil `.json` do cool-retro-term.
- Escolha um perfil e ajuste os controles. **Original** (segurar) mostra a imagem sem efeito.
- **Salvar PNG** exporta o frame atual na resolução de saída.
- **Exportar vídeo** grava o vídeo inteiro com áudio (MP4 ou WebM, conforme o navegador). Para foto, grava um loop animado de 6 s.
- **Salvar perfil** baixa um JSON compatível com o cool-retro-term.

## Estrutura

| Caminho | O que é |
|---|---|
| `web/js/shaders.js` | Shaders `terminal_static`, `terminal_dynamic`, `terminal_frame` e `burn_in` portados de GLSL 440 (Qt RHI) para GLSL ES 3.00 |
| `web/js/renderer.js` | Pipeline WebGL2: tela virtual → burn-in / bloom → static → dynamic (+ moldura) |
| `web/js/settings.js` | Perfis e fórmulas de `ApplicationSettings.qml` / `ShaderTerminal.qml` → uniforms |
| `web/js/main.js` | Interface, perfis, entrada de mídia e exportação |
| `web/assets/allNoise512.png` | Textura de ruído original do cool-retro-term |
| `scripts/build-profiles.mjs` | Extrai os 14 presets do QML e junta com `cool-retro-term-profiles/*.json` |

### Diferenças em relação ao terminal

- **Linhas virtuais**: no terminal, a "resolução virtual" é a grade de caracteres. Aqui a foto ou o vídeo é reamostrado para N linhas, o que define a densidade das scanlines e dos pixels.
- **Cores originais**: pula a conversão para a cor do fósforo (`convertWithChroma`).
- As grandezas em "pixels de janela" (aberração RGB, grão do ruído, raio da moldura) são calculadas como se a saída fosse uma janela de 1024 px. Assim, o preview e a exportação ficam iguais em qualquer resolução.
- O bloom usa um blur gaussiano separável no lugar do `FastBlur` do Qt.
- Perfis antigos (`rbgShift`, `frameName`) são convertidos automaticamente.

### Limitações

A exportação de vídeo usa `MediaRecorder` em tempo real. Se a GPU não renderizar a resolução escolhida na taxa do vídeo, frames são descartados. Nesse caso, reduza a resolução de saída.

## Licença

Os shaders e a textura de ruído vêm do cool-retro-term (© Filippo Scognamiglio, GPL-3.0-or-later). Por isso, este projeto também é GPL-3.0-or-later.
