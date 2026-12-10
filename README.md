# Compra Clara

App de celular para registrar a compra no supermercado e saber o total **antes** do caixa.

- **Total previsto ao vivo**, com orçamento e alerta.
- **Código de barras**: produto já conhecido entra direto com o último preço.
- **Foto da etiqueta**: leitura de texto feita no próprio celular (Tesseract.js) e regras que entendem
  preço unitário, "leve 3 por R$ 25", "leve 3 pague 2", "a partir de 3 un" e preço por kg.
- **Comparações**: gráfico de 6 meses, gastos por categoria mês a mês e variação de preço por produto.
- Sem IA e sem servidor: os dados ficam só no celular (`localStorage`). Há botão para salvar/restaurar uma cópia.

## Como instalar

Abra o link do GitHub Pages no celular e use **Adicionar à tela inicial** (Chrome no Android ou Safari no iPhone).

## Desenvolvimento

Arquivos estáticos, sem build. Para testar localmente: `python3 -m http.server` e abra `http://localhost:8000`.
Testes automáticos (promoções, preços, leitura de etiqueta, comparações, backup e agenda): `npm test`.
Eles também rodam no GitHub a cada envio de código (aba Actions).

Política de privacidade: [privacidade.html](privacidade.html).

Bibliotecas incluídas em `vendor/`: tesseract.js 7, tesseract.js-core, dados `por`, barcode-detector 3 / zxing-wasm.

Fontes incluídas em `fonts/` (licença SIL Open Font License, textos em `fonts/OFL-*.txt`): Big Shoulders Display e Public Sans.

Localização dos mercados próximos: dados do [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass API.
