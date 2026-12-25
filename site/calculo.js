/* Contas do painel, sem nada de tela: o teste roda este arquivo no Node.
   Toda taxa é razão de somas no recorte pedido. Nunca média de taxas. */
(function (raiz) {
  "use strict";
  const TIPOS = { uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array };

  function decodificar(texto, tipo) {
    const cru = atob(texto), bytes = new Uint8Array(cru.length);
    for (let i = 0; i < cru.length; i++) bytes[i] = cru.charCodeAt(i);
    return new TIPOS[tipo](bytes.buffer);
  }

  function criar(D) {
    const nL = D.lojas.length, nS = D.semanas, nD = D.dias, nP = D.produtos.length, nH = D.horas.length, nC = D.categorias.length;
    const abrir = (grupo, tipo) => Object.fromEntries(Object.entries(D[grupo]).map(([k, v]) => [k, decodificar(v, tipo)]));
    const diario = abrir("diario", "uint32"), hora = abrir("hora", "uint8"), produto = abrir("produto", "uint16");
    const fotos = abrir("fotos", "uint16"), experiencia = abrir("experiencia", "uint16"), safras = decodificar(D.safras, "uint16");
    const campos = Object.keys(diario);
    const lojas = (l) => (l < 0 ? D.lojas.map((_, i) => i) : [l]);
    const razao = (a, b) => (b ? a / b : null);

    function derivar(s) {
      s.perda = s.ruptura + s.cancelamento + s.atraso;
      s.venda = s.pedido - s.perda;
      s.ticket = razao(s.venda, s.entregues);
      s.tx_perda = razao(s.perda, s.pedido);
      s.tx_ruptura = razao(s.ruptura, s.pedido);
      s.tx_cancelamento = razao(s.cancelamento, s.pedido);
      s.tx_atraso = razao(s.atraso, s.pedido);
      s.tx_falta = razao(s.faltas, s.linhas);
      s.tx_troca = razao(s.trocas, s.faltas);
      s.tx_prazo = razao(s.no_prazo, s.entregues);
      s.separacao = razao(s.min_separacao, s.separados);
      s.itens = razao(s.linhas, s.entregues);
      return s;
    }
    /* dias [d0, d1) */
    function somarDias(l, d0, d1) {
      const s = {};
      for (const c of campos) {
        let t = 0;
        for (const i of lojas(l)) for (let d = d0; d < d1; d++) t += diario[c][i * nD + d];
        s[c] = t;
      }
      return derivar(s);
    }
    const semanas = (l, w0, w1) => (w0 < 0 || w1 > nS ? null : somarDias(l, w0 * 7, w1 * 7));

    /* venda = pedidos × valor médio do pedido − perdas. A ordem é fixa: volume pelo valor antigo, valor pelo volume novo. */
    function porQueMudou(a, b) {
      const va = a.pedido / a.pedidos, vb = b.pedido / b.pedidos;
      return [
        ["Mais ou menos pedidos", (b.pedidos - a.pedidos) * va], ["Valor médio do pedido", (vb - va) * b.pedidos],
        ["Falta de item", a.ruptura - b.ruptura], ["Cancelamento", a.cancelamento - b.cancelamento], ["Atraso", a.atraso - b.atraso],
      ];
    }
    function mediana(v) {
      const o = v.filter((x) => x !== null).sort((x, y) => x - y), m = o.length >> 1;
      return o.length ? (o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2) : null;
    }
    /* quanto a loja perde além do que perderia com a taxa da loja do meio */
    function ranking(w0, w1) {
      const n = w1 - w0;
      const linhas = D.lojas.map((nome, i) => ({ i, nome, atual: semanas(i, w0, w1), antes: semanas(i, w0 - n, w0) }));
      const meio = mediana(linhas.map((x) => x.atual.tx_perda));
      for (const x of linhas) {
        x.excesso = (x.atual.tx_perda - meio) * x.atual.pedido;
        x.causa = ["ruptura", "cancelamento", "atraso"].reduce((m, c) => (x.atual[c] > x.atual[m] ? c : m), "ruptura");
      }
      return { linhas: linhas.sort((x, y) => y.excesso - x.excesso), mediana: meio };
    }
    function movimentos(w0, w1) {
      const n = w1 - w0;
      if (w0 - n < 0) return [];
      const lista = [];
      D.lojas.forEach((nome, i) => {
        const a = semanas(i, w0 - n, w0), b = semanas(i, w0, w1);
        for (const c of ["ruptura", "cancelamento", "atraso"]) lista.push({ i, nome, causa: c, antes: a[c], agora: b[c], dif: b[c] - a[c], txAntes: a["tx_" + c], txAgora: b["tx_" + c] });
      });
      return lista.sort((x, y) => Math.abs(y.dif) - Math.abs(x.dif));
    }
    function grade(l, w0, w1) {
      const g = Array.from({ length: 7 }, () => Array.from({ length: nH }, () => ({ separados: 0, fora: 0 })));
      for (const i of lojas(l)) for (let w = w0; w < w1; w++) for (let s = 0; s < 7; s++) for (let h = 0; h < nH; h++) {
        const k = ((i * nS + w) * 7 + s) * nH + h;
        g[s][h].separados += hora.separados[k];
        g[s][h].fora += hora.fora_prazo[k];
      }
      return g;
    }
    function produtos(l, w0, w1) {
      const linhas = D.produtos.map(([nome, c], p) => ({ p, nome, categoria: c, venda: 0, linhas: 0, faltas: 0, perda: 0 }));
      for (const i of lojas(l)) for (let w = w0; w < w1; w++) {
        const b = (i * nS + w) * nP;
        for (let p = 0; p < nP; p++) for (const c of ["venda", "linhas", "faltas", "perda"]) linhas[p][c] += produto[c][b + p];
      }
      const total = linhas.reduce((t, x) => t + x.venda, 0);
      linhas.sort((x, y) => y.venda - x.venda);
      let ac = 0;
      linhas.forEach((x, k) => {
        x.posicao = k + 1;
        x.classe = ac < 0.8 * total ? "A" : ac < 0.95 * total ? "B" : "C";
        ac += x.venda;
        x.parte = razao(x.venda, total);
        x.acumulado = razao(ac, total);
        x.tx_falta = razao(x.faltas, x.linhas);
      });
      return linhas;
    }
    function categoriaLoja(w0, w1) {
      const m = D.lojas.map(() => D.categorias.map(() => ({ linhas: 0, faltas: 0, perda: 0 })));
      for (let i = 0; i < nL; i++) for (let w = w0; w < w1; w++) for (let p = 0; p < nP; p++) {
        const k = (i * nS + w) * nP + p, x = m[i][D.produtos[p][1]];
        x.linhas += produto.linhas[k]; x.faltas += produto.faltas[k]; x.perda += produto.perda[k];
      }
      return m;
    }
    /* última semana com os 28 dias seguintes já completos */
    const ultimaFechada = Math.floor((nD - D.janela_volta) / 7) - 1;
    function foto(l, w) {
      if (w < 0 || w > ultimaFechada) return null;
      let a = 0, v = 0;
      for (const i of lojas(l)) { a += fotos.ativos[i * nS + w]; v += fotos.voltaram[i * nS + w]; }
      return { semana: w, ativos: a, voltaram: v, taxa: razao(v, a) };
    }
    function porExperiencia(l, w0, w1) {
      const nomes = ["Sem problema", "Faltou item", "Chegou atrasado", "Cancelado por atraso", "Cancelado antes"];
      return nomes.map((nome, t) => {
        let n = 0, v = 0;
        for (const i of lojas(l)) for (let w = w0; w < w1; w++) { const k = (i * nS + w) * 5 + t; n += experiencia.pedidos[k]; v += experiencia.voltaram[k]; }
        return { nome, pedidos: n, voltaram: v, taxa: razao(v, n) };
      });
    }
    function tabelaSafras(l) {
      return Array.from({ length: 24 }, (_, s) => Array.from({ length: 24 - s }, (_, k) => lojas(l).reduce((t, i) => t + safras[(i * 24 + s) * 24 + k], 0)));
    }
    return { D, nL, nS, nD, nP, nH, nC, somarDias, semanas, porQueMudou, ranking, movimentos, grade, produtos, categoriaLoja, foto, ultimaFechada, porExperiencia, tabelaSafras, mediana, razao };
  }
  raiz.Calculo = { criar };
})(typeof window === "undefined" ? globalThis : window);
