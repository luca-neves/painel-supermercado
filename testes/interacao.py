"""Clica no painel como uma pessoa e confere que a tela responde e que o mesmo número bate entre as abas.

Uso: python -X utf8 testes/interacao.py            (saída 0 = tudo certo)
     python -X utf8 testes/interacao.py --sabotar  altera um número só numa aba e exige que o teste falhe
"""
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

PAGINA = (Path(__file__).resolve().parent.parent / "site" / "index.html").as_uri()
falhas: list[str] = []


def exigir(certo: bool, texto: str) -> None:
    if not certo:
        falhas.append(texto)


def percorrer(pag, sabotar: bool) -> None:
    texto = lambda s: pag.locator(s).first.inner_text()
    numero = lambda s: int(re.sub(r"\D", "", texto(s)))
    aba = lambda nome: pag.locator(".abas a", has_text=nome).click()
    pag.goto(PAGINA)
    for loja, periodo in (("-1", "4 semanas"), ("2", "13 semanas"), ("7", "Semana")):
        pag.locator("#loja").select_option(loja)
        pag.locator(".filtros [data-n]", has_text=re.compile(f"^{periodo}$")).click()
        aba("Resumo")
        venda, prazo = numero("[data-n=venda]"), texto("[data-n=tx_prazo]")
        falta = pag.locator("#caminho .partes b").first.text_content()
        aba("Vendas")
        if sabotar:
            pag.evaluate("document.querySelector('[data-n=venda]').textContent = 'R$ 1'")
        exigir(numero("[data-n=venda]") == venda, f"{loja}/{periodo}: venda difere entre Resumo e Vendas")
        linhas = pag.locator("tr[data-loja]") if loja == "-1" else pag.locator("tr.escolhida")
        soma = sum(int(re.sub(r"\D", "", linhas.nth(i).locator("td").nth(1).inner_text())) for i in range(linhas.count()))
        exigir(abs(soma - venda) <= 12, f"{loja}/{periodo}: lojas somam {soma}, venda é {venda}")
        aba("Falta de item")
        exigir(texto("[data-n=ruptura]") == falta, f"{loja}/{periodo}: perda por falta difere entre Resumo e Falta de item")
        aba("Separação e prazo")
        exigir(texto("[data-n=prazo]") == prazo, f"{loja}/{periodo}: prazo difere entre Resumo e Separação")
    # o link guarda a visão
    endereco = pag.url
    antes = texto("[data-n=prazo]")
    pag.reload()
    exigir(pag.url == endereco and texto("[data-n=prazo]") == antes, "recarregar perdeu os filtros")
    aba("Resumo")
    pag.locator("#limpar").click()
    exigir(pag.locator("#loja").input_value() == "-1", "Limpar não voltou para todas as lojas")
    # clicar na loja filtra; clicar de novo solta
    pag.locator("tr[data-loja] .elo", has_text="Lagoa Nova").click()
    exigir(pag.locator("tr.escolhida").inner_text().startswith("Lagoa Nova"), "clicar na loja não filtrou")
    pag.locator("tr.escolhida .elo").click()
    exigir(pag.locator("tr.escolhida").count() == 0, "clicar de novo não soltou a loja")
    # ordenação e setas do período
    pag.locator("[data-ordem='loja:nome']").click()  # a coluna Loja existe no PC e no celular
    nomes = pag.locator("tr[data-loja] .elo").all_inner_texts()
    exigir(nomes[0] == "Alto da Colina" and nomes[-1] == "Vila Serena", f"a coluna Loja não ordenou: {nomes}")
    periodo = texto("#janela")
    pag.locator("#volta").click()
    exigir("05/10/2026 a 01/11/2026" in texto("#janela"), "a seta não voltou um período")
    pag.locator("#avanca").click()
    exigir(texto("#janela") == periodo and pag.locator("#avanca").is_disabled(), "a seta não avançou até o fim")
    # sem período anterior
    pag.locator(".filtros [data-n='52']").click()
    pag.locator("#volta").click()
    exigir("sem período anterior" in texto("#janela") and pag.locator("#volta").is_disabled(), "o primeiro ano deveria avisar que não há comparação")
    exigir("NaN" not in pag.locator("#tela").inner_text(), "NaN na tela sem período anterior")
    # busca com e sem resultado, dica
    aba("Produtos")
    pag.locator("#busca").fill("arroz")
    exigir(pag.locator("#tabela-produtos tbody tr").count() == 1, "buscar arroz deveria achar um produto")
    pag.locator("#busca").fill("zzz")
    exigir("Nenhum produto" in texto("#tabela-produtos tbody"), "busca vazia sem aviso")
    pag.locator("svg [data-dica]").nth(5).hover()
    exigir(pag.locator("#dica").is_visible(), "a dica não apareceu")


with sync_playwright() as p:
    nav = p.chromium.launch(channel="chrome")
    for largura, altura in ((1707, 930), (390, 844)):
        pag = nav.new_page(viewport={"width": largura, "height": altura}, reduced_motion="reduce")
        pag.set_default_timeout(5000)
        pag.on("pageerror", lambda e: falhas.append(f"erro de JavaScript: {e}"))
        percorrer(pag, "--sabotar" in sys.argv)
    nav.close()

print("\n".join(falhas) or "Interação certa no PC e no celular.")
if "--sabotar" in sys.argv:
    print("pego" if falhas else "ESCAPOU")
sys.exit(bool(falhas) != ("--sabotar" in sys.argv))
