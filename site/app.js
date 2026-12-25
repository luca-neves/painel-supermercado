/* Telas e filtros. O estado mora no endereço (#aba&loja&periodo&recuo): o link copiado abre a mesma visão. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const C = Calculo.criar(window.DADOS), G = Graficos, D = C.D, { esc, dica } = G;
  const COR = { ruptura: "#8a3b6b", cancelamento: "#c08016", atraso: "#1b7faf", folha: "#1e7f52", antes: "#98a39c" };
  const NOME = { ruptura: "Falta de item", cancelamento: "Cancelamento", atraso: "Atraso" };
  const CAUSAS = ["ruptura", "cancelamento", "atraso"];
  const ABAS = [["resumo", "Resumo"], ["vendas", "Vendas"], ["falta", "Falta de item"], ["prazo", "Separação e prazo"], ["produtos", "Produtos"], ["recompra", "Recompra"]];
  const PERIODOS = [[1, "Semana"], [4, "4 semanas"], [13, "13 semanas"], [52, "52 semanas"]];
  const DIAS_SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"], MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  const nf = (c) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
  const n0 = nf(0), n1 = nf(1), n2 = nf(2);
  const num = (v) => (v === null ? "—" : n0.format(v));
  const real = (cent) => (cent === null ? "—" : (cent < 0 && Math.round(cent / 100) !== 0 ? "−" : "") + "R$ " + n0.format(Math.abs(cent) / 100));
  const realSinal = (cent) => (cent > 0 ? "+" : "") + real(cent);
  const eixoReal = (cent) => (Math.abs(cent) >= 1e8 ? n1.format(cent / 1e8).replace(",0", "") + " mi" : Math.abs(cent) >= 1e5 ? n0.format(cent / 1e5) + " mil" : n0.format(cent / 100));
  const pct = (v) => (v === null ? "—" : n1.format(v * 100) + "%");
  const pct0 = (v) => n0.format(v * 100) + "%";
  const data = (d) => { const x = new Date(D.inicio + "T12:00:00"); x.setDate(x.getDate() + d); return x; };
  const dm = (d) => { const x = data(d); return String(x.getDate()).padStart(2, "0") + "/" + String(x.getMonth() + 1).padStart(2, "0"); };
  const dma = (d) => dm(d) + "/" + data(d).getFullYear();

  const estado = { aba: "resumo", loja: -1, n: 4, recuo: 0, ordem: { col: "excesso", desc: true }, ordemP: { col: "venda", desc: true }, busca: "", classe: "" };
  function lerEndereco() {
    const q = new URLSearchParams(location.hash.slice(1));
    estado.aba = ABAS.some(([k]) => k === q.get("aba")) ? q.get("aba") : "resumo";
    const l = parseInt(q.get("loja"), 10);
    estado.loja = l >= 1 && l <= C.nL ? l - 1 : -1;
    const n = parseInt(q.get("semanas"), 10);
    estado.n = PERIODOS.some(([k]) => k === n) ? n : 4;
    const r = parseInt(q.get("recuo"), 10);
    estado.recuo = r > 0 && (r + 1) * estado.n <= C.nS ? r : 0;
  }
  function endereco(troca = {}) {
    const e = { ...estado, ...troca }, q = new URLSearchParams({ aba: e.aba });
    if (e.loja >= 0) q.set("loja", e.loja + 1);
    if (e.n !== 4) q.set("semanas", e.n);
    if (e.recuo) q.set("recuo", e.recuo);
    return "#" + q;
  }
  const ir = (troca) => { const h = endereco(troca); if (h !== location.hash) location.hash = h; else desenhar(); };
  const janela = () => { const w1 = C.nS - estado.recuo * estado.n; return { w0: w1 - estado.n, w1, antes: w1 - 2 * estado.n >= 0 }; };

  /* diferença contra o período anterior; "bom" diz para que lado é melhor (1 sobe, -1 desce, 0 neutro) */
  function dif(a, b, tipo, bom) {
    if (a === null || b === null || a === undefined) return "sem período anterior";
    const v = tipo === "pp" ? (b - a) * 100 : tipo === "min" ? b - a : a ? (b / a - 1) * 100 : 0;
    const casas = Math.abs(v) < 0.05 ? 0 : v, classe = casas === 0 || !bom ? "" : casas * bom > 0 ? "melhor" : "pior";
    const texto = casas === 0 ? "igual" : `${v > 0 ? "▲ +" : "▼ −"}${n1.format(Math.abs(v))}${tipo === "pp" ? " p.p." : tipo === "min" ? " min" : "%"}`;
    return `<span class="${classe}">${texto}</span>`;
  }
  const bloco = (c, titulo, sub, corpo, extra = "") => `<section class="bloco" style="--c:${c}" ${extra}><h2>${titulo}</h2><p>${sub}</p>${corpo}</section>`;
  const coluna = (c, corpo) => `<div class="coluna" style="--c:${c}">${corpo}</div>`;
  const legenda = (itens) => `<div class="legenda">${itens.map(([n, c, linha]) => `<span><i ${linha ? 'class="linha"' : ""} style="background:${c}"></i>${n}</span>`).join("")}</div>`;
  /* gráfico entra vazio e é desenhado depois, já com a largura do bloco */
  let pendentes = [];
  const grafico = (f) => `<div class="grafico" data-g="${pendentes.push(f) - 1}"></div>`;
  const onde = () => (estado.loja < 0 ? "Todas as lojas" : D.lojas[estado.loja]);

  /* pontos do gráfico de tempo: dias na semana, semanas no resto */
  function serieTempo(j, campo) {
    const l = estado.loja, dias = estado.n <= 4, x = [], agora = [], antes = [], dicas = [];
    const passo = dias ? 1 : 7, total = estado.n * 7;
    for (let k = 0; k < total; k += passo) {
      const d = j.w0 * 7 + k, a = C.somarDias(l, d, d + passo), b = j.antes ? C.somarDias(l, d - total, d - total + passo) : null;
      x.push(estado.n === 1 ? `${DIAS_SEMANA[k]} ${dm(d)}` : dm(d));
      agora.push(a[campo]); antes.push(b ? b[campo] : null);
      dicas.push([d, a, b]);
    }
    return { x, agora, antes, dicas, dias };
  }

  function caminho(s) {
    const partes = CAUSAS.map((c) => ({ nome: NOME[c], valor: s[c], cor: COR[c] }));
    return `<section class="bloco" style="--c:12" id="caminho"><div class="caminho"><div><p class="grande" data-n="perda">${real(s.perda)}</p><p>não viraram venda, ${pct(s.tx_perda)} dos ${real(s.pedido)} que os clientes pediram</p></div>
      <div>${grafico((l) => G.lupa({ l, venda: { nome: "Entregue", valor: s.venda, cor: COR.folha }, partes, total: s.pedido, fmt: real, pct, rotulo: `Do pedido, ${pct(s.venda / s.pedido)} foi entregue; ${partes.map((p) => `${p.nome} ${pct(p.valor / s.pedido)}`).join(", ")}` }))}
      <div class="partes">${partes.map((p) => `<div style="--cor:${p.cor}"><b>${real(p.valor)}</b><small>${p.nome} · ${pct(p.valor / s.pedido)}</small></div>`).join("")}</div></div></div></section>`;
  }
  function numeros(j, s, a, quais) {
    const f = C.foto(estado.loja, Math.min(j.w1 - 1, C.ultimaFechada)), fa = f && C.foto(estado.loja, f.semana - estado.n);
    const itens = [
      ["Venda entregue", real(s.venda), a && dif(a.venda, s.venda, "%", 1), "venda"], ["Pedidos feitos", num(s.pedidos), a && dif(a.pedidos, s.pedidos, "%", 1), "pedidos"],
      ["Valor por entrega", "R$ " + n2.format(s.ticket / 100), a && dif(a.ticket, s.ticket, "%", 1), "ticket"], ["Entregues no prazo", pct(s.tx_prazo), a && dif(a.tx_prazo, s.tx_prazo, "pp", 1), "tx_prazo"],
      ["Itens em falta", pct(s.tx_falta), a && dif(a.tx_falta, s.tx_falta, "pp", -1), "tx_falta"], ["Tempo de separação", n1.format(s.separacao) + " min", a && dif(a.separacao, s.separacao, "min", -1), "separacao"],
      ["Itens por entrega", n1.format(s.itens), a && dif(a.itens, s.itens, "%", 1), "itens"], ["Venda por dia", real(s.venda / (estado.n * 7)), a && dif(a.venda, s.venda, "%", 1), "venda_dia"],
      ["Voltaram em 28 dias", f ? pct(f.taxa) : "—", f ? (fa ? dif(fa.taxa, f.taxa, "pp", 1) + ` · base de ${dm(f.semana * 7 + 6)}` : `base de ${dm(f.semana * 7 + 6)}`) : "", "voltaram"],
    ].filter((i) => quais.includes(i[3]));
    return `<section class="bloco" style="--c:12"><dl class="numeros" style="--n:${itens.length}">${itens.map(([r, v, d, k]) => `<div><dt>${r}</dt><dd class="v" data-n="${k}">${v}</dd><dd class="d">${d || "sem período anterior"}</dd></div>`).join("")}</dl></section>`;
  }
  function cabecalho(cols, ordem, qual) {
    return `<thead><tr>${cols.map(([k, t, cls]) => `<th class="${cls || ""}" ${ordem.col === k ? `aria-sort="${ordem.desc ? "descending" : "ascending"}"` : ""}>${k ? `<button type="button" data-ordem="${qual}:${k}">${t}</button>` : t}</th>`).join("")}</tr></thead>`;
  }
  const ordenar = (v, pega, desc) => v.slice().sort((x, y) => { const a = pega(x), b = pega(y); return (typeof a === "string" ? a.localeCompare(b, "pt-BR") : a - b) * (desc ? -1 : 1); });

  function resumo(j) {
    const s = C.semanas(estado.loja, j.w0, j.w1), a = C.semanas(estado.loja, j.w0 - estado.n, j.w0), r = C.ranking(j.w0, j.w1);
    const max = Math.max(...r.linhas.map((x) => x.atual.tx_perda)), o = estado.ordem;
    const pega = { nome: (x) => x.nome, venda: (x) => x.atual.venda, tx: (x) => x.atual.tx_perda, perda: (x) => x.atual.perda, excesso: (x) => x.excesso, causa: (x) => NOME[x.causa], dif: (x) => (x.antes ? x.atual.tx_perda - x.antes.tx_perda : 0) };
    const ini = Math.max(0, j.w1 - 13), tend = (i) => Array.from({ length: j.w1 - ini }, (_, k) => C.semanas(i, ini + k, ini + k + 1).tx_perda);
    const tendencias = D.lojas.map((_, i) => tend(i)), maxT = Math.max(...tendencias.flat());
    const linhas = ordenar(r.linhas, pega[o.col], o.desc).map((x) => `<tr data-loja="${x.i}" class="${x.i === estado.loja ? "escolhida" : ""}"><td><button class="elo" type="button">${x.nome}</button></td>
      <td><b>${x.excesso > 0 ? real(x.excesso) : "—"}</b></td><td class="esq causa" style="--cor:${COR[x.causa]}">${NOME[x.causa]}</td>
      <td class="esq so-pc" style="width:22%"><span style="display:flex;height:14px;gap:1px;width:${(x.atual.tx_perda / max) * 100}%">${CAUSAS.map((c) => `<i style="flex:${x.atual[c]};background:${COR[c]}" ${dica(`${x.nome} · ${NOME[c]}\n${real(x.atual[c])} · ${pct(x.atual["tx_" + c])} do pedido`)}></i>`).join("")}</span></td>
      <td>${pct(x.atual.tx_perda)}</td><td class="so-pc">${x.antes ? dif(x.antes.tx_perda, x.atual.tx_perda, "pp", -1) : "—"}</td><td class="so-pc">${real(x.atual.perda)}</td><td class="so-pc">${real(x.atual.venda)}</td>
      <td class="so-pc">${G.mini({ valores: tendencias[x.i], cor: "#5a665f", max: maxT, rotulo: `Parte perdida nas últimas 13 semanas: de ${pct(tendencias[x.i][0])} a ${pct(tendencias[x.i].at(-1))}` })}</td></tr>`).join("");
    const mov = C.movimentos(j.w0, j.w1).filter((m) => estado.loja < 0 || m.i === estado.loja).slice(0, 9);
    return caminho(s) + numeros(j, s, a, ["venda", "pedidos", "ticket", "tx_prazo", "tx_falta", "separacao", "voltaram"]) +
      bloco(8, "Em qual loja agir primeiro", `Acima da mediana: quanto a loja perde além do que perderia com a taxa da loja do meio (${pct(r.mediana)} do pedido). Clique na loja para filtrar o painel.`,
        legenda(CAUSAS.map((c) => [NOME[c], COR[c]])) + `<div class="rolagem"><table>${cabecalho([["nome", "Loja"], ["excesso", "Acima da mediana"], ["causa", "Maior causa", "esq"], ["", "Perda por causa", "esq so-pc"], ["tx", "Parte perdida"], ["dif", "Contra o anterior", "so-pc"], ["perda", "Perda", "so-pc"], ["venda", "Venda", "so-pc"], ["", "13 semanas", "so-pc"]], o, "loja")}<tbody>${linhas}</tbody></table></div>`) +
      bloco(4, "O que mais mudou", "Loja e causa com a maior diferença em reais contra o período anterior", mov.length ? `<ol class="mudou">${mov.map((m) => `<li><span class="causa" style="--cor:${COR[m.causa]}">${m.nome}, ${NOME[m.causa].toLowerCase()}</span><b class="${m.dif > 0 ? "pior" : "melhor"}">${realSinal(m.dif)}</b><small>de ${real(m.antes)} para ${real(m.agora)} · ${pct(m.txAntes)} → ${pct(m.txAgora)} do pedido</small></li>`).join("")}</ol>` : `<p class="vazio">Não há período anterior completo na base para comparar.</p>`);
  }

  function vendas(j) {
    const s = C.semanas(estado.loja, j.w0, j.w1), a = C.semanas(estado.loja, j.w0 - estado.n, j.w0), t = serieTempo(j, "venda");
    const series = [{ nome: "Agora", cor: COR.folha, valores: t.agora }];
    if (a) series.unshift({ nome: "Antes", cor: COR.antes, valores: t.antes, fraca: true });
    const dias = DIAS_SEMANA.map((nome, k) => { let v = 0, p = 0; for (let w = j.w0; w < j.w1; w++) { const d = C.somarDias(estado.loja, w * 7 + k, w * 7 + k + 1); v += d.venda; p += d.pedidos; } return { nome, valor: v / estado.n, texto: real(v / estado.n), cor: COR.folha, dica: `${nome}\n${real(v / estado.n)} por dia\n${num(p / estado.n)} pedidos por dia` }; });
    const lojas = D.lojas.map((nome, i) => ({ i, nome, b: C.semanas(i, j.w0, j.w1), a: C.semanas(i, j.w0 - estado.n, j.w0) })).sort((x, y) => y.b.venda - x.b.venda);
    const total = lojas.reduce((q, x) => q + x.b.venda, 0), sem = Array.from({ length: Math.min(26, j.w1) }, (_, k) => j.w1 - Math.min(26, j.w1) + k);
    return numeros(j, s, a, ["venda", "venda_dia", "pedidos", "ticket", "itens"]) +
      coluna(8, bloco(8, `Venda entregue por ${t.dias ? "dia" : "semana"}`, `${onde()}. Os dois períodos começam na segunda-feira, então cada ponto compara o mesmo dia da semana`,
        grafico((l) => G.linhas({ l, a: 290, x: t.x, series, fmt: real, fmtEixo: eixoReal, rotulo: "Venda entregue no período e no anterior", dicas: (i) => { const [d, x, y] = t.dicas[i]; return `${t.dias ? DIAS_SEMANA[d % 7] + " " + dma(d) : "Semana de " + dma(d)}\nVenda: ${real(x.venda)}\nAntes: ${y ? real(y.venda) : "—"}\nPedidos: ${num(x.pedidos)}`; } }))) +
      bloco(8, "Venda por loja", "Ordenada pela venda do período", `<div class="rolagem"><table><thead><tr><th>Loja</th><th>Venda</th><th class="so-pc">Parte da rede</th><th>Contra o anterior</th><th class="so-pc">Pedidos</th><th class="so-pc">Valor por entrega</th></tr></thead><tbody>${lojas.map((x) => `<tr data-loja="${x.i}" class="${x.i === estado.loja ? "escolhida" : ""}"><td><button class="elo" type="button">${x.nome}</button></td><td>${real(x.b.venda)}</td><td class="so-pc">${pct(x.b.venda / total)}</td><td>${x.a ? dif(x.a.venda, x.b.venda, "%", 1) : "—"}</td><td class="so-pc">${num(x.b.pedidos)}</td><td class="so-pc">R$ ${n2.format(x.b.ticket / 100)}</td></tr>`).join("")}</tbody></table></div>`)) +
      coluna(4, bloco(4, "Por que a venda mudou", a ? `De ${real(a.venda)} para ${real(s.venda)}, ${realSinal(s.venda - a.venda)}. As parcelas somam a diferença` : "Sem período anterior completo na base",
        a ? grafico((l) => G.barras({ l, alt: 42, rotulo: "Parcelas da mudança da venda", itens: C.porQueMudou(a, s).map(([nome, v]) => ({ nome, valor: v, texto: realSinal(v), cor: v >= 0 ? COR.folha : "#a5321f" })) })) : "") +
      bloco(4, "Venda por dia da semana", "Média por dia no período", grafico((l) => G.barras({ l, alt: 34, itens: dias, rotulo: "Venda média por dia da semana" }))) +
      bloco(4, "Parte do pedido que não virou venda", `${onde()}. Por semana, últimas ${sem.length} até ${dma(j.w1 * 7 - 1)}`, grafico((w) => G.linhas({ l: w, a: 190, x: sem.map((k) => dm(k * 7)), series: [{ nome: "", cor: "#1c2621", valores: sem.map((k) => C.semanas(estado.loja, k, k + 1).tx_perda) }], fmt: pct, fmtEixo: pct0, rotulo: "Parte do pedido que não virou venda, por semana" }))));
  }

  /* texto claro ou escuro: o que tiver mais contraste com o fundo da célula */
  const luz = (rgb) => rgb.map((v) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const pintar = (cor, t) => { const rgb = [1, 3, 5].map((i) => Math.round(255 + (parseInt(cor.slice(i, i + 2), 16) - 255) * t)), y = luz(rgb); return `background:rgb(${rgb.join(" ")});color:${1.05 / (y + 0.05) > (y + 0.05) / 0.0675 ? "#fff" : "#1c2621"}`; };

  function falta(j) {
    const l = estado.loja, s = C.semanas(l, j.w0, j.w1), a = C.semanas(l, j.w0 - estado.n, j.w0), m = C.categoriaLoja(j.w0, j.w1);
    const ini = Math.max(0, j.w1 - 26), x = [], rede = [], loja = [];
    for (let w = ini; w < j.w1; w++) { x.push(dm(w * 7)); rede.push(C.semanas(-1, w, w + 1).tx_falta); if (l >= 0) loja.push(C.semanas(l, w, w + 1).tx_falta); }
    const max = Math.max(...m.flat().map((c) => C.razao(c.faltas, c.linhas) || 0));
    const p = C.produtos(l, j.w0, j.w1).sort((q, r) => r.perda - q.perda).slice(0, 12);
    return `<section class="bloco" style="--c:12"><dl class="numeros" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        <div><dt>Venda perdida por falta</dt><dd class="v" data-n="ruptura">${real(s.ruptura)}</dd><dd class="d">${a ? dif(a.ruptura, s.ruptura, "%", -1) : "sem período anterior"}</dd></div>
        <div><dt>Itens em falta</dt><dd class="v">${pct(s.tx_falta)}</dd><dd class="d">${a ? dif(a.tx_falta, s.tx_falta, "pp", -1) + " · " : ""}${num(s.faltas)} de ${num(s.linhas)}</dd></div>
        <div><dt>Faltas trocadas por similar</dt><dd class="v">${pct(s.tx_troca)}</dd><dd class="d">${a ? dif(a.tx_troca, s.tx_troca, "pp", 1) + " · " : ""}${num(s.trocas)} de ${num(s.faltas)}</dd></div>
        <div><dt>Itens por entrega</dt><dd class="v">${n1.format(s.itens)}</dd><dd class="d">${a ? dif(a.itens, s.itens, "%", 0) : ""}</dd></div></dl></section>` +
      bloco(7, "Itens em falta por loja e categoria", "Itens em falta ÷ itens pedidos. Quanto mais escuro, maior a falta", `<div class="rolagem"><table><thead><tr><th>Loja</th>${D.categorias.map((c) => `<th class="celula" style="white-space:normal;text-align:center">${c}</th>`).join("")}</tr></thead><tbody>${D.lojas.map((nome, i) => `<tr data-loja="${i}" class="${i === l ? "escolhida" : ""}"><td><button class="elo" type="button">${nome}</button></td>${m[i].map((c, k) => { const t = C.razao(c.faltas, c.linhas), f = t === null ? 0 : t / max; return `<td class="celula" style="${pintar(COR.ruptura, f * 0.92)}" ${dica(`${nome} · ${D.categorias[k]}\n${num(c.faltas)} de ${num(c.linhas)} itens\nPerda: ${real(c.perda * 100)}`)}>${pct(t)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`) +
      bloco(5, "Produtos que mais custaram venda", `${onde()}. Valor pedido, em falta e sem troca`, grafico((w) => G.barras({ l: w, alt: 37, rotulo: "Produtos com maior perda por falta", itens: p.map((q) => ({ nome: q.nome, valor: q.perda, texto: real(q.perda * 100), cor: COR.ruptura, dica: `${q.nome} · ${D.categorias[q.categoria]}\nFalta em ${pct(q.tx_falta)} dos pedidos com o item\n${num(q.faltas)} de ${num(q.linhas)}` })) }))) +
      bloco(12, "Itens em falta por semana", `Últimas ${x.length} semanas até ${dma(j.w1 * 7 - 1)}`, grafico((w) => G.linhas({ l: w, a: 230, x, series: l < 0 ? [{ nome: "Rede", cor: COR.ruptura, valores: rede }] : [{ nome: "Rede", cor: COR.antes, valores: rede, fraca: true }, { nome: D.lojas[l], cor: COR.ruptura, valores: loja }], fmt: pct, fmtEixo: pct0, rotulo: "Itens em falta por semana" })));
  }

  function prazo(j) {
    const l = estado.loja, s = C.semanas(l, j.w0, j.w1), a = C.semanas(l, j.w0 - estado.n, j.w0), g = C.grade(l, j.w0, j.w1);
    const taxa = (c) => (c.separados >= 10 ? c.fora / c.separados : null), max = Math.max(0.05, ...g.flat().map((c) => taxa(c) || 0));
    const lojas = D.lojas.map((nome, i) => ({ i, nome, s: C.semanas(i, j.w0, j.w1) })).sort((x, y) => x.s.tx_prazo - y.s.tx_prazo);
    const ini = Math.max(0, j.w1 - 26), x = [], rede = [], loja = [];
    for (let w = ini; w < j.w1; w++) { x.push(dm(w * 7)); rede.push(C.semanas(-1, w, w + 1).separacao); if (l >= 0) loja.push(C.semanas(l, w, w + 1).separacao); }
    const min = (v) => n1.format(v) + " min";
    return `<section class="bloco" style="--c:12"><dl class="numeros" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        <div><dt>Entregues no prazo</dt><dd class="v" data-n="prazo">${pct(s.tx_prazo)}</dd><dd class="d">${a ? dif(a.tx_prazo, s.tx_prazo, "pp", 1) + " · " : ""}${num(s.no_prazo)} de ${num(s.entregues)}</dd></div>
        <div><dt>Tempo médio de separação</dt><dd class="v">${min(s.separacao)}</dd><dd class="d">${a ? dif(a.separacao, s.separacao, "min", -1) : ""}</dd></div>
        <div><dt>Cancelados por atraso</dt><dd class="v">${num(s.cancelados_atraso)}</dd><dd class="d">${a ? dif(a.cancelados_atraso, s.cancelados_atraso, "%", -1) + " · " : ""}${real(s.atraso)}</dd></div>
        <div><dt>Cancelados antes da separação</dt><dd class="v">${num(s.cancelados)}</dd><dd class="d">${a ? dif(a.cancelados, s.cancelados, "%", -1) + " · " : ""}${real(s.cancelamento)}</dd></div></dl></section>` +
      bloco(8, "Pedidos fora do prazo por dia e hora", `${onde()}. Parte dos pedidos separados que passou de ${D.promessa} minutos, pela hora da compra. Em branco: menos de 10 pedidos`, `<div class="rolagem alta"><table><thead><tr><th></th>${D.horas.map((h) => `<th class="celula" style="text-align:center">${h}h</th>`).join("")}</tr></thead><tbody>${g.map((lin, d) => `<tr><td>${DIAS_SEMANA[d]}</td>${lin.map((c, h) => { const t = taxa(c), f = t === null ? 0 : t / max; return `<td class="celula" style="${pintar(COR.atraso, f * 0.95)}" ${dica(`${DIAS_SEMANA[d]}, ${D.horas[h]}h\n${num(c.fora)} fora do prazo de ${num(c.separados)}`)}>${t === null ? "" : pct0(t)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`) +
      bloco(4, "Entregues no prazo por loja", "Da menor para a maior", grafico((w) => G.barras({ l: w, alt: 29, rotulo: "Entregues no prazo por loja", itens: lojas.map((q) => ({ nome: q.nome, valor: q.s.tx_prazo, texto: pct(q.s.tx_prazo), cor: l < 0 || q.i === l ? COR.atraso : "#a9cbdc", forte: q.i === l, dica: `${q.nome}\n${num(q.s.no_prazo)} de ${num(q.s.entregues)} entregas\nSeparação: ${min(q.s.separacao)}` })) }))) +
      bloco(12, "Tempo médio de separação por semana", `Últimas ${x.length} semanas até ${dma(j.w1 * 7 - 1)}`, grafico((w) => G.linhas({ l: w, a: 230, x, series: l < 0 ? [{ nome: "Rede", cor: COR.atraso, valores: rede }] : [{ nome: "Rede", cor: COR.antes, valores: rede, fraca: true }, { nome: D.lojas[l], cor: COR.atraso, valores: loja }], fmt: min, fmtEixo: (v) => n0.format(v) + " min", rotulo: "Tempo médio de separação por semana" })));
  }

  function linhasProduto(todos) {
    const o = estado.ordemP, t = estado.busca.trim().toLocaleLowerCase("pt-BR");
    const v = ordenar(todos.filter((p) => (!estado.classe || p.classe === estado.classe) && (!t || (p.nome + " " + D.categorias[p.categoria]).toLocaleLowerCase("pt-BR").includes(t))), (p) => (o.col === "categoria" ? D.categorias[p.categoria] : p[o.col]), o.desc);
    if (!v.length) return `<tr><td colspan="8" class="vazio">Nenhum produto com esse filtro. Apague a busca ou escolha outra classe.</td></tr>`;
    const max = Math.max(...todos.map((p) => p.venda));
    return v.map((p) => `<tr><td class="so-pc">${p.posicao}</td><td class="esq"><b>${p.nome}</b></td><td class="esq so-pc">${D.categorias[p.categoria]}</td><td class="so-pc">${p.classe}</td><td>${real(p.venda * 100)}</td><td class="esq so-pc" style="width:20%"><i style="display:block;height:10px;background:${COR.folha};width:${(p.venda / max) * 100}%"></i></td><td>${pct(p.tx_falta)}</td><td class="so-pc">${real(p.perda * 100)}</td></tr>`).join("");
  }
  function produtos(j) {
    const v = C.produtos(estado.loja, j.w0, j.w1);
    const cat = D.categorias.map((nome, c) => ({ nome, venda: v.filter((p) => p.categoria === c).reduce((t, p) => t + p.venda, 0) })).sort((a, b) => b.venda - a.venda), total = cat.reduce((t, c) => t + c.venda, 0);
    return bloco(8, "Curva ABC", `${onde()}. Venda acumulada, do produto que mais vende ao que menos vende. A até 80%, B até 95%, C o resto`, grafico((l) => G.pareto({ l, a: 290, rotulo: "Curva ABC de produtos", itens: v.map((p) => ({ ...p, dica: `${p.posicao}º ${p.nome}\n${real(p.venda * 100)} · classe ${p.classe}\nAcumulado: ${pct(p.acumulado)}` })) }))) +
      bloco(4, "Venda por categoria", "Itens entregues no período", grafico((l) => G.barras({ l, alt: 29, rotulo: "Venda por categoria", itens: cat.map((c) => ({ nome: c.nome, valor: c.venda, texto: pct(c.venda / total), cor: COR.folha, dica: `${c.nome}\n${real(c.venda * 100)}` })) }))) +
      bloco(12, "Produtos", "Clique no cabeçalho para ordenar", `<div class="barra-ferramentas"><input class="busca" id="busca" type="search" placeholder="Buscar produto ou categoria" aria-label="Buscar produto ou categoria" value="${esc(estado.busca)}"><div class="periodos" role="group" aria-label="Classe">${[["", "Todas"], ["A", "A"], ["B", "B"], ["C", "C"]].map(([k, t]) => `<button type="button" data-classe="${k}" aria-pressed="${estado.classe === k}">${t}</button>`).join("")}</div></div>
        <div class="rolagem" style="--alt:560px"><table id="tabela-produtos">${cabecalho([["posicao", "Posição", "so-pc"], ["nome", "Produto", "esq"], ["categoria", "Categoria", "esq so-pc"], ["classe", "Classe", "so-pc"], ["venda", "Venda"], ["", "", "so-pc"], ["tx_falta", "Itens em falta"], ["perda", "Perda por falta", "so-pc"]], estado.ordemP, "produto")}<tbody>${linhasProduto(v)}</tbody></table></div>`);
  }

  function recompra(j) {
    const l = estado.loja, w1 = Math.min(j.w1, C.ultimaFechada + 1), w0 = Math.max(0, w1 - estado.n), e = C.porExperiencia(l, w0, w1), base = e[0].taxa;
    const ini = Math.max(0, w1 - 52), x = [], rede = [], loja = [];
    for (let w = ini; w < w1; w++) { x.push(dm(w * 7 + 6)); rede.push(C.foto(-1, w).taxa); if (l >= 0) loja.push(C.foto(l, w).taxa); }
    const s = C.tabelaSafras(l), ult = 23, cols = 10, primeira = 12, inicio = data(0).getMonth();
    const mes = (k) => `${MESES[(inicio + k) % 12]}/${String(data(0).getFullYear() + Math.floor((inicio + k) / 12)).slice(2)}`;
    const linhas = [];
    for (let k = primeira; k <= ult; k++) {
      const n = s[k][0];
      linhas.push(`<tr><td>${mes(k)}</td><td>${num(n)}</td>${Array.from({ length: cols }, (_, q) => { const m = q + 1, v = s[k][m]; if (v === undefined) return `<td class="celula"></td>`; const t = C.razao(v, n), aberta = k + m === ult; return `<td class="celula ${aberta ? "aberta" : ""}" style="${aberta ? "" : pintar(COR.folha, t)}" ${dica(`Safra de ${mes(k)}, ${m}º mês seguinte\n${num(v)} de ${num(n)} clientes compraram${aberta ? "\nMês em andamento" : ""}`)}>${pct0(t)}</td>`; }).join("")}</tr>`);
    }
    return bloco(7, "Clientes ativos que compraram de novo em 28 dias", `Base: quem comprou nos ${D.ativo} dias anteriores ao domingo do retrato. Cada cliente conta uma vez. Vai até ${dma(C.ultimaFechada * 7 + 6)}, última semana com os 28 dias completos`,
        grafico((w) => G.linhas({ l: w, a: 280, x, zero: false, series: l < 0 ? [{ nome: "Rede", cor: COR.folha, valores: rede }] : [{ nome: "Rede", cor: COR.antes, valores: rede, fraca: true }, { nome: D.lojas[l], cor: COR.folha, valores: loja }], fmt: pct, fmtEixo: pct0, rotulo: "Clientes que voltaram em 28 dias" }))) +
      bloco(5, "O que aconteceu no pedido e quem voltou", `Pedidos de ${dma(w0 * 7)} a ${dma(w1 * 7 - 1)} seguidos de outra compra em até 28 dias`, grafico((w) => G.barras({ l: w, alt: 46, rotulo: "Volta em 28 dias por experiência no pedido",
        itens: e.map((q, i) => ({ nome: q.nome, valor: q.taxa || 0, texto: i && q.taxa !== null && base !== null ? `${pct(q.taxa)}, ${q.taxa < base ? "−" : "+"}${n1.format(Math.abs(q.taxa - base) * 100)} p.p.` : pct(q.taxa), cor: [COR.folha, COR.ruptura, COR.atraso, COR.atraso, COR.cancelamento][i], dica: `${q.nome}\n${num(q.voltaram)} de ${num(q.pedidos)} pedidos` })) }))) +
      bloco(12, "Safras: clientes novos que compraram nos meses seguintes", `${onde()}. Safra é o mês da primeira compra. Listrado: novembro, em andamento. Esta tabela segue o filtro de loja e não o de período`, `<div class="rolagem"><table><thead><tr><th>Safra</th><th>Clientes novos</th>${Array.from({ length: cols }, (_, q) => `<th class="celula" style="text-align:center">${q + 1}º mês</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>`);
  }

  const TELAS = { resumo, vendas, falta, prazo, produtos, recompra };
  function desenharGraficos() {
    document.querySelectorAll(".grafico").forEach((el) => { const l = Math.floor(el.clientWidth); if (l > 0) el.innerHTML = pendentes[+el.dataset.g](l); });
  }
  function desenhar() {
    const j = janela(), d0 = j.w0 * 7, d1 = j.w1 * 7 - 1;
    $(".abas").innerHTML = ABAS.map(([k, t]) => `<a href="${endereco({ aba: k })}" ${k === estado.aba ? 'aria-current="page"' : ""}>${t}</a>`).join("");
    $("#loja").value = estado.loja;
    $(".filtros .periodos").innerHTML = PERIODOS.map(([n, t]) => `<button type="button" data-n="${n}" aria-pressed="${n === estado.n}">${t}</button>`).join("");
    $("#janela").innerHTML = `${dma(d0)} a ${dma(d1)} <span>${j.antes ? `contra ${dma(d0 - estado.n * 7)} a ${dma(d0 - 1)}` : "sem período anterior na base"}</span>`;
    $("#avanca").disabled = estado.recuo === 0;
    $("#volta").disabled = (estado.recuo + 2) * estado.n > C.nS;
    $("#limpar").hidden = estado.loja < 0 && estado.n === 4 && !estado.recuo;
    pendentes = [];
    $("#dica").hidden = true;
    $("#tela").innerHTML = `<div class="malha">${TELAS[estado.aba](j)}</div>`;
    desenharGraficos();
    const aba = $(".abas [aria-current]"); $(".abas").scrollLeft = aba.offsetLeft - $(".abas").offsetLeft - 60;
    document.title = `${ABAS.find(([k]) => k === estado.aba)[1]} · ${onde()} · Rede Cajueiro`;
  }

  $("#loja").innerHTML = `<option value="-1">Todas as lojas</option>` + D.lojas.map((n, i) => `<option value="${i}">${n}</option>`).join("");
  $(".rodape").innerHTML = `<span>Dados até ${dma(C.nD - 1)}</span><span>Venda perdida = falta sem troca + pedidos cancelados antes da separação + pedidos cancelados depois do prazo de ${D.promessa} minutos</span><span>Rede, lojas, produtos e clientes inventados</span><a href="https://github.com/luca-neves/painel-supermercado">Código e método</a>`;
  $("#loja").addEventListener("change", (e) => ir({ loja: +e.target.value }));
  $("#volta").addEventListener("click", () => ir({ recuo: estado.recuo + 1 }));
  $("#avanca").addEventListener("click", () => ir({ recuo: estado.recuo - 1 }));
  $("#limpar").addEventListener("click", () => ir({ loja: -1, n: 4, recuo: 0 }));
  document.addEventListener("click", (e) => {
    const n = e.target.closest(".filtros [data-n]"), o = e.target.closest("[data-ordem]"), c = e.target.closest("[data-classe]"), t = e.target.closest("tr[data-loja]");
    if (n) return ir({ n: +n.dataset.n, recuo: 0 });
    if (o) {
      const [qual, col] = o.dataset.ordem.split(":"), alvo = qual === "loja" ? "ordem" : "ordemP";
      estado[alvo] = { col, desc: estado[alvo].col === col ? !estado[alvo].desc : !["nome", "categoria", "posicao", "causa", "classe"].includes(col) };
      const y = scrollY; desenhar(); scrollTo(0, y); $(`[data-ordem="${o.dataset.ordem}"]`).focus();
      return;
    }
    if (c) { estado.classe = c.dataset.classe; const y = scrollY; desenhar(); scrollTo(0, y); $(`[data-classe="${estado.classe}"]`).focus(); return; }
    if (t) ir({ loja: +t.dataset.loja === estado.loja ? -1 : +t.dataset.loja });
  });
  document.addEventListener("input", (e) => {
    if (e.target.id !== "busca") return;
    estado.busca = e.target.value;
    const j = janela();
    $("#tabela-produtos tbody").innerHTML = linhasProduto(C.produtos(estado.loja, j.w0, j.w1));
  });
  const caixa = $("#dica");
  document.addEventListener("pointermove", (e) => {
    const alvo = e.target.closest && e.target.closest("[data-dica]");
    if (!alvo) { caixa.hidden = true; return; }
    caixa.textContent = alvo.dataset.dica; caixa.hidden = false;
    const r = caixa.getBoundingClientRect();
    caixa.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + "px";
    caixa.style.top = (e.clientY + r.height + 22 > innerHeight ? e.clientY - r.height - 12 : e.clientY + 16) + "px";
  });
  addEventListener("hashchange", () => { lerEndereco(); desenhar(); });
  let larguraAntes = innerWidth, espera;
  addEventListener("resize", () => { if (innerWidth === larguraAntes) return; larguraAntes = innerWidth; clearTimeout(espera); espera = setTimeout(desenharGraficos, 80); });
  lerEndereco();
  desenhar();
  document.fonts.ready.then(desenharGraficos);
})();
