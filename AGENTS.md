# painel-supermercado
Painel web de e-commerce de supermercado com dados simulados. Pergunta: quanto do pedido não virou venda, por quê, e em qual loja agir primeiro. Nada de dado, código, marca ou layout de empresa real aqui.

- Ordem: `gerador/simular.py` → `gerador/montar.py` → `testes/conferir.py --sabotar` e `testes/interacao.py`. Mudou o simulador: refaça os números e as imagens do README (`testes/capturar.py <pasta>`).
- Contas só em `site/calculo.js`; `app.js` desenha e `graficos.js` devolve SVG. Valores diários em centavos, valores por produto em reais.
- Período é sempre semana inteira (segunda a domingo). Recompra usa até a semana 99, a última com os 28 dias fechados.
- `site/dados.js` é gerado e vai para o repositório, porque a página abre sem servidor; `dados/` não vai.
- Cor: roxo = falta, mostarda = cancelamento, azul = atraso, em toda tela. Verde é a venda. Texto nunca usa cor de série.
- Texto de célula de mapa de calor escolhe claro ou escuro pelo contraste calculado (`pintar`).
- Sem pyarrow: parquet é gravado e lido pelo DuckDB.

## Stack
HTML, CSS e JavaScript sem biblioteca: abre com dois cliques e no GitHub Pages, sem manutenção de dependência. Python com numpy na simulação e DuckDB nas somas. Descartados: Power BI e Databricks (já são os outros dois projetos), React e biblioteca de gráfico (seis formas simples não pagam o peso).
