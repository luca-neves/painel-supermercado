"""Confere o painel por um caminho independente: refaz as contas em SQL direto nos pedidos simulados e compara com o calculo.js da página.

Uso: python -X utf8 testes/conferir.py             (saída 0 = tudo igual)
     python -X utf8 testes/conferir.py --sabotar   estraga o cubo e exige que cada erro seja pego
"""
import json
import subprocess
import sys
from pathlib import Path

import duckdb

RAIZ = Path(__file__).resolve().parent.parent
con = duckdb.connect()
for t in ("pedidos", "itens"):
    con.execute(f"create view {t} as select * from '{(RAIZ / 'dados' / f'{t}.parquet').as_posix()}'")
sys.path.insert(0, str(RAIZ / "gerador"))
from catalogo import PRODUTOS  # noqa: E402

con.execute("create table nomes as select unnest(?) nome, unnest(range(?)) produto", [[p[0] for p in PRODUTOS], len(PRODUTOS)])


def painel(sabotagem: str = "") -> dict:
    return json.loads(subprocess.run(["node", str(RAIZ / "testes" / "contas.js"), sabotagem], check=True, capture_output=True, encoding="utf-8").stdout)


def sql(loja: int, w0: int, w1: int) -> dict:
    onde = f"dia >= {w0 * 7} and dia < {w1 * 7}" + (f" and loja = {loja}" if loja >= 0 else "")
    um = lambda consulta: con.execute(consulta).fetchone()
    pedidos, prazo, sep, fora, separados = um(f"""select count(*), sum((situacao = 0 and min_total <= 120)::int) / sum((situacao = 0)::int), avg(min_separacao) filter (situacao != 1),
        count(*) filter (situacao != 1 and min_total > 120), count(*) filter (situacao != 1) from pedidos where {onde}""")
    pedido, venda, rup, canc, atr, faltas, linhas, trocas = um(f"""select sum(valor), sum(valor) filter (situacao = 0 and (not faltou or trocou)), sum(valor) filter (situacao = 0 and faltou and not trocou),
        sum(valor) filter (situacao = 1), sum(valor) filter (situacao = 2), count(*) filter (situacao = 0 and faltou), count(*) filter (situacao = 0), count(*) filter (situacao = 0 and trocou)
        from itens join pedidos using (id_pedido) where {onde}""")
    entregues = um(f"select count(*) from pedidos where situacao = 0 and {onde}")[0]
    primeiro = um(f"""select nome from itens join pedidos using (id_pedido) join nomes using (produto) where situacao = 0 and (not faltou or trocou) and {onde}
        group by nome order by sum(valor) desc limit 1""")[0]
    fecha = min(w1, 100)
    volta = f"""select avg((exists (select 1 from pedidos q where q.id_cliente = p.id_cliente and (q.dia, q.id_pedido) > (p.dia, p.id_pedido) and q.dia <= p.dia + 28))::int) from pedidos p
        where situacao = 0 and dia >= {w0 * 7} and dia < {fecha * 7} {f'and loja = {loja}' if loja >= 0 else ''} and"""
    sem = um(volta + " min_total <= 120 and not exists (select 1 from itens i where i.id_pedido = p.id_pedido and faltou and not trocou)")[0]
    com = um(volta + " min_total > 120")[0]
    fim = fecha * 7 - 1
    base = f"select distinct id_cliente from pedidos where situacao = 0 and dia between {fim - 89} and {fim}" + (f" and loja = {loja}" if loja >= 0 else "")
    ativos, voltaram = um(f"select count(*), count(*) filter (id_cliente in (select id_cliente from pedidos where situacao = 0 and dia between {fim + 1} and {fim + 28})) from ({base})")
    return dict(pedidos=pedidos, pedido=pedido, venda=venda, ruptura=rup, cancelamento=canc or 0, atraso=atr or 0, ticket=venda / entregues, tx_prazo=prazo, tx_falta=faltas / linhas, tx_troca=trocas / faltas,
                separacao=sep, fora_grade=fora, separados_grade=separados, faltas_produto=faltas, primeiro=primeiro, volta_sem_problema=sem, volta_atraso=com, foto_ativos=ativos, foto_voltaram=voltaram)


def comparar(p: dict, certo: dict) -> list[str]:
    erros = []
    for recorte, conta in certo.items():
        for campo, valor in conta.items():
            achado = p[recorte][campo]
            # a minutagem é somada por dia em número inteiro; as demais contas são exatas a menos de um centavo por dia somado
            igual = achado == valor if valor is None or achado is None or isinstance(valor, (str, int)) else abs(achado - valor) <= max(1e-3, abs(valor) * (2e-4 if campo == "separacao" else 2e-6))
            if not igual:
                erros.append(f"{recorte} {campo}: painel {achado}, SQL {valor}")
        s = p[recorte]
        if abs(s["venda"] + s["ruptura"] + s["cancelamento"] + s["atraso"] - s["pedido"]) > 0.01:
            erros.append(f"{recorte}: as partes não somam o pedido")
    if abs(p["mudanca"]["soma"] - p["mudanca"]["diferenca"]) > 1:
        erros.append("as parcelas da mudança não somam a diferença da venda")
    safra = con.execute("""with m as (select id_cliente, datediff('month', date '2024-12-01', date '2024-12-02' + dia::int) mes, dia from pedidos where situacao = 0),
        n as (select id_cliente, min(mes) safra from m group by 1 having min(dia) >= 60)
        select count(distinct id_cliente) from m join n using (id_cliente) where safra = 14 group by mes order by mes limit 5""").fetchall()
    if [x[0] for x in safra] != p["safra"]:
        erros.append(f"safra: painel {p['safra']}, SQL {safra}")
    return erros


SABOTAGENS = {
    "um pedido a mais num dia": "const b=Buffer.from(DADOS.diario.pedidos,'base64');b.writeUInt32LE(b.readUInt32LE(2900)+1,2900);DADOS.diario.pedidos=b.toString('base64')",
    "perda por falta contada como atraso": "[DADOS.diario.ruptura,DADOS.diario.atraso]=[DADOS.diario.atraso,DADOS.diario.ruptura]",
    "grade deslocada uma hora": "const b=Buffer.from(DADOS.hora.fora_prazo,'base64');DADOS.hora.fora_prazo=Buffer.concat([b.subarray(1),b.subarray(0,1)]).toString('base64')",
    "produtos fora de ordem": "DADOS.produtos.reverse()",
    "retrato da base de outra semana": "const b=Buffer.from(DADOS.fotos.ativos,'base64');DADOS.fotos.ativos=Buffer.concat([b.subarray(2),b.subarray(0,2)]).toString('base64')",
    "safra atrasada um mês": "const b=Buffer.from(DADOS.safras,'base64');DADOS.safras=Buffer.concat([b.subarray(48),b.subarray(0,48)]).toString('base64')",
}

if __name__ == "__main__":
    atual = painel()
    certo = {k: sql(*map(int, k.split(","))) for k in atual if "," in k}
    erros = comparar(atual, certo)
    print("\n".join(erros) or f"{len(certo)} recortes × {len(next(iter(certo.values())))} contas: painel e SQL iguais.")
    ok = not erros
    if "--sabotar" in sys.argv:
        for nome, codigo in SABOTAGENS.items():
            pego = bool(comparar(painel(codigo), certo))
            ok &= pego
            print("pego   " if pego else "ESCAPOU", nome)
    sys.exit(0 if ok else 1)
