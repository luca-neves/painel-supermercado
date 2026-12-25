"""Resume a base simulada no cubo que o painel lê e grava site/dados.js.

O navegador soma o cubo na hora do filtro. Por isso só entram contagens e somas, que podem ser somadas entre lojas e semanas;
toda taxa é calculada no painel, como razão de somas.

Uso: python -X utf8 gerador/montar.py
"""
import base64
import json
from datetime import timedelta
from pathlib import Path

import duckdb
import numpy as np

from catalogo import CATEGORIAS, LOJAS, PRODUTOS
from simular import DIAS, HORAS, INICIO, PROMESSA_MIN

RAIZ = Path(__file__).resolve().parent.parent
SEMANAS, N_LOJAS, N_PROD = DIAS // 7, len(LOJAS), len(PRODUTOS)
JANELA_VOLTA = 28
ATIVO = 90

con = duckdb.connect()
for tabela in ("pedidos", "itens"):
    con.execute(f"create view {tabela} as select * from '{(RAIZ / 'dados' / f'{tabela}.parquet').as_posix()}'")
con.execute(f"""create table p as
    with i as (select id_pedido, sum(valor) pedido, count(*) linhas, sum(faltou::int) faltas, sum(trocou::int) trocas,
                      sum(valor) filter (faltou and not trocou) perdido from itens group by 1)
    select p.*, dia // 7 semana, pedido, linhas, faltas, trocas, coalesce(perdido, 0) perdido, min_total > {PROMESSA_MIN} atrasou
    from pedidos p join i using (id_pedido)""")


def cubo(sql: str, formato: tuple, tipo: str) -> str:
    """Encaixa o resultado (índices..., valor) num vetor denso e devolve em base64."""
    linhas = con.execute(sql).fetchnumpy()
    colunas = list(linhas)
    valores = np.asarray(np.ma.filled(linhas[colunas[-1]], 0), dtype=float).round()
    vetor = np.zeros(formato)
    vetor[tuple(np.asarray(linhas[c]).astype(int) for c in colunas[:-1])] = valores
    limite = np.iinfo(tipo).max
    if vetor.max() > limite or vetor.min() < 0:
        raise SystemExit(f"valor {vetor.max():.0f} não cabe em {tipo}")
    return base64.b64encode(vetor.astype(tipo).tobytes()).decode()


# por loja e dia; valores em centavos para a soma não arredondar
DIARIO = {
    "pedidos": "count(*)",
    "entregues": "count(*) filter (situacao = 0)",
    "pedido": "sum(pedido) * 100",
    "ruptura": "sum(perdido) filter (situacao = 0) * 100",
    "cancelamento": "sum(pedido) filter (situacao = 1) * 100",
    "atraso": "sum(pedido) filter (situacao = 2) * 100",
    "cancelados": "count(*) filter (situacao = 1)",
    "cancelados_atraso": "count(*) filter (situacao = 2)",
    "no_prazo": "count(*) filter (situacao = 0 and not atrasou)",
    "min_separacao": "sum(min_separacao) filter (situacao <> 1)",
    "separados": "count(*) filter (situacao <> 1)",
    "linhas": "sum(linhas) filter (situacao = 0)",
    "faltas": "sum(faltas) filter (situacao = 0)",
    "trocas": "sum(trocas) filter (situacao = 0)",
}
diario = {nome: cubo(f"select loja, dia, {conta} from p group by 1, 2", (N_LOJAS, DIAS), "uint32") for nome, conta in DIARIO.items()}

faixas = (N_LOJAS, SEMANAS, 7, len(HORAS))
por_hora = {nome: cubo(f"select loja, semana, dia % 7, hora - {HORAS[0]}, count(*) filter ({filtro}) from p group by 1, 2, 3, 4", faixas, "uint8")
            for nome, filtro in {"separados": "situacao <> 1", "fora_prazo": "situacao <> 1 and atrasou"}.items()}

PRODUTO = {"venda": ("sum(valor) filter (not faltou or trocou)", "uint16"), "linhas": ("count(*)", "uint16"),
           "faltas": ("count(*) filter (faltou)", "uint16"), "perda": ("sum(valor) filter (faltou and not trocou)", "uint16")}
por_produto = {nome: cubo(f"select loja, dia // 7, produto, {conta} from itens join pedidos using (id_pedido) where situacao = 0 group by 1, 2, 3",
                          (N_LOJAS, SEMANAS, N_PROD), tipo) for nome, (conta, tipo) in PRODUTO.items()}

# retrato da base no fim de cada semana: cada cliente conta uma vez, quem compra muito não pesa mais
con.execute(f"""create table foto as
    select f.semana, c.loja, c.id_cliente, max(c.dia) filter (c.dia <= f.fim) ultima,
           count(*) filter (c.dia > f.fim and c.dia <= f.fim + {JANELA_VOLTA}) depois
    from (select range semana, range * 7 + 6 fim from range({SEMANAS})) f join pedidos c on c.dia between f.fim - {ATIVO - 1} and f.fim + {JANELA_VOLTA}
    where c.situacao = 0 group by all""")
fotos = {nome: cubo(f"select loja, semana, count(*) filter ({filtro}) from foto where ultima is not null group by 1, 2", (N_LOJAS, SEMANAS), "uint16")
         for nome, filtro in {"ativos": "true", "voltaram": "depois > 0"}.items()}

# o que aconteceu no pedido e se o cliente comprou de novo em 28 dias
con.execute(f"""create table experiencia as
    select loja, semana, case when situacao = 2 then 3 when situacao = 1 then 4 when atrasou then 2 when faltas > trocas then 1 else 0 end tipo,
           coalesce(lead(dia) over (partition by id_cliente order by dia, id_pedido) - dia <= {JANELA_VOLTA}, false) voltou
    from p""")
experiencia = {nome: cubo(f"select loja, semana, tipo, count(*) filter ({filtro}) from experiencia group by 1, 2, 3", (N_LOJAS, SEMANAS, 5), "uint16")
               for nome, filtro in {"pedidos": "true", "voltaram": "voltou"}.items()}

# safra: mês da primeira compra; a base que já comprava no aquecimento fica de fora
con.execute(f"""create table mes as select id_cliente, loja, datediff('month', date '{INICIO:%Y-%m}-01', date '{INICIO}' + dia::int) mes, min(dia) dia
    from pedidos where situacao = 0 group by 1, 2, 3""")
con.execute(f"create table novos as select id_cliente, min(mes) safra from mes group by 1 having min(dia) >= 60")
safras = cubo("select loja, safra, mes - safra, count(*) from mes join novos using (id_cliente) group by 1, 2, 3", (N_LOJAS, 24, 24), "uint16")

saida = {
    "inicio": INICIO.isoformat(), "fim": (INICIO + timedelta(days=DIAS - 1)).isoformat(), "dias": DIAS, "semanas": SEMANAS,
    "horas": [int(h) for h in HORAS], "promessa": PROMESSA_MIN, "janela_volta": JANELA_VOLTA, "ativo": ATIVO,
    "lojas": [l["nome"] for l in LOJAS], "categorias": list(CATEGORIAS), "produtos": [[n, list(CATEGORIAS).index(c)] for n, c, _, _ in PRODUTOS],
    "diario": diario, "hora": por_hora, "produto": por_produto, "fotos": fotos, "experiencia": experiencia, "safras": safras,
}
destino = RAIZ / "site" / "dados.js"
destino.write_text("window.DADOS=" + json.dumps(saida, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print(f"{destino.name}: {destino.stat().st_size / 1e6:.1f} MB")
