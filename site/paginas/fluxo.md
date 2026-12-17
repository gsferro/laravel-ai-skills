---
title: A esteira em movimento
tableOfContents: false
description: Demo interativa da esteira feature-wiki com as quatro skills derivadas, em nove cenários — do requisito ao PR e as variações por tipo de pedido.
---

A `feature-wiki` leva uma feature do pedido ao PR em 13 steps (0–12) e chama as outras quatro skills
nos pontos certos. A demo abaixo percorre esse caminho quadro a quadro: o trilho de steps à esquerda,
o que acontece em cada um no centro, e os artefatos `00`–`08` acendendo à direita à medida que nascem.

Use as abas para trocar de cenário, **espaço** para tocar ou pausar e **← →** para avançar. O botão
**Qual caminho é o meu?** escolhe o cenário a partir do seu pedido.

<iframe class="demo-frame" src="../demo/fluxo-interativo.html" title="Demo interativa da esteira feature-wiki" loading="lazy"></iframe>

[Abrir a demo em tela cheia](../demo/fluxo-interativo.html) ·
[vídeo com os nove cenários (MP4)](../demo/fluxo-todos-os-cenarios.mp4) ·
[baixar o HTML da demo](https://github.com/gsferro/laravel-ai-skills/blob/main/art/fluxo/fluxo-interativo.html) (arquivo único, funciona offline)

## Os cenários

| Cenário | Quando acontece | Abrir |
|---|---|---|
| 1. Ponta a ponta | feature nova que cabe numa sessão | [tocar](../demo/fluxo-interativo.html?cenario=completo&autoplay=1) · [GIF](../demo/fluxo-completo.gif) |
| 2. Roteiro manual (`08`) | alguém vai homologar ou operar a feature à mão | [tocar](../demo/fluxo-interativo.html?cenario=roteiro&autoplay=1) · [GIF](../demo/fluxo-roteiro.gif) |
| 3. Feature grande → tickets | o step 8 detecta que o plano não cabe numa sessão | [tocar](../demo/fluxo-interativo.html?cenario=tickets&autoplay=1) · [GIF](../demo/fluxo-tickets.gif) |
| 4. Requisito com lacuna | pergunta ao solicitante, bloqueio parcial e Adendo | [tocar](../demo/fluxo-interativo.html?cenario=pergunta&autoplay=1) · [GIF](../demo/fluxo-pergunta.gif) |
| 5. Gate reprova | o quality gate roteia o achado e o loop volta, até 3 ciclos | [tocar](../demo/fluxo-interativo.html?cenario=reprovado&autoplay=1) · [GIF](../demo/fluxo-reprovado.gif) |
| 6. Refatoração larga | expand → migrate → contract, com regressão J | [tocar](../demo/fluxo-interativo.html?cenario=refatoracao&autoplay=1) · [GIF](../demo/fluxo-refatoracao.gif) |
| 7. Triagem e bug fix | quando não invocar a wiki, e quando o bug fix entra | [tocar](../demo/fluxo-interativo.html?cenario=triagem&autoplay=1) · [GIF](../demo/fluxo-triagem.gif) |
| 8. Wiki existente | retomar, v2, sobrescrever, wiki antiga sem `00` | [tocar](../demo/fluxo-interativo.html?cenario=retomada&autoplay=1) · [GIF](../demo/fluxo-retomada.gif) |
| 9. Host sem plugins | degradação declarada no `03`, nunca silenciosa | [tocar](../demo/fluxo-interativo.html?cenario=degradado&autoplay=1) · [GIF](../demo/fluxo-degradado.gif) |

:::note[Cenário ilustrativo]
O exemplo (cupom de desconto) é didático: os quadros seguem os `SKILL.md`, mas os números dentro
deles (RQ, CT, testes) não são medição. A fonte normativa continua sendo cada `SKILL.md` — veja
[as skills e o ciclo](../skills/) e a página de cada skill.
:::

## A ordem, em uma linha

**planejar** (`feature-wiki`, steps 0–6) → **especificar teste** (`feature-test-design`, step 7) →
**fatiar** (`feature-tickets`, step 8, só quando não cabe numa sessão) → **implementar** →
**revisar o diff** (step 9) → **reconciliar** (step 10) → **roteiro manual `08`**, se decidido →
**validar** (`feature-quality-gate`, step 11) e abrir o PR → **memorizar** (`requirement-to-rule`, step 12).
