// Telas de Balanço do mês e Próximos 12 meses (calculadas a partir de fin_itens).
import { esc } from './firebase.js';
import { state, pessoas, nomePessoa, brl, mesAtual, somaMes, nomeMes, valorNoMes } from './dados.js';

const f = { mes: mesAtual(), pessoa: '' };
const doMes = (m, pessoa) => state.itens.filter(it => !pessoa || it.pessoa === pessoa)
  .map(it => ({ it, v: valorNoMes(it, m) })).filter(x => x.v);
const soma = xs => xs.reduce((s, x) => s + x.v, 0);
const totais = xs => { const r = soma(xs.filter(x => x.it.tipo === 'receita')), d = soma(xs.filter(x => x.it.tipo === 'despesa')); return { r, d, s: r - d }; };
const sinal = v => v < 0 ? 'neg' : 'pos';
function agrupa(xs, chave) {
  const g = {}; xs.forEach(x => { const k = chave(x.it); (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([k, ys]) => [k, soma(ys), ys]).sort((a, b) => b[1] - a[1]);
}
const filtroPessoa = ctx => `<select data-f="pessoa"><option value="">Todos</option>${pessoas(ctx).map(([v, n]) => `<option value="${esc(v)}" ${f.pessoa === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
const vazio = () => state.ok && !state.itens.length ? `<div class="card"><p class="muted">Nada cadastrado ainda. Use a aba Cadastro.</p></div>` : '';

export function renderBalanco(el, ctx) {
  const xs = doMes(f.mes, f.pessoa), t = totais(xs);
  const porCat = tipo => {
    const gs = agrupa(xs.filter(x => x.it.tipo === tipo), it => it.categoria || 'Sem categoria'), tot = soma(xs.filter(x => x.it.tipo === tipo)) || 1;
    if (!gs.length) return '<p class="muted">Nada neste mês.</p>';
    return `<ul class="list cats">${gs.map(([k, v, ys]) => `<li><details><summary><span>${esc(k)}</span><span class="val">${brl(v)}</span></summary>
      <div class="bar"><i class="${tipo}" style="width:${Math.round(v / tot * 100)}%"></i></div>
      <ul class="sub">${ys.sort((a, b) => b.v - a.v).map(y => `<li><span>${esc(y.it.descricao)} <small>${esc(nomePessoa(y.it.pessoa))}</small></span><span class="val">${brl(y.v)}</span></li>`).join('')}</ul></details></li>`).join('')}</ul>`;
  };
  const porPessoa = f.pessoa ? '' : `<div class="card"><h2>Por pessoa</h2><table class="tab"><tr><th></th><th>Receitas</th><th>Despesas</th><th>Saldo</th></tr>
    ${pessoas(ctx).map(([p, n]) => { const tt = totais(xs.filter(x => x.it.pessoa === p)); return tt.r || tt.d ? `<tr><td>${esc(n)}</td><td>${brl(tt.r)}</td><td>${brl(tt.d)}</td><td class="${sinal(tt.s)}">${brl(tt.s)}</td></tr>` : ''; }).join('')}</table></div>`;
  el.innerHTML = `
    <div class="card">
      <div class="mesnav"><button type="button" data-m="-1">◀</button><b>${nomeMes(f.mes, true)}</b><button type="button" data-m="1">▶</button></div>
      <div class="row">${filtroPessoa(ctx)}${f.mes !== mesAtual() ? '<button type="button" data-m="0">Hoje</button>' : ''}</div>
      <div class="tots"><div><small>Receitas</small><b class="pos">${brl(t.r)}</b></div><div><small>Despesas</small><b class="neg">${brl(t.d)}</b></div><div><small>Saldo</small><b class="${sinal(t.s)}">${brl(t.s)}</b></div></div>
    </div>${vazio()}
    <div class="card"><h2>Despesas por categoria</h2>${porCat('despesa')}</div>
    <div class="card"><h2>Receitas por categoria</h2>${porCat('receita')}</div>
    ${porPessoa}`;
  el.onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const n = Number(b.dataset.m); f.mes = n ? somaMes(f.mes, n) : mesAtual(); renderBalanco(el, ctx);
  };
  el.onchange = e => { if (e.target.dataset.f === 'pessoa') { f.pessoa = e.target.value; renderBalanco(el, ctx); } };
}

export function renderMeses(el, ctx) {
  const hoje = mesAtual(); let acum = 0;
  const linhas = Array.from({ length: 12 }, (_, k) => {
    const m = somaMes(hoje, k), xs = doMes(m, f.pessoa), t = totais(xs); acum += t.s;
    // o que não é mensal explica a variação do mês (anuais, parcelas, únicas)
    const extras = xs.filter(x => x.it.rec?.tipo !== 'mensal' && x.it.tipo === 'despesa').map(x => x.it.descricao);
    return { m, ...t, acum, extras };
  });
  const max = Math.max(1, ...linhas.map(l => Math.max(l.r, l.d)));
  el.innerHTML = `
    <div class="card"><div class="row"><h2 style="margin:0;align-self:center">Próximos 12 meses</h2>${filtroPessoa(ctx)}</div>
      <p class="muted">Saldo previsto de cada mês (receitas − despesas) e o acumulado desde ${nomeMes(hoje)}.</p></div>${vazio()}
    <div class="card"><ul class="list meses">${linhas.map(l => `<li data-mes="${l.m}">
      <div class="mtop"><b>${nomeMes(l.m)}</b><span class="val ${sinal(l.s)}">${brl(l.s)}</span></div>
      <div class="bar"><i class="receita" style="width:${Math.round(l.r / max * 100)}%"></i></div>
      <div class="bar"><i class="despesa" style="width:${Math.round(l.d / max * 100)}%"></i></div>
      <small>+${brl(l.r)} · −${brl(l.d)} · acumulado <span class="${sinal(l.acum)}">${brl(l.acum)}</span>${l.extras.length ? `<br>${esc(l.extras.join(', '))}` : ''}</small>
    </li>`).join('')}</ul></div>`;
  el.onchange = e => { if (e.target.dataset.f === 'pessoa') { f.pessoa = e.target.value; renderMeses(el, ctx); } };
  // tocar num mês abre o balanço dele
  el.onclick = e => { const li = e.target.closest('[data-mes]'); if (li) { f.mes = li.dataset.mes; document.querySelector('#tabs [data-v=balanco]').click(); } };
}
