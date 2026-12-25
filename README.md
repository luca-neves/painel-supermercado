# Painel de e-commerce de supermercado

Quanto do que o cliente pediu não virou venda, por qual motivo, e em qual loja agir primeiro?

**[Abrir o painel](https://luca-neves.github.io/painel-supermercado/)** · 12 lojas, 104 semanas, 418.772 pedidos. A rede, as lojas, os produtos e os clientes são inventados: os dados saem de um simulador que está neste repositório.

![Resumo](docs/img/resumo.png)

## O que dá para responder
| Tela | Pergunta |
|---|---|
| Resumo | Quanto se perdeu por falta de item, cancelamento e atraso, qual loja perde mais que as outras e o que mudou |
| Vendas | Por que a venda subiu ou caiu: pedidos, valor do pedido ou perda |
| Falta de item | Em qual loja e categoria falta produto, e quais produtos custaram mais venda |
| Separação e prazo | Em que dia e hora o pedido estoura os 120 minutos prometidos |
| Produtos | Curva ABC com a falta de cada produto ao lado |
| Recompra | Quantos clientes voltam em 28 dias, e quanto um pedido com problema muda isso |

Loja e período valem para todas as telas e ficam no endereço da página: o link copiado abre a mesma visão.

## Como os números são feitos
- **Pedido = entregue + falta de item + cancelamento + atraso.** As quatro partes somam o valor pedido, sempre.
- **Período só com semanas inteiras.** A comparação é com as semanas imediatamente anteriores, então cada dia da semana aparece o mesmo número de vezes dos dois lados.
- **Acima da mediana:** o que a loja perde além do que perderia com a taxa da loja do meio. Põe loja grande e pequena na mesma régua, em reais.
- **Recompra com janela fechada.** Só entram semanas que já completaram os 28 dias. Na tabela de safras, o mês em andamento sai listrado.
- **Item trocado por similar conta como venda.** Falta sem troca conta como perda.

![Falta de item](docs/img/falta.png)
![Separação e prazo](docs/img/prazo.png)
![Recompra](docs/img/recompra.png)

## Como funciona
```
gerador/simular.py → pedidos e itens (parquet) → gerador/montar.py → site/dados.js → página
```
- `gerador/simular.py`: simula cliente a cliente, com semente fixa. Cada loja recebe um problema de propósito (uma falta produto, outra cancela, outra atrasa) para o painel ter o que encontrar.
- `gerador/montar.py`: soma os 5,5 milhões de itens em um arquivo de 2,7 MB.
- `site/`: HTML, CSS e JavaScript sem biblioteca nem servidor. O navegador soma o recorte pedido na hora.

## Rodar
Só ver: abra `site/index.html`. Refazer os dados pede Python com `duckdb` e `numpy`:
```
python -X utf8 gerador/simular.py
python -X utf8 gerador/montar.py
```

## Testes
```
python -X utf8 testes/conferir.py --sabotar    # refaz as contas em SQL e compara com as da página
python -X utf8 testes/interacao.py             # clica na página, no tamanho de PC e de celular
```
O primeiro compara 19 contas em 6 recortes e depois estraga os dados de seis jeitos, exigindo que cada erro seja pego. Pede Node; o segundo pede `playwright` e o Chrome.

## Limites
- Os dados são simulados: as taxas servem para mostrar o painel, não como referência do setor.
- Não há margem nem custo de separação e entrega. A perda está em venda, não em lucro.

Fonte tipográfica: Archivo, licença SIL OFL (`site/fontes/LICENSE-archivo.txt`). Código sob licença MIT.
