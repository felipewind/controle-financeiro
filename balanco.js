// Telas de Balanço do mês e Próximos 12 meses (calculadas a partir de fin_itens).
import { esc } from './firebase.js';
import { state, brl, mesAtual, somaMes, nomeMes, valorNoMes } from './dados.js';

const f = { mes: mesAtual() };
const abertos = new Set(); // categorias abertas ('tipo|categoria'), mantidas ao atualizar a tela
const doMes = m => state.itens
  .map(it => ({ it, v: valorNoMes(it, m) })).filter(x => x.v);
const soma = xs => xs.reduce((s, x) => s + x.v, 0);
const totais = xs => { const r = soma(xs.filter(x => x.it.tipo === 'receita')), d = soma(xs.filter(x => x.it.tipo === 'despesa')); return { r, d, s: r - d }; };
const sinal = v => v < 0 ? 'neg' : 'pos';
function agrupa(xs, chave) {
  const g = {}; xs.forEach(x => { const k = chave(x.it); (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([k, ys]) => [k, soma(ys), ys]).sort((a, b) => b[1] - a[1]);
}
const vazio = () => state.ok && !state.itens.length ? `<div class="card"><p class="muted">Nada cadastrado ainda. Use a aba Cadastro.</p></div>` : '';

export function renderBalanco(el, ctx) {
  const xs = doMes(f.mes), t = totais(xs);
  const porCat = tipo => {
    const gs = agrupa(xs.filter(x => x.it.tipo === tipo), it => it.categoria || 'Sem categoria'), tot = soma(xs.filter(x => x.it.tipo === tipo)) || 1;
    if (!gs.length) return '<p class="muted">Nada neste mês.</p>';
    return `<ul class="list cats">${gs.map(([k, v, ys]) => `<li><details data-k="${esc(tipo + '|' + k)}" ${abertos.has(tipo + '|' + k) ? 'open' : ''}><summary><span><i class="seta">▸</i>${esc(k)} <small class="muted">(${ys.length})</small></span><span class="val">${brl(v)}</span></summary>
      <div class="bar"><i class="${tipo}" style="width:${Math.round(v / tot * 100)}%"></i></div>
      <ul class="sub">${ys.sort((a, b) => b.v - a.v).map(y => `<li><span>${esc(y.it.descricao)}</span><span class="val">${brl(y.v)}</span></li>`).join('')}</ul></details></li>`).join('')}</ul>`;
  };
  el.innerHTML = `
    <div class="card">
      <div class="mesnav"><button type="button" data-m="-1">◀</button><b>${nomeMes(f.mes, true)}</b><button type="button" data-m="1">▶</button></div>
      ${f.mes !== mesAtual() ? '<div class="btns"><button type="button" data-m="0">Voltar para o mês atual</button></div>' : ''}
      <div class="tots"><div><small>Receitas</small><b class="pos">${brl(t.r)}</b></div><div><small>Despesas</small><b class="neg">${brl(t.d)}</b></div><div><small>Saldo</small><b class="${sinal(t.s)}">${brl(t.s)}</b></div></div>
      ${t.s < 0 ? `<p class="alerta">⚠️ No Plano, as despesas passam as receitas em ${brl(-t.s)} neste mês. Vale ajustar.</p>` : ''}
    </div>${vazio()}
    ${['despesa', 'receita'].map(tp => {
      const ks = [...new Set(xs.filter(x => x.it.tipo === tp).map(x => tp + '|' + (x.it.categoria || 'Sem categoria')))], todos = ks.length && ks.every(k => abertos.has(k));
      return `<div class="card"><div class="cab"><h2>${tp === 'despesa' ? 'Despesas' : 'Receitas'} por categoria</h2>${ks.length ? `<button type="button" data-tudo="${tp}">${todos ? 'Ocultar itens' : 'Ver todos os itens'}</button>` : ''}</div>${porCat(tp)}</div>`;
    }).join('')}`;
  el.querySelectorAll('details').forEach(d => d.ontoggle = () => abertos[d.open ? 'add' : 'delete'](d.dataset.k));
  el.onclick = e => {
    const t = e.target.closest('[data-tudo]');
    if (t) {
      const ds = [...el.querySelectorAll(`details[data-k^="${t.dataset.tudo}|"]`)], abrir = !ds.every(d => d.open);
      ds.forEach(d => abertos[abrir ? 'add' : 'delete'](d.dataset.k)); return renderBalanco(el, ctx);
    }
    const b = e.target.closest('[data-m]'); if (!b) return;
    const n = Number(b.dataset.m); f.mes = n ? somaMes(f.mes, n) : mesAtual(); renderBalanco(el, ctx);
  };
}

export function renderMeses(el, ctx) {
  const hoje = mesAtual(); let acum = 0;
  const linhas = Array.from({ length: 12 }, (_, k) => {
    const m = somaMes(hoje, k), xs = doMes(m), t = totais(xs); acum += t.s;
    // o que não é mensal explica a variação do mês (anuais, parcelas, únicas)
    const extras = xs.filter(x => x.it.rec?.tipo !== 'mensal' && x.it.tipo === 'despesa').map(x => x.it.descricao);
    return { m, ...t, acum, extras };
  });
  const max = Math.max(1, ...linhas.map(l => Math.max(l.r, l.d)));
  el.innerHTML = `
    <div class="card"><h2>Próximos 12 meses</h2>
      <p class="muted">Saldo previsto de cada mês (receitas − despesas) e o acumulado desde ${nomeMes(hoje)}.</p>
      ${(n => n.length ? `<p class="alerta">⚠️ Despesa maior que a receita em ${n.length} ${n.length > 1 ? 'meses' : 'mês'}: ${n.map(l => nomeMes(l.m)).join(', ')}.</p>` : '')(linhas.filter(l => l.s < 0))}</div>${vazio()}
    <div class="card"><ul class="list meses">${linhas.map(l => `<li data-mes="${l.m}" class="${l.s < 0 ? 'falta' : ''}">
      <div class="mtop"><b>${l.s < 0 ? '⚠️ ' : ''}${nomeMes(l.m)}</b><span class="val ${sinal(l.s)}">${brl(l.s)}</span></div>
      <div class="bar"><i class="receita" style="width:${Math.round(l.r / max * 100)}%"></i></div>
      <div class="bar"><i class="despesa" style="width:${Math.round(l.d / max * 100)}%"></i></div>
      <small>+${brl(l.r)} · −${brl(l.d)} · acumulado <span class="${sinal(l.acum)}">${brl(l.acum)}</span>${l.extras.length ? `<br>${esc(l.extras.join(', '))}` : ''}</small>
    </li>`).join('')}</ul></div>`;
  // tocar num mês abre o balanço dele
  el.onclick = e => { const li = e.target.closest('[data-mes]'); if (li) { f.mes = li.dataset.mes; document.querySelector('#tabs [data-v=balanco]').click(); } };
}
