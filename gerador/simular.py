"""Simula dois anos de pedidos de uma rede fictícia de supermercados e grava dados/pedidos.parquet e dados/itens.parquet.

Tudo aqui é inventado: rede, lojas, produtos, preços e clientes. A semente é fixa, então a base sai igual em toda execução.
A simulação anda por rodadas: na rodada k, todos os clientes ainda ativos fazem o seu k-ésimo pedido. O que acontece com o
pedido (falta de item, atraso, cancelamento) muda a chance de o cliente voltar, e é daí que sai a recompra.

Uso: python -X utf8 gerador/simular.py
"""
from datetime import date
from pathlib import Path

import duckdb
import numpy as np

from catalogo import CATEGORIAS, LOJAS, PRODUTOS

RAIZ = Path(__file__).resolve().parent.parent
INICIO = date(2024, 12, 2)  # segunda-feira
DIAS = 728  # 104 semanas inteiras, até domingo 29/11/2026: toda comparação fica com os mesmos dias da semana
AQUECIMENTO = 180  # dias simulados antes do início, para a base não começar vazia
PROMESSA_MIN = 120
HORAS = np.arange(8, 22)

rng = np.random.default_rng(20261129)
n_lojas, n_prod, total_dias = len(LOJAS), len(PRODUTOS), DIAS + AQUECIMENTO
dia_semana = (np.arange(total_dias) - AQUECIMENTO) % 7  # 0 = segunda

preco = np.array([p[2] for p in PRODUTOS])
categoria = np.array([list(CATEGORIAS).index(p[1]) for p in PRODUTOS])
procura = np.array([p[3] for p in PRODUTOS], dtype=float)
acumulada = np.cumsum(procura / procura.sum())
falta_categoria = np.array([CATEGORIAS[c] for c in CATEGORIAS])


def dia(ano: int, mes: int, d: int) -> int:
    return (date(ano, mes, d) - INICIO).days + AQUECIMENTO


DATAS_FORTES = [(ano, mes, 6, 8, 0.13) for ano in (2025, 2026) for mes in range(1, 13) if (ano, mes) != (2026, 12)]
DATAS_FORTES += [(2025, 11, 29, 10, 0.24), (2026, 11, 28, 10, 0.24), (2024, 12, 23, 9, 0.26), (2025, 12, 23, 9, 0.26)]


def disponibilidade() -> np.ndarray:
    """Estado de cada produto em cada loja por dia. A falta dura alguns dias: quem faltou ontem tende a faltar hoje."""
    falta = np.zeros((total_dias, n_lojas, n_prod), dtype=bool)
    fator_loja = np.array([l["falta"] for l in LOJAS])[:, None]
    base = falta_categoria[categoria][None, :] * fator_loja * rng.lognormal(0, 0.35, (n_lojas, n_prod))
    atual = rng.random((n_lojas, n_prod)) < base
    for t in range(total_dias):
        entrada = base * 0.42 * (1.35 if dia_semana[t] in (0, 6) else 0.9)
        for i, loja in enumerate(LOJAS):
            for inicio, fim, cat, vezes in loja.get("crises", []):
                if dia(*inicio) <= t <= dia(*fim):
                    alvo = slice(None) if cat is None else categoria == list(CATEGORIAS).index(cat)
                    entrada[i, alvo] *= vezes
        sorteio = rng.random((n_lojas, n_prod))
        atual = np.where(atual, sorteio > 0.42, sorteio < entrada)
        falta[t] = atual
    return falta


def aperto(loja: np.ndarray, quando: np.ndarray, hora: np.ndarray) -> np.ndarray:
    """Quanto a separação fica mais lenta: pico do fim da tarde, sábado e semana da Black Friday."""
    pico = 1 + 0.32 * np.exp(-((hora - 18.5) ** 2) / 5) + 0.20 * np.exp(-((hora - 11) ** 2) / 4)
    semana = np.array([1.08, 0.95, 0.95, 0.98, 1.10, 1.22, 1.05])[dia_semana[quando]]
    valor = pico * semana * np.array([l["lentidao"] for l in LOJAS])[loja]
    for ano in (2025, 2026):
        fim = dia(ano, 11, 30 if ano == 2025 else 29)
        valor = np.where((quando > fim - 7) & (quando <= fim), valor * 1.22, valor)
    for i, l in enumerate(LOJAS):
        for inicio, fim, vezes in l.get("equipe", []):
            valor = np.where((loja == i) & (quando >= dia(*inicio)) & (quando <= dia(*fim)), valor * vezes, valor)
    return valor


def puxar_para_data(t: np.ndarray) -> np.ndarray:
    """Adianta ou adia parte dos pedidos para as datas que concentram compra: pagamento, Black Friday e véspera de Natal."""
    for ano, mes, d, antes, parte in DATAS_FORTES:
        alvo = dia(ano, mes, d)
        perto = (t >= alvo - antes) & (t < alvo) & (rng.random(len(t)) < parte)
        t = np.where(perto, alvo - rng.integers(0, 3, len(t)), t)
    return t.clip(0, total_dias - 1)


def simular() -> tuple[dict, dict]:
    falta = disponibilidade()
    tamanho = np.array([l["clientes"] for l in LOJAS])
    loja_cli = np.repeat(np.arange(n_lojas), tamanho)
    n_cli = len(loja_cli)
    # um quinto da base já existia; o resto entra ao longo do período, cada vez mais rápido
    entrada = np.where(rng.random(n_cli) < 0.20, rng.integers(0, 40, n_cli), 40 + (total_dias - 40) * rng.beta(1.45, 1.0, n_cli)).astype(int).clip(0, total_dias - 1).astype(float)
    intervalo = np.clip(rng.gamma(2.6, 6.2, n_cli), 4, 60)
    cesta = np.clip(rng.lognormal(2.62, 0.38, n_cli), 4, 45)
    p_hora = np.exp(-((HORAS - 18) ** 2) / 9) + 0.75 * np.exp(-((HORAS - 10.5) ** 2) / 6) + 0.18
    p_hora = np.cumsum(p_hora / p_hora.sum())
    vai = np.arange(n_cli)
    quando = entrada.copy()
    pedidos, itens, proximo = [], [], 0
    while len(vai):
        n = len(vai)
        t = quando[vai].astype(int)
        # fim de semana concentra a compra: parte dos pedidos de terça e quarta anda para sexta ou sábado
        anda = np.isin(dia_semana[t], (1, 2)) & (rng.random(n) < 0.33) & (t + 3 < total_dias)
        t = np.where(anda, t + 3, t)
        t = puxar_para_data(t)
        loja = loja_cli[vai]
        hora = HORAS[np.searchsorted(p_hora, rng.random(n))]
        n_itens = np.clip(rng.poisson(cesta[vai]), 2, 60)
        ident = np.arange(proximo, proximo + n)
        proximo += n

        dono = np.repeat(np.arange(n), n_itens)
        prod = np.searchsorted(acumulada, rng.random(len(dono))).clip(0, n_prod - 1)
        chave = np.unique(dono.astype(np.int64) * n_prod + prod)  # o mesmo produto aparece uma vez por pedido
        dono, prod = chave // n_prod, chave % n_prod
        qtd = 1 + rng.binomial(3, 0.17, len(prod))
        mes = (t[dono] - AQUECIMENTO) / 30.4
        valor = np.round(preco[prod] * (1 + 0.0038 * mes) * qtd * rng.normal(1, 0.03, len(prod)), 2)
        faltou = falta[t[dono], loja[dono], prod]
        trocou = faltou & (rng.random(len(prod)) < 0.44)
        perdeu = faltou & ~trocou

        linhas = np.bincount(dono, minlength=n)
        n_perdeu = np.bincount(dono, weights=perdeu, minlength=n)
        lento = aperto(loja, t, hora)
        separacao = (9 + 1.45 * linhas) * lento * rng.lognormal(0, 0.24, n)
        rota = np.array([l["rota"] for l in LOJAS])[loja] * rng.lognormal(0, 0.30, n)
        total = separacao + 14 + rota
        atrasou = total > PROMESSA_MIN
        desistiu = rng.random(n) < np.array([l["desistencia"] for l in LOJAS])[loja]
        cancelou_atraso = ~desistiu & atrasou & (rng.random(n) < np.clip((total - PROMESSA_MIN) / 260, 0.04, 0.5))
        situacao = np.where(desistiu, 1, np.where(cancelou_atraso, 2, 0)).astype(np.int8)

        dentro = t >= AQUECIMENTO
        pedidos.append(dict(id_pedido=ident[dentro], id_cliente=vai[dentro], loja=loja[dentro].astype(np.int8), dia=(t[dentro] - AQUECIMENTO).astype(np.int16),
                            hora=hora[dentro].astype(np.int8), situacao=situacao[dentro], min_separacao=np.round(separacao[dentro], 1), min_total=np.round(total[dentro], 1)))
        fica = dentro[dono]
        itens.append(dict(id_pedido=ident[dono][fica], produto=prod[fica].astype(np.int16), quantidade=qtd[fica].astype(np.int8), valor=valor[fica],
                          faltou=faltou[fica], trocou=trocou[fica]))

        chance_sair = 0.030 + 0.016 * np.minimum(n_perdeu, 4) + 0.055 * (atrasou & (situacao == 0)) + 0.17 * (situacao == 2) + 0.04 * (situacao == 1)
        chance_sair = chance_sair + 0.20 * (quando[vai] == entrada[vai])  # a primeira compra é a que mais perde cliente
        volta = t + np.maximum(2, rng.gamma(3.0, intervalo[vai] / 3.0))
        segue = (rng.random(n) > chance_sair) & (volta < total_dias)
        quando[vai] = volta
        vai = vai[segue]
    juntar = lambda partes: {c: np.concatenate([p[c] for p in partes]) for c in partes[0]}
    return juntar(pedidos), juntar(itens)


if __name__ == "__main__":
    destino = RAIZ / "dados"
    destino.mkdir(exist_ok=True)
    pedidos, itens = simular()
    con = duckdb.connect()
    con.execute(f"copy (select * from pedidos order by id_pedido) to '{(destino / 'pedidos.parquet').as_posix()}' (format parquet)")
    con.execute(f"copy (select * from itens order by id_pedido, produto) to '{(destino / 'itens.parquet').as_posix()}' (format parquet)")
    print(f"{len(pedidos['id_pedido']):,} pedidos, {len(itens['id_pedido']):,} itens".replace(",", "."))
