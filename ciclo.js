// Aba "Próximo dia 20": foto do ciclo (dia 21 ao dia 20) em grupos/{g}/fin_ciclos/{AAAA-MM do dia 20}.
// { saldo, cartoes: { visa, master }, pagos: { itemId: true }, extras: [{ id, descricao, valor, tipo }], resultado, atualizadoEm, por }
import { esc } from './firebase.js';
import { state, brl, centavos, paraTexto, mesAtual, somaMes, nomeMes, valorNoMes } from './dados.js';

export const DIA = 20;
export const CARTOES = [['visa', 'Visa'], ['master', 'Mastercard']];
let sel = null; // ciclo escolhido (null = atual)

// mês do próximo dia 20 (hoje até o dia 20 = este mês; depois = mês que vem)
export const cicloAtual = () => new Date().getDate() <= DIA ? mesAtual() : somaMes(mesAtual(), 1);
const dataCiclo = m => `21/${nomeMes(somaMes(m, -1)).split('/')[0]} a ${DIA}/${nomeMes(m)}`;

// itens do Plano que caem no ciclo: dia > 20 conta para o ciclo seguinte; sem dia conta no próprio mês
export function itensDoCiclo(m) {
  const r = [];
  for (const it of state.itens) for (const x of [somaMes(m, -1), m]) {
    const v = valorNoMes(it, x), dia = it.rec?.dia || 0;
    if (v && (dia > DIA ? somaMes(x, 1) : x) === m) r.push({ it, v, ord: x + String(dia || 99).padStart(2, '0'), quando: dia ? `${String(dia).padStart(2, '0')}/${x.slice(5)}` : '' });
  }
  return r.sort((a, b) => a.ord.localeCompare(b.ord) || a.it.descricao.localeCompare(b.it.descricao));
}

export function calcula(m) {
  const c = state.ciclos[m] || {}, xs = itensDoCiclo(m);
  const soma = (arr, tipo) => arr.filter(x => x.tipo === tipo).reduce((s, x) => s + x.valor, 0);
  // pago/recebido já está no saldo; item no cartão já está no total do cartão
  const plano = xs.filter(x => !c.pagos?.[x.it.id] && !x.it.cartao).map(x => ({ tipo: x.it.tipo, valor: x.v }));
  const extras = c.extras || [];
  const cart = CARTOES.reduce((s, [k]) => s + (c.cartoes?.[k] || 0), 0);
  const entra = soma(plano, 'receita') + soma(extras, 'receita'), sai = soma(plano, 'despesa') + soma(extras, 'despesa');
  return { c, xs, saldo: c.saldo || 0, entra, sai, cart, resultado: (c.saldo || 0) + entra - sai - cart };
}

export function renderCiclo(el, ctx, toast) {
  const atual = cicloAtual(), m = sel || atual, k = calcula(m), c = k.c;
  const ref = () => ctx.fs.doc(ctx.db, 'grupos', ctx.grupoId, 'fin_ciclos', m);
  const salva = v => {
    const novo = { ...c, ...v, cartoes: { ...c.cartoes, ...v.cartoes }, pagos: { ...c.pagos, ...v.pagos } };
    state.ciclos[m] = novo; // resultado calculado com a foto nova
    ctx.fs.setDoc(ref(), { ...v, resultado: calcula(m).resultado, atualizadoEm: ctx.fs.serverTimestamp(), por: ctx.email }, { merge: true }).catch(ctx.fail);
  };
  const quando = c.atualizadoEm?.toDate ? c.atualizadoEm.toDate() : c.atualizadoEm ? new Date(c.atualizadoEm) : null;
  const dias = quando ? Math.floor((Date.now() - quando) / 864e5) : null;
  const campo = (id, rot, v) => `<label class="campo"><span>${rot}</span><input data-c="${id}" inputmode="decimal" placeholder="0,00" value="${v ? paraTexto(v) : ''}"></label>`;
  const linha = (rot, v, cls = '') => `<li><span>${rot}</span><span class="val ${cls}">${brl(v)}</span></li>`;
  el.innerHTML = `
    <div class="card">
      <div class="mesnav"><button type="button" data-m="-1">◀</button><b>Dia ${DIA}/${nomeMes(m, true)}</b><button type="button" data-m="1">▶</button></div>
      <p class="muted center">Ciclo de ${dataCiclo(m)}${m !== atual ? ' · <a href="#" data-m="0">voltar ao atual</a>' : ''}</p>
      <div class="resultado ${k.resultado < 0 ? 'neg' : 'pos'}">${k.resultado < 0 ? `Faltam ${brl(-k.resultado)}` : `Sobram ${brl(k.resultado)}`}</div>
      <p class="muted center">${k.resultado < 0 ? `Seria preciso cortar ${brl(-k.resultado)} até o dia ${DIA}.` : `Previsto para o dia ${DIA}, depois de pagar tudo.`}</p>
      <p class="muted center">${quando ? `Atualizado ${dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`}${dias > 7 ? ' ⚠️ foto antiga' : ''}` : 'Ainda sem foto para este ciclo.'}</p>
    </div>
    <div class="card"><h2>Foto de hoje</h2>
      ${campo('saldo', 'Saldo da conta corrente', c.saldo)}
      ${CARTOES.map(([id, n]) => campo('cartao.' + id, `${n}: total já lançado para o dia ${DIA}`, c.cartoes?.[id])).join('')}
    </div>
    <div class="card"><h2>Checklist do ciclo</h2>
      ${k.xs.length ? `<p class="muted">Marque o que já foi pago ou recebido (isso já está no saldo da conta).</p><ul class="list ciclo">${k.xs.map(x => {
        const ok = !!c.pagos?.[x.it.id];
        return x.it.cartao ? `<li class="enc"><span>💳 ${esc(x.it.descricao)} <small>${x.quando} · no cartão</small></span><span class="val">${brl(x.v)}</span></li>`
          : `<li class="${ok ? 'enc' : ''}"><label class="chk"><input type="checkbox" data-p="${x.it.id}" ${ok ? 'checked' : ''}></label><span>${esc(x.it.descricao)} <small>${x.quando}${ok ? (x.it.tipo === 'receita' ? ' · recebido' : ' · pago') : ''}</small></span><span class="val ${x.it.tipo}">${x.it.tipo === 'receita' ? '+' : '−'}${brl(x.v)}</span></li>`;
      }).join('')}</ul>` : '<p class="muted">Nada do Plano cai neste ciclo.</p>'}
    </div>
    <div class="card"><div class="cab"><h2>Extras</h2><span><button type="button" data-x="receita">+ Entrada</button> <button type="button" data-x="despesa">+ Saída</button></span></div>
      ${(c.extras || []).length ? `<ul class="list">${c.extras.map(x => `<li><span>${esc(x.descricao)}</span><span class="val ${x.tipo}">${x.tipo === 'receita' ? '+' : '−'}${brl(x.valor)}</span><button type="button" class="del" data-rx="${x.id}">✕</button></li>`).join('')}</ul>` : '<p class="muted">Entradas ou saídas fora do Plano (bônus, despesa pontual).</p>'}
    </div>
    <div class="card"><h2>Conta</h2><ul class="list">
      ${linha('Saldo da conta', k.saldo)}${linha('+ A receber', k.entra, 'receita')}${linha('− A pagar (não pagos e extras)', k.sai, 'despesa')}${linha('− Cartões', k.cart, 'despesa')}
      ${linha(`<b>= No dia ${DIA}</b>`, k.resultado, k.resultado < 0 ? 'neg' : 'pos')}</ul></div>
    ${historico(m)}`;
  el.onchange = e => {
    if (e.target.dataset.p) { salva({ pagos: { [e.target.dataset.p]: e.target.checked } }); return renderCiclo(el, ctx, toast); }
    const id = e.target.dataset.c; if (!id) return;
    const v = e.target.value.trim() ? centavos(e.target.value) : 0;
    if (!Number.isFinite(v)) return toast('Valor inválido');
    salva(id === 'saldo' ? { saldo: v } : { cartoes: { [id.split('.')[1]]: v } });
    e.target.blur(); renderCiclo(el, ctx, toast);
  };
  el.onclick = e => {
    const b = e.target.closest('[data-m],[data-x],[data-rx],[data-h]'); if (!b) return;
    e.preventDefault();
    if (b.dataset.h) { sel = b.dataset.h === atual ? null : b.dataset.h; window.scrollTo(0, 0); }
    else if (b.dataset.m != null) { const n = Number(b.dataset.m); sel = n ? somaMes(m, n) : null; if (sel === atual) sel = null; }
    else if (b.dataset.x) {
      const tipo = b.dataset.x, d = prompt(tipo === 'receita' ? 'Entrada extra (descrição):' : 'Saída extra (descrição):'); if (!d || !d.trim()) return;
      const v = centavos(prompt('Valor:') ?? ''); if (!(v > 0)) return toast('Valor inválido');
      salva({ extras: [...(c.extras || []), { id: Date.now().toString(36), descricao: d.trim(), valor: v, tipo }] });
    } else if (confirm('Remover este extra?')) salva({ extras: (c.extras || []).filter(x => x.id !== b.dataset.rx) });
    renderCiclo(el, ctx, toast);
  };
}

// como fechou cada ciclo: resultado salvo na última atualização da foto
function historico(m) {
  const ids = Object.keys(state.ciclos).filter(id => state.ciclos[id].resultado != null).sort().reverse();
  if (!ids.length) return '';
  return `<div class="card"><h2>Histórico dos ciclos</h2><ul class="list hist">${ids.map(id => {
    const c = state.ciclos[id], d = c.atualizadoEm?.toDate ? c.atualizadoEm.toDate() : c.atualizadoEm ? new Date(c.atualizadoEm) : null;
    return `<li data-h="${id}" class="${id === m ? 'on' : ''}"><span>Dia ${DIA}/${nomeMes(id)} <small>${d ? 'foto de ' + d.toLocaleDateString('pt-BR') : ''}</small></span>
      <span class="val ${c.resultado < 0 ? 'neg' : 'pos'}">${c.resultado < 0 ? 'faltaram' : 'sobraram'} ${brl(Math.abs(c.resultado))}</span></li>`;
  }).join('')}</ul><p class="muted">O valor é o da última foto de cada ciclo.</p></div>`;
}
