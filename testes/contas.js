/* Imprime, em JSON, as contas do painel para vários recortes. É o mesmo calculo.js que a página usa. */
const path = require("path"), fs = require("fs");
globalThis.window = globalThis;
const site = path.join(__dirname, "..", "site");
require(path.join(site, "dados.js"));
if (process.argv[2]) eval(process.argv[2]); // a sabotagem mexe em DADOS antes da conta
require(path.join(site, "calculo.js"));
const c = Calculo.criar(DADOS), saida = {};
for (const [loja, w0, w1] of [[-1, 0, 104], [-1, 100, 104], [2, 103, 104], [3, 91, 104], [7, 52, 104], [11, 10, 14]]) {
  const s = c.semanas(loja, w0, w1), g = c.grade(loja, w0, w1).flat(), p = c.produtos(loja, w0, w1);
  const e = c.porExperiencia(loja, w0, Math.min(w1, 100));
  saida[`${loja},${w0},${w1}`] = {
    pedidos: s.pedidos, pedido: s.pedido / 100, venda: s.venda / 100, ruptura: s.ruptura / 100, cancelamento: s.cancelamento / 100, atraso: s.atraso / 100,
    ticket: s.ticket / 100, tx_prazo: s.tx_prazo, tx_falta: s.tx_falta, tx_troca: s.tx_troca, separacao: s.separacao,
    fora_grade: g.reduce((t, x) => t + x.fora, 0), separados_grade: g.reduce((t, x) => t + x.separados, 0),
    faltas_produto: p.reduce((t, x) => t + x.faltas, 0), primeiro: p[0].nome,
    volta_sem_problema: e[0].taxa, volta_atraso: e[2].taxa, foto_ativos: c.foto(loja, Math.min(w1, 100) - 1).ativos, foto_voltaram: c.foto(loja, Math.min(w1, 100) - 1).voltaram,
  };
}
const a = c.semanas(-1, 96, 100), b = c.semanas(-1, 100, 104);
saida.mudanca = { soma: c.porQueMudou(a, b).reduce((t, x) => t + x[1], 0), diferenca: b.venda - a.venda };
saida.safra = c.tabelaSafras(-1)[14].slice(0, 5);
console.log(JSON.stringify(saida));
