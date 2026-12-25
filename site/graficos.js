/* Gráficos em SVG desenhados na largura real do bloco. Cada função devolve o texto do SVG; o app decide onde pôr. */
(function () {
  "use strict";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const dica = (t) => `data-dica="${esc(t)}"`;
  const larguraTexto = (t, corpo = 12) => String(t).length * corpo * 0.56;

  function escala(max, min = 0, passos = 4) {
    const bruto = (max - min) / passos || 1, p = 10 ** Math.floor(Math.log10(bruto));
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= bruto);
    const marcas = [];
    for (let v = Math.floor(min / passo) * passo; v < max + passo * 0.999; v += passo) marcas.push(+v.toPrecision(12));
    return marcas;
  }
  const abre = (l, a, rotulo) => `<svg viewBox="0 0 ${l} ${a}" height="${a}" role="img" aria-label="${esc(rotulo)}">`;

  /* series: [{nome, cor, valores, antes?}], x: rótulos; fmt formata o eixo e o valor final */
  function linhas({ l, a = 230, x, series, fmt, fmtEixo = fmt, rotulo, zero = true, dicas, aberto = 0 }) {
    const todos = series.flatMap((s) => s.valores).filter((v) => v !== null);
    const max = Math.max(...todos), min = zero ? 0 : Math.min(...todos);
    const marcas = escala(max, min), topo = marcas[marcas.length - 1], base = marcas[0];
    const e = Math.max(...marcas.map((m) => larguraTexto(fmtEixo(m)))) + 10;
    const d = Math.max(...series.map((s) => larguraTexto(s.nome + " " + fmt(s.valores.findLast((v) => v !== null) ?? 0)))) + 14;
    const estreito = l < 520, dir = estreito ? 10 : d, h = a - 26, w = l - e - dir;
    const px = (i) => e + (x.length > 1 ? (i * w) / (x.length - 1) : w / 2), py = (v) => 8 + (h - 8) * (1 - (v - base) / (topo - base));
    let s = abre(l, a, rotulo);
    for (const m of marcas) s += `<line x1="${e}" x2="${l - dir}" y1="${py(m)}" y2="${py(m)}" stroke="${m === 0 ? "#98a39c" : "#e9edea"}"/><text x="${e - 8}" y="${py(m) + 4}" text-anchor="end">${fmtEixo(m)}</text>`;
    const cada = Math.ceil(x.length / Math.max(2, Math.floor(w / 74)));
    x.forEach((t, i) => { if ((x.length - 1 - i) % cada === 0) s += `<text x="${px(i)}" y="${a - 6}" text-anchor="${i === x.length - 1 && estreito ? "end" : "middle"}">${esc(t)}</text>`; });
    const pontas = [];
    for (const k of series) {
      const n = k.valores.length;
      const traco = (de, ate) => k.valores.slice(de, ate).map((v, i) => (v === null ? "" : `${i && k.valores[de + i - 1] !== null ? "L" : "M"}${px(de + i).toFixed(1)} ${py(v).toFixed(1)}`)).join("");
      s += `<path d="${traco(0, n - aberto)}" fill="none" stroke="${k.cor}" stroke-width="${k.fraca ? 1.5 : 2.25}" stroke-linejoin="round"/>`;
      const u = k.valores.findLastIndex((v) => v !== null);
      if (u >= 0) { if (!k.fraca) s += `<circle cx="${px(u)}" cy="${py(k.valores[u])}" r="4" fill="${k.cor}" stroke="#fff" stroke-width="2"/>`; pontas.push({ k, y: py(k.valores[u]), v: k.valores[u] }); }
    }
    if (!estreito) {
      pontas.sort((p, q) => p.y - q.y);
      for (let i = 1; i < pontas.length; i++) if (pontas[i].y - pontas[i - 1].y < 15) pontas[i].y = pontas[i - 1].y + 15;
      for (const p of pontas) s += `<text x="${l - dir + 8}" y="${p.y + 4}" class="${p.k.fraca ? "" : "forte"}">${esc(p.k.nome)} ${fmt(p.v)}</text>`;
    }
    const f = w / Math.max(1, x.length - 1);
    x.forEach((t, i) => { s += `<rect x="${px(i) - f / 2}" y="0" width="${f}" height="${h}" fill="transparent" ${dica(dicas ? dicas(i) : [t, ...series.map((k) => `${k.nome}: ${k.valores[i] === null ? "—" : fmt(k.valores[i])}`)].join("\n"))}/>`; });
    return s + "</svg>";
  }

  /* itens: [{nome, valor, texto, cor, dica}] com valor positivo ou negativo */
  function barras({ l, itens, rotulo, alt = 30, marca, larguraNome }) {
    const nomeW = larguraNome || Math.min(l * 0.42, Math.max(...itens.map((i) => larguraTexto(i.nome, 12.5))) + 12);
    const textoW = Math.max(...itens.map((i) => larguraTexto(i.texto))) + 12;
    const maxP = Math.max(0, ...itens.map((i) => i.valor), marca ? marca.valor : 0), maxN = Math.max(0, ...itens.map((i) => -i.valor));
    const w = l - nomeW - textoW - (maxN ? textoW : 0), z = nomeW + (maxN ? textoW : 0) + (w * maxN) / (maxP + maxN || 1), u = w / (maxP + maxN || 1);
    const topo = marca ? 20 : 2, a = topo + itens.length * alt + 4;
    let s = abre(l, a, rotulo);
    if (marca) { const mx = z + marca.valor * u; s += `<line x1="${mx}" x2="${mx}" y1="15" y2="${a - 4}" stroke="#1c2621" stroke-dasharray="3 3"/><text x="${mx}" y="11" text-anchor="middle">${esc(marca.nome)}</text>`; }
    itens.forEach((it, i) => {
      const y = topo + i * alt, c = Math.max(1, Math.abs(it.valor) * u), neg = it.valor < 0;
      s += `<text x="${nomeW - 10}" y="${y + alt / 2 + 4}" text-anchor="end" class="${it.forte ? "forte" : ""}" style="font-size:12.5px">${esc(it.nome)}</text>`;
      s += `<rect x="${neg ? z - c : z}" y="${y + 5}" width="${c}" height="${alt - 11}" fill="${it.cor}" ${it.dica ? dica(it.dica) : ""}/>`;
      s += `<text x="${neg ? z - c - 6 : z + c + 6}" y="${y + alt / 2 + 4}" text-anchor="${neg ? "end" : "start"}" class="forte">${esc(it.texto)}</text>`;
    });
    if (maxN) s += `<line x1="${z}" x2="${z}" y1="${topo}" y2="${a - 4}" stroke="#1c2621"/>`;
    return s + "</svg>";
  }

  /* pilhas por período: series [{nome, cor, valores}] */
  function pilhas({ l, a = 240, x, series, fmt, rotulo, dicas }) {
    const tot = x.map((_, i) => series.reduce((t, s) => t + s.valores[i], 0)), marcas = escala(Math.max(...tot)), topo = marcas[marcas.length - 1];
    const e = Math.max(...marcas.map((m) => larguraTexto(fmt(m)))) + 10, h = a - 26, w = l - e - 4, passo = w / x.length, bw = Math.min(46, passo * 0.72);
    const py = (v) => 8 + (h - 8) * (1 - v / topo);
    let s = abre(l, a, rotulo);
    for (const m of marcas) s += `<line x1="${e}" x2="${l}" y1="${py(m)}" y2="${py(m)}" stroke="${m ? "#e9edea" : "#98a39c"}"/><text x="${e - 8}" y="${py(m) + 4}" text-anchor="end">${fmt(m)}</text>`;
    const cada = Math.ceil(x.length / Math.max(2, Math.floor(w / 58)));
    x.forEach((t, i) => {
      const cx = e + passo * (i + 0.5);
      let ac = 0;
      s += `<g ${dica(dicas(i))}><rect x="${cx - passo / 2}" y="0" width="${passo}" height="${h}" fill="transparent"/>`;
      for (const k of series) { const v = k.valores[i], y1 = py(ac + v), y0 = py(ac); if (y0 - y1 > 0.3) s += `<rect x="${cx - bw / 2}" y="${y1 + (y0 - y1 > 4 ? 1 : 0)}" width="${bw}" height="${Math.max(0.5, y0 - y1 - (y0 - y1 > 4 ? 1 : 0))}" fill="${k.cor}"/>`; ac += v; }
      s += "</g>";
      if ((x.length - 1 - i) % cada === 0) s += `<text x="${cx}" y="${a - 6}" text-anchor="middle">${esc(t)}</text>`;
    });
    return s + "</svg>";
  }

  /* a barra de cima é tudo o que foi pedido; a de baixo amplia só a fatia que não virou venda */
  function lupa({ l, venda, partes, total, fmt, pct, rotulo }) {
    const perda = partes.reduce((t, p) => t + p.valor, 0), estreito = l < 620, wv = (l * venda.valor) / total, y2 = 58, h2 = 40, a = estreito ? 104 : 142;
    let s = abre(l, a, rotulo);
    s += `<rect x="0" y="0" width="${wv - 1}" height="26" fill="${venda.cor}" ${dica(`${venda.nome}\n${fmt(venda.valor)} · ${pct(venda.valor / total)} do pedido`)}/><text x="10" y="17.5" style="fill:#fff;font-weight:600;font-size:13px">${esc(venda.nome)} ${fmt(venda.valor)} · ${pct(venda.valor / total)}</text>`;
    s += `<path d="M${wv} 27H${l}V${y2 - 1}H0Z" fill="#e9edea"/>`;
    let x1 = wv, x2 = 0;
    partes.forEach((p, i) => {
      const w1 = (l * p.valor) / total, w2 = (l * p.valor) / perda, t = `${p.nome}\n${fmt(p.valor)}\n${pct(p.valor / total)} do pedido · ${pct(p.valor / perda)} da perda`;
      s += `<rect x="${x1}" y="0" width="${Math.max(1, w1 - 1)}" height="26" fill="${p.cor}" ${dica(t)}/><rect x="${x2}" y="${y2}" width="${Math.max(1, w2 - (i < partes.length - 1 ? 2 : 0))}" height="${h2}" fill="${p.cor}" ${dica(t)}/>`;
      if (!estreito) s += `<text x="${x2}" y="${y2 + h2 + 21}" class="forte" style="font-size:18px;font-stretch:82%">${fmt(p.valor)}</text><text x="${x2}" y="${y2 + h2 + 38}">${esc(p.nome)} · ${pct(p.valor / total)}</text>`;
      x1 += w1; x2 += w2;
    });
    return s + "</svg>";
  }

  function mini({ valores, cor, rotulo, max, l = 96, a = 26 }) {
    const m = max || Math.max(...valores, 1e-9), px = (i) => 2 + (i * (l - 8)) / (valores.length - 1 || 1), py = (v) => a - 3 - (v / m) * (a - 7);
    return `<svg viewBox="0 0 ${l} ${a}" style="width:${l}px;height:${a}px;display:inline-block;vertical-align:middle" role="img" aria-label="${esc(rotulo)}"><path d="${valores.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join("")}" fill="none" stroke="${cor}" stroke-width="1.75"/><circle cx="${px(valores.length - 1)}" cy="${py(valores.at(-1))}" r="2.6" fill="${cor}"/></svg>`;
  }

  /* curva ABC: acumulado por posição, com os cortes de 80% e 95% */
  function pareto({ l, a = 250, itens, rotulo }) {
    const e = 40, h = a - 26, w = l - e - 12, n = itens.length, px = (i) => e + (i * w) / n, py = (v) => 8 + (h - 8) * (1 - v);
    let s = abre(l, a, rotulo);
    for (const m of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="${e}" x2="${l - 12}" y1="${py(m)}" y2="${py(m)}" stroke="${m ? "#e9edea" : "#98a39c"}"/><text x="${e - 8}" y="${py(m) + 4}" text-anchor="end">${m * 100}%</text>`;
    const cor = { A: "#1e7f52", B: "#79b094", C: "#c3d3ca" };
    itens.forEach((it, i) => { const y = py(it.acumulado); s += `<rect x="${px(i)}" y="${y}" width="${Math.max(1, w / n - 0.6)}" height="${h - y}" fill="${cor[it.classe]}" ${dica(it.dica)}/>`; });
    for (const c of ["A", "B", "C"]) {
      const f = itens.filter((i) => i.classe === c); if (!f.length) continue;
      const i0 = f[0].posicao - 1, meio = px(i0 + f.length / 2);
      s += `<text x="${meio}" y="${a - 6}" text-anchor="middle" class="forte">${l < 520 ? `${c}: ${f.length}` : `Classe ${c}: ${f.length} produtos`}</text>`;
    }
    return s + "</svg>";
  }
  window.Graficos = { lupa, linhas, barras, pilhas, mini, pareto, esc, dica };
})();
