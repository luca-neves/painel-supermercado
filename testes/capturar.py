"""Captura as seis telas em PC e celular. Uso: python -X utf8 testes/capturar.py <pasta de saída> [hash extra]"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
saida = Path(sys.argv[1]); saida.mkdir(parents=True, exist_ok=True)
extra = sys.argv[2] if len(sys.argv) > 2 else ""
with sync_playwright() as p:
    nav = p.chromium.launch(channel="chrome")
    for nome, w, h in (("pc", 1707, 930), ("cel", 390, 844)):
        pag = nav.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce")
        pag.on("pageerror", lambda e: print("ERRO", e))
        for aba in ("resumo", "vendas", "falta", "prazo", "produtos", "recompra"):
            pag.goto(f"{(RAIZ / 'site' / 'index.html').as_uri()}#aba={aba}{extra}")
            pag.wait_for_timeout(250)
            sobra = pag.evaluate("document.documentElement.scrollWidth - innerWidth")
            if sobra > 0:
                print(f"{nome} {aba}: página {sobra}px mais larga que a tela")
            pag.screenshot(path=saida / f"{nome}-{aba}.png", full_page=True)
    nav.close()
print("capturas prontas")
