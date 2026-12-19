// Balanço: visão fixa do Plano (quanto entra e sai num mês típico), calculada a partir de fin_itens.
import { esc } from './firebase.js';
import { state, brl, mesAtual, fimEfetivo, PAGADORES } from './dados.js';

const abertos = new Set(); // categorias abertas ('tipo|categoria'), mantidas ao atualizar a tela
// itens em vigor hoje, em valor mensal: anual ÷ 12; única fica de fora
export const plano = () => { const hoje = mesAtual(); return state.itens
  .filter(it => it.ativo !== false && it.rec?.inicio <= hoje && !(fimEfetivo(it) && fimEfetivo(it) < hoje) && it.rec?.tipo !== 'unica')
  .map(it => ({ it, v: it.rec.tipo === 'anual' ? Math.round(it.valor / 12) : it.valor })); };
const soma = xs => xs.reduce((s, x) => s + x.v, 0);
const totais = xs => { const r = soma(xs.filter(x => x.it.tipo === 'receita')), d = soma(xs.filter(x => x.it.tipo === 'despesa')); return { r, d, s: r - d }; };
const sinal = v => v < 0 ? 'neg' : 'pos';
function agrupa(xs, chave) {
  const g = {}; xs.forEach(x => { const k = chave(x.it); (g[k] = g[k] || []).push(x); });
  return Object.entries(g).map(([k, ys]) => [k, soma(ys), ys]).sort((a, b) => b[1] - a[1]);
}
const vazio = () => state.ok && !state.itens.length ? `<div class="card"><p class="muted">Nada cadastrado ainda. Use a aba Cadastro.</p></div>` : '';

export function renderBalanco(el, ctx) {
  const xs = plano(), t = totais(xs);
  const porCat = tipo => {
    const gs = agrupa(xs.filter(x => x.it.tipo === tipo), it => it.categoria || 'Sem categoria'), tot = soma(xs.filter(x => x.it.tipo === tipo)) || 1;
    if (!gs.length) return '<p class="muted">Nada no Plano.</p>';
    return `<ul class="list cats">${gs.map(([k, v, ys]) => `<li><details data-k="${esc(tipo + '|' + k)}" ${abertos.has(tipo + '|' + k) ? 'open' : ''}><summary><span><i class="seta">▸</i>${esc(k)} <small class="muted">(${ys.length})</small></span><span class="val">${brl(v)}</span></summary>
      <div class="bar"><i class="${tipo}" style="width:${Math.round(v / tot * 100)}%"></i></div>
      <ul class="sub">${ys.sort((a, b) => b.v - a.v).map(y => `<li><span>${esc(y.it.descricao)}${y.it.rec.tipo === 'anual' ? ` <small>anual ${brl(y.it.valor)} ÷ 12</small>` : y.it.rec.tipo === 'parcelas' ? ` <small>parcelado, até ${fimEfetivo(y.it).split('-').reverse().join('/')}</small>` : ''}</span><span class="val">${brl(y.v)}</span></li>`).join('')}</ul></details></li>`).join('')}</ul>`;
  };
  el.innerHTML = `
    <div class="card">
      <h2>Plano mensal</h2>
      <p class="muted">Quanto entra e sai por mês com o que está cadastrado hoje. Anuais entram divididas por 12; únicas ficam de fora.</p>
      <div class="tots"><div><small>Receitas</small><b class="pos">${brl(t.r)}</b></div><div><small>Despesas</small><b class="neg">${brl(t.d)}</b></div><div><small>Saldo</small><b class="${sinal(t.s)}">${brl(t.s)}</b></div></div>
      ${t.s < 0 ? `<p class="alerta">⚠️ No Plano, as despesas passam as receitas em ${brl(-t.s)} por mês. Vale ajustar.</p>` : ''}
    </div>${vazio()}
    ${['despesa', 'receita'].map(tp => {
      const ks = [...new Set(xs.filter(x => x.it.tipo === tp).map(x => tp + '|' + (x.it.categoria || 'Sem categoria')))], todos = ks.length && ks.every(k => abertos.has(k));
      return `<div class="card"><div class="cab"><h2>${tp === 'despesa' ? 'Despesas' : 'Receitas'} por categoria</h2>${ks.length ? `<button type="button" data-tudo="${tp}">${todos ? 'Ocultar itens' : 'Ver todos os itens'}</button>` : ''}</div>${porCat(tp)}</div>`;
    }).join('')}
    ${quemPaga(xs)}`;
  el.querySelectorAll('details').forEach(d => d.ontoggle = () => abertos[d.open ? 'add' : 'delete'](d.dataset.k));
  el.onclick = e => {
    const t = e.target.closest('[data-tudo]');
    if (t) {
      const ds = [...el.querySelectorAll(`details[data-k^="${t.dataset.tudo}|"]`)], abrir = !ds.every(d => d.open);
      ds.forEach(d => abertos[abrir ? 'add' : 'delete'](d.dataset.k)); renderBalanco(el, ctx);
    }
  };
}

// total das despesas do Plano por quem paga
function quemPaga(xs) {
  const ds = xs.filter(x => x.it.tipo === 'despesa'); if (!ds.length) return '';
  const nomes = [...PAGADORES, ...new Set(ds.map(x => x.it.pagador).filter(p => p && !PAGADORES.includes(p)))];
  const linhas = [...nomes.map(n => [n, ds.filter(x => x.it.pagador === n)]), ['Não definido', ds.filter(x => !x.it.pagador || !nomes.includes(x.it.pagador))]]
    .filter(([n, ys]) => ys.length || PAGADORES.includes(n));
  const tot = soma(ds) || 1;
  return `<div class="card"><h2>Quem paga as despesas</h2><ul class="list cats">${linhas.map(([n, ys]) => { const v = soma(ys), k = 'pag|' + n;
    return `<li><details data-k="${esc(k)}" ${abertos.has(k) ? 'open' : ''}><summary><span><i class="seta">▸</i>${esc(n)} <small class="muted">(${ys.length})</small></span><span class="val">${brl(v)}</span></summary>
      <div class="bar"><i class="despesa" style="width:${Math.round(v / tot * 100)}%"></i></div>
      <ul class="sub">${ys.sort((a, b) => b.v - a.v).map(y => `<li><span>${esc(y.it.descricao)}</span><span class="val">${brl(y.v)}</span></li>`).join('')}</ul></details></li>`; }).join('')}</ul>
    <p class="muted">Marque quem paga ao editar cada despesa no Cadastro.</p></div>`;
}
