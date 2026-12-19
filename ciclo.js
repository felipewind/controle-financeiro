// Aba "Próximo dia 20": foto do ciclo (dia 21 ao dia 20) em grupos/{g}/fin_ciclos/{AAAA-MM do dia 20}.
// { saldo, cartoes: { visa, master }, pagos: { itemId: true }, extras: [{ id, descricao, valor, tipo }], resultado, atualizadoEm, por }
import { esc } from './firebase.js';
import { state, PAGADORES, brl, centavos, paraTexto, mesAtual, somaMes, nomeMes, valorNoMes } from './dados.js';

export const DIA = 20;
export const CARTOES = [['visa', 'Visa'], ['master', 'Mastercard']];

// mês do próximo dia 20: a partir do dia de virada (padrão 15) já mostra o dia 20 do mês que vem
export const VIRADA = 15;
export const virada = () => state.config.virada || VIRADA;
export const cicloAtual = () => new Date().getDate() < virada() ? mesAtual() : somaMes(mesAtual(), 1);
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

// o Dia 20 é a conta do primeiro pagador (Felipe); itens de outro pagador ficam só para consulta. Sem pagador = do Felipe.
export const EU = PAGADORES[0];
const meu = it => !it.pagador || it.pagador === EU || !PAGADORES.includes(it.pagador);
export function calcula(m, ini = null) { // ini: saldo vindo do ciclo anterior (2ª aba)
  const c = state.ciclos[m] || {}, xs = itensDoCiclo(m);
  const soma = (arr, tipo) => arr.filter(x => x.tipo === tipo).reduce((s, x) => s + x.valor, 0);
  // pago/recebido já está no saldo; item no cartão já está no total do cartão
  const plano = xs.filter(x => meu(x.it) && !c.pagos?.[x.it.id] && !x.it.cartao).map(x => ({ tipo: x.it.tipo, valor: x.v }));
  const extras = c.extras || [];
  const cart = CARTOES.reduce((s, [k]) => s + (c.cartoes?.[k] || 0), 0);
  const entra = soma(plano, 'receita') + soma(extras, 'receita'), sai = soma(plano, 'despesa') + soma(extras, 'despesa');
  const saldo = ini ?? (c.saldo || 0);
  return { c, xs, saldo, entra, sai, cart, resultado: saldo + entra - sai - cart };
}

let aba = 0; // 0 = próximo dia 20, 1 = o dia 20 seguinte (começa com a sobra do primeiro)
export function renderCiclo(el, ctx, toast) {
  const m0 = cicloAtual(), m = somaMes(m0, aba), ini = aba ? calcula(m0).resultado : null, k = calcula(m, ini), c = k.c;
  const ref = () => ctx.fs.doc(ctx.db, 'grupos', ctx.grupoId, 'fin_ciclos', m);
  const salva = v => {
    const novo = { ...c, ...v, cartoes: { ...c.cartoes, ...v.cartoes }, pagos: { ...c.pagos, ...v.pagos } };
    state.ciclos[m] = novo; // resultado calculado com a foto nova
    ctx.fs.setDoc(ref(), { ...v, resultado: calcula(m, ini).resultado, atualizadoEm: ctx.fs.serverTimestamp(), por: ctx.email }, { merge: true }).catch(ctx.fail);
  };
  const quando = c.atualizadoEm?.toDate ? c.atualizadoEm.toDate() : c.atualizadoEm ? new Date(c.atualizadoEm) : null;
  const dias = quando ? Math.floor((Date.now() - quando) / 864e5) : null;
  const campo = (id, rot, v) => `<label class="campo"><span>${rot}</span><input data-c="${id}" inputmode="decimal" placeholder="0,00" value="${v ? paraTexto(v) : ''}"></label>`;
  const linha = (rot, v, cls = '') => `<li><span>${rot}</span><span class="val ${cls}">${brl(v)}</span></li>`;
  el.innerHTML = `
    <div class="seg">${[0, 1].map(a => `<button type="button" data-aba="${a}" class="${a === aba ? 'on' : ''}">Dia ${DIA}/${nomeMes(somaMes(m0, a))}</button>`).join('')}</div>
    <div class="card">
      <h2 class="center">${aba ? 'Dia 20 seguinte' : 'Próximo dia 20'}: ${DIA}/${nomeMes(m, true)}</h2>
      <p class="muted center">Ciclo de ${dataCiclo(m)}</p>
      <div class="resultado ${k.resultado < 0 ? 'neg' : 'pos'}">${k.resultado < 0 ? `Faltam ${brl(-k.resultado)}` : `Sobram ${brl(k.resultado)}`}</div>
      <p class="muted center">${k.resultado < 0 ? `Seria preciso cortar ${brl(-k.resultado)} até o dia ${DIA}.` : `Previsto para o dia ${DIA}, depois de pagar tudo.`}</p>
      ${aba && !k.cart ? `<p class="alerta">Os cartões do dia ${DIA}/${nomeMes(m)} ainda estão zerados, então este valor está otimista. Coloque uma estimativa abaixo.</p>` : ''}
      <p class="muted center ${aba && !quando ? 'hidden' : ''}">${quando ? `Atualizado ${dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`}${dias > 7 ? ' ⚠️ foto antiga' : ''}` : 'Ainda sem foto para este ciclo.'}</p>
    </div>
    <div class="card"><h2>Foto de hoje</h2>
      ${aba ? `<ul class="list">${linha(`Começa com a sobra prevista do dia ${DIA}/${nomeMes(m0)}`, ini, ini < 0 ? 'neg' : 'pos')}</ul>` : campo('saldo', 'Saldo da conta corrente', c.saldo)}
      ${CARTOES.map(([id, n]) => campo('cartao.' + id, `${n}: total já lançado para o dia ${DIA}/${nomeMes(m)}${aba ? ' (ex.: parcelas)' : ''}`, c.cartoes?.[id])).join('')}
    </div>
    <div class="card"><h2>Minhas contas (${esc(EU)})</h2>
      ${k.xs.some(x => meu(x.it)) ? `<p class="muted">Marque o que já foi pago ou recebido (isso já está no saldo da conta).</p><ul class="list ciclo">${k.xs.filter(x => meu(x.it)).map(x => {
        const ok = !!c.pagos?.[x.it.id];
        return x.it.cartao ? `<li class="enc"><span>💳 ${esc(x.it.descricao)} <small>${x.quando} · no cartão</small></span><span class="val">${brl(x.v)}</span></li>`
          : `<li class="${ok ? 'enc' : ''}"><label class="chk"><input type="checkbox" data-p="${x.it.id}" ${ok ? 'checked' : ''}></label><span>${esc(x.it.descricao)} <small>${x.quando}${ok ? (x.it.tipo === 'receita' ? ' · recebido' : ' · pago') : ''}</small></span><span class="val ${x.it.tipo}">${x.it.tipo === 'receita' ? '+' : '−'}${brl(x.v)}</span></li>`;
      }).join('')}</ul>` : '<p class="muted">Nada seu do Plano cai neste ciclo.</p>'}
    </div>
    ${PAGADORES.slice(1).map(n => { const ys = k.xs.filter(x => x.it.pagador === n); if (!ys.length) return '';
      const tot = tp => ys.filter(x => x.it.tipo === tp).reduce((s, x) => s + x.v, 0), d = tot('despesa'), r = tot('receita');
      return `<div class="card"><details><summary><span><i class="seta">▸</i><b>${esc(n)}</b> <small class="muted">(conta dela, só consulta)</small></span><span class="val despesa">${brl(d)}</span></summary>
        ${r ? `<p class="muted">Receitas: ${brl(r)}</p>` : ''}
        <ul class="list ciclo">${ys.map(x => `<li><span>${x.it.cartao ? '💳 ' : ''}${esc(x.it.descricao)} <small>${x.quando}</small></span><span class="val ${x.it.tipo}">${x.it.tipo === 'receita' ? '+' : '−'}${brl(x.v)}</span></li>`).join('')}</ul>
        <p class="muted">Não entra na sua conta do dia ${DIA}.</p></details></div>`; }).join('')}
    <div class="card"><div class="cab"><h2>Extras</h2><span><button type="button" data-x="receita">+ Entrada</button> <button type="button" data-x="despesa">+ Saída</button></span></div>
      ${(c.extras || []).length ? `<ul class="list">${c.extras.map(x => `<li><span>${esc(x.descricao)}</span><span class="val ${x.tipo}">${x.tipo === 'receita' ? '+' : '−'}${brl(x.valor)}</span><button type="button" class="del" data-rx="${x.id}">✕</button></li>`).join('')}</ul>` : '<p class="muted">Entradas ou saídas fora do Plano (bônus, despesa pontual).</p>'}
    </div>
    <div class="card"><h2>Conta</h2><ul class="list">
      ${linha(aba ? `Sobra do dia ${DIA}/${nomeMes(m0)}` : 'Saldo da conta', k.saldo)}${linha('+ A receber', k.entra, 'receita')}${linha('− A pagar (não pagos e extras)', k.sai, 'despesa')}${linha('− Cartões', k.cart, 'despesa')}
      ${linha(`<b>= No dia ${DIA}</b>`, k.resultado, k.resultado < 0 ? 'neg' : 'pos')}</ul></div>
    ${aba ? '' : `<div class="card"><label class="campo"><span>Passar para o dia ${DIA} do mês seguinte a partir do dia</span><input data-virada type="number" min="1" max="${DIA}" value="${virada()}"></label>
      <p class="muted">Ex.: a partir do dia ${virada()} de cada mês, a tela já mostra o dia ${DIA} do mês que vem.</p></div>`}`;
  el.onchange = e => {
    if ('virada' in e.target.dataset) {
      const d = parseInt(e.target.value); if (!(d >= 1 && d <= DIA)) return toast(`Use um dia de 1 a ${DIA}`);
      state.config.virada = d; ctx.fs.setDoc(ctx.fs.doc(ctx.db, 'grupos', ctx.grupoId, 'fin_config', 'geral'), { virada: d }, { merge: true }).catch(ctx.fail);
      e.target.blur(); return renderCiclo(el, ctx, toast);
    }
    if (e.target.dataset.p) { salva({ pagos: { [e.target.dataset.p]: e.target.checked } }); return renderCiclo(el, ctx, toast); }
    const id = e.target.dataset.c; if (!id) return;
    const v = e.target.value.trim() ? centavos(e.target.value) : 0;
    if (!Number.isFinite(v)) return toast('Valor inválido');
    salva(id === 'saldo' ? { saldo: v } : { cartoes: { [id.split('.')[1]]: v } });
    e.target.blur(); renderCiclo(el, ctx, toast);
  };
  el.onclick = e => {
    const b = e.target.closest('[data-x],[data-rx],[data-aba]'); if (!b) return;
    if (b.dataset.aba) { aba = Number(b.dataset.aba); window.scrollTo(0, 0); }
    else if (b.dataset.x) {
      const tipo = b.dataset.x, d = prompt(tipo === 'receita' ? 'Entrada extra (descrição):' : 'Saída extra (descrição):'); if (!d || !d.trim()) return;
      const v = centavos(prompt('Valor:') ?? ''); if (!(v > 0)) return toast('Valor inválido');
      salva({ extras: [...(c.extras || []), { id: Date.now().toString(36), descricao: d.trim(), valor: v, tipo }] });
    } else if (confirm('Remover este extra?')) salva({ extras: (c.extras || []).filter(x => x.id !== b.dataset.rx) });
    renderCiclo(el, ctx, toast);
  };
}

