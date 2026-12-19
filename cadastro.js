// Tela de cadastro: receitas e despesas fixas (grupos/{g}/fin_itens) e categorias/nomes (fin_config/geral).
import { esc } from './firebase.js';
import { exportarExcel } from './xlsx.js';
import { state, categorias, pessoas, nomePessoa, brl, centavos, paraTexto, mesAtual, somaMes, nomeMes, fimEfetivo, descRec, REC, CATS_PADRAO } from './dados.js';

let ctx = null, toast = () => {}, filtro = { pessoa: '', encerrados: false };
const $ = s => document.querySelector(s);
const col = () => ctx.fs.collection(ctx.db, 'grupos', ctx.grupoId, 'fin_itens');
const ref = id => ctx.fs.doc(ctx.db, 'grupos', ctx.grupoId, 'fin_itens', id);
const cfgRef = () => ctx.fs.doc(ctx.db, 'grupos', ctx.grupoId, 'fin_config', 'geral');
const carimbo = () => ({ atualizadoEm: ctx.fs.serverTimestamp(), por: ctx.email });
const salvarCfg = v => ctx.fs.setDoc(cfgRef(), v, { merge: true }).catch(ctx.fail);
const mesOk = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '');

export function renderCadastro(el, c, t) {
  ctx = c; toast = t;
  const hoje = mesAtual();
  const vis = state.itens.filter(it => (!filtro.pessoa || it.pessoa === filtro.pessoa)
    && (filtro.encerrados || !(fimEfetivo(it) && fimEfetivo(it) < hoje)));
  const lista = tipo => {
    const xs = vis.filter(it => it.tipo === tipo).sort((a, b) => (a.categoria || '').localeCompare(b.categoria || '') || a.descricao.localeCompare(b.descricao));
    if (!xs.length) return `<p class="muted">Nada cadastrado.</p>`;
    return `<ul class="list itens">${xs.map(it => {
      const f = fimEfetivo(it), enc = f && f < hoje, fut = it.rec?.inicio > hoje;
      return `<li data-id="${it.id}" class="${enc ? 'enc' : ''}"><span><b>${esc(it.descricao)}</b>
        <small>${esc(descRec(it))} · ${esc(it.categoria || '')} · ${esc(nomePessoa(it.pessoa))}${fut && it.rec.tipo !== 'unica' ? ` · a partir de ${nomeMes(it.rec.inicio)}` : ''}${f && it.rec.tipo !== 'unica' ? ` · ${enc ? 'encerrado em' : 'até'} ${nomeMes(f)}` : ''}</small></span>
        <span class="val ${tipo}">${brl(it.valor)}</span></li>`;
    }).join('')}</ul>`;
  };
  el.innerHTML = `
    <div class="card">
      <div class="btns"><button type="button" class="primary" data-act="novo" data-tipo="receita">+ Receita</button><button type="button" class="primary" data-act="novo" data-tipo="despesa">+ Despesa</button><button type="button" data-act="excel">⬇ Exportar Excel</button></div>
      <div class="row"><select data-f="pessoa"><option value="">Todas as pessoas</option>${pessoas(ctx).map(([v, n]) => `<option value="${esc(v)}" ${filtro.pessoa === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <label class="chk"><input type="checkbox" data-f="encerrados" ${filtro.encerrados ? 'checked' : ''}> Encerrados</label></div>
    </div>
    <div class="card"><h2>Receitas</h2>${lista('receita')}</div>
    <div class="card"><h2>Despesas</h2>${lista('despesa')}</div>
    <div class="card"><h2>Categorias</h2>
      ${['despesa', 'receita'].map(tp => `<h3>${tp === 'despesa' ? 'Despesa' : 'Receita'}</h3>
        <div class="chips">${categorias(tp).map(cat => `<span class="chip">${esc(cat)}<button type="button" class="del" data-act="rmCat" data-tipo="${tp}" data-c="${esc(cat)}">✕</button></span>`).join('')}</div>
        <div class="row"><input id="cat-${tp}" placeholder="Nova categoria" autocomplete="off"><button type="button" data-act="addCat" data-tipo="${tp}">Adicionar</button></div>`).join('')}
      <div class="btns"><button type="button" data-act="resetCat">Restaurar padrão</button></div>
    </div>
    <div class="card"><h2>Nomes das pessoas</h2>
      ${(ctx.grupo?.membros || []).map(e => `<div class="row"><span class="lbl">${esc(e)}</span><input data-nome="${esc(e)}" value="${esc(nomePessoa(e))}"></div>`).join('')}
    </div>`;
  el.onclick = clique; el.onchange = muda;
}

function muda(e) {
  const t = e.target;
  if (t.dataset.f === 'pessoa') { filtro.pessoa = t.value; renderCadastro(t.closest('section'), ctx, toast); }
  if (t.dataset.f === 'encerrados') { filtro.encerrados = t.checked; renderCadastro(t.closest('section'), ctx, toast); }
  if (t.dataset.nome) { const v = t.value.trim(); if (v) salvarCfg({ nomes: { [t.dataset.nome]: v } }); }
}

function clique(e) {
  const li = e.target.closest('li[data-id]');
  if (li) return abrir(state.itens.find(x => x.id === li.dataset.id));
  const b = e.target.closest('[data-act]'); if (!b) return;
  const tp = b.dataset.tipo;
  switch (b.dataset.act) {
    case 'novo': abrir({ tipo: tp }); break;
    case 'excel': if (!state.itens.length) toast('Nada cadastrado para exportar.'); else exportarExcel(ctx.grupo?.nome); break;
    case 'addCat': {
      const i = $('#cat-' + tp), v = i.value.trim(); if (!v) break;
      if (categorias(tp).includes(v)) { toast('Categoria já existe'); break; }
      salvarCfg({ categorias: { [tp]: [...categorias(tp), v] } }); break;
    }
    case 'rmCat': if (confirm(`Remover a categoria "${b.dataset.c}"? Itens já cadastrados mantêm o nome.`)) salvarCfg({ categorias: { [tp]: categorias(tp).filter(x => x !== b.dataset.c) } }); break;
    case 'resetCat': if (confirm('Voltar às categorias padrão?')) salvarCfg({ categorias: CATS_PADRAO }); break;
  }
}

/* ---------- formulário ---------- */
function dlg() {
  let d = $('#itemDlg'); if (d) return d;
  d = document.createElement('dialog'); d.id = 'itemDlg';
  document.body.append(d);
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  return d;
}

function abrir(it) {
  const novo = !it.id, r = it.rec || { tipo: 'mensal', inicio: mesAtual() }, d = dlg();
  const cats = categorias(it.tipo), catAtual = it.categoria || '';
  const opt = (v, n, sel) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(n)}</option>`;
  d.innerHTML = `<form method="dialog" class="form">
    <h2>${novo ? 'Nova' : 'Editar'} ${it.tipo === 'receita' ? 'receita' : 'despesa'}</h2>
    <label>Descrição<input name="descricao" required value="${esc(it.descricao || '')}" autocomplete="off"></label>
    <label>Valor${'' /* parcela */}<input name="valor" required inputmode="decimal" placeholder="0,00" value="${it.valor != null ? paraTexto(it.valor) : ''}"></label>
    <div class="row">
      <label>Pessoa<select name="pessoa">${pessoas(ctx).map(([v, n]) => opt(v, n, it.pessoa || 'casa')).join('')}</select></label>
      <label>Categoria<select name="categoria">${(cats.includes(catAtual) || !catAtual ? cats : [catAtual, ...cats]).map(cat => opt(cat, cat, catAtual || cats[0])).join('')}</select></label>
    </div>
    <div class="row">
      <label>Repete<select name="rtipo">${Object.entries(REC).map(([v, n]) => opt(v, n, r.tipo)).join('')}</select></label>
      <label>Dia <small>(opcional)</small><input name="dia" type="number" min="1" max="31" value="${r.dia || ''}"></label>
    </div>
    <div class="row">
      <label><span data-l="inicio">Início</span><input name="inicio" type="month" required value="${r.inicio || mesAtual()}"></label>
      <label data-r="anual">Mês do ano<select name="mes">${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map((n, k) => opt(String(k + 1), n, String(r.mes || Number((r.inicio || mesAtual()).slice(5))))).join('')}</select></label>
      <label data-r="parcelas">Parcelas<input name="parcelas" type="number" min="1" value="${r.parcelas || ''}"></label>
      <label data-r="fim">Fim <small>(opcional)</small><input name="fim" type="month" value="${r.fim || ''}"></label>
    </div>
    <p class="muted" data-r="parcelas">Valor = valor de cada parcela.</p>
    <label>Observação<input name="obs" value="${esc(it.obs || '')}" autocomplete="off"></label>
    <div class="btns">
      <button type="submit" class="primary" value="salvar">Salvar</button>
      <button type="button" data-a="cancel">Cancelar</button>
    </div>
    ${novo ? '' : `<div class="btns">
      ${['mensal', 'anual'].includes(r.tipo) ? '<button type="button" data-a="reajustar">📈 Reajustar</button>' : ''}
      ${r.tipo !== 'unica' ? '<button type="button" data-a="encerrar">⏹️ Encerrar</button>' : ''}
      <button type="button" class="danger" data-a="excluir">🗑️ Excluir</button></div>`}
  </form>`;
  const f = d.querySelector('form');
  const ajusta = () => {
    const t = f.rtipo.value;
    f.querySelectorAll('[data-r]').forEach(x => x.classList.toggle('hidden', !(x.dataset.r === t || (x.dataset.r === 'fim' && (t === 'mensal' || t === 'anual')))));
    f.querySelector('[data-l="inicio"]').textContent = t === 'unica' ? 'Mês' : t === 'parcelas' ? '1ª parcela' : 'Início';
    f.parcelas.required = t === 'parcelas';
  };
  f.rtipo.onchange = ajusta; ajusta();
  f.onsubmit = e => {
    e.preventDefault();
    const v = lerForm(f, it); if (!v) return;
    if (novo) ctx.fs.addDoc(col(), { ...v, ativo: true, ...carimbo() }).catch(ctx.fail);
    else ctx.fs.setDoc(ref(it.id), { ...v, ...carimbo() }).catch(ctx.fail);
    d.close();
  };
  f.onclick = e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === 'cancel') d.close();
    if (a === 'excluir' && confirm(`Excluir "${it.descricao}"? Isso apaga também o histórico dele. Para parar de contar a partir de um mês, use Encerrar.`)) { ctx.fs.deleteDoc(ref(it.id)).catch(ctx.fail); d.close(); }
    if (a === 'encerrar') {
      const m = prompt('Último mês em que conta (AAAA-MM):', mesAtual()); if (m == null) return;
      if (!mesOk(m) || m < r.inicio) return toast('Mês inválido');
      ctx.fs.updateDoc(ref(it.id), { 'rec.fim': m, ...carimbo() }).catch(ctx.fail); d.close();
    }
    if (a === 'reajustar') {
      const nv = centavos(prompt('Novo valor:', paraTexto(it.valor)) ?? ''); if (!Number.isFinite(nv)) return;
      const m = prompt('A partir de qual mês (AAAA-MM)?', mesAtual()); if (m == null) return;
      if (!mesOk(m)) return toast('Mês inválido');
      if (m <= r.inicio) ctx.fs.updateDoc(ref(it.id), { valor: nv, ...carimbo() }).catch(ctx.fail);
      else {
        // preserva o histórico: encerra o atual no mês anterior e cria outro a partir do mês novo
        const { id, atualizadoEm, por, ...resto } = it;
        ctx.fs.updateDoc(ref(id), { 'rec.fim': somaMes(m, -1), ...carimbo() }).catch(ctx.fail);
        ctx.fs.addDoc(col(), { ...resto, valor: nv, rec: { ...r, inicio: m }, ...carimbo() }).catch(ctx.fail);
      }
      toast('Reajuste salvo'); d.close();
    }
  };
  d.showModal();
}

function lerForm(f, it) {
  const valor = centavos(f.valor.value);
  if (!Number.isFinite(valor) || valor <= 0) { toast('Valor inválido'); return null; }
  const t = f.rtipo.value, inicio = f.inicio.value;
  if (!mesOk(inicio)) { toast('Mês de início inválido'); return null; }
  const rec = { tipo: t, inicio };
  const dia = parseInt(f.dia.value); if (dia >= 1 && dia <= 31) rec.dia = dia;
  if (t === 'anual') rec.mes = Number(f.mes.value);
  if (t === 'parcelas') { rec.parcelas = parseInt(f.parcelas.value); if (!(rec.parcelas >= 1)) { toast('Informe as parcelas'); return null; } }
  if ((t === 'mensal' || t === 'anual') && f.fim.value) {
    if (!mesOk(f.fim.value) || f.fim.value < inicio) { toast('Fim antes do início'); return null; }
    rec.fim = f.fim.value;
  }
  const v = { tipo: it.tipo, descricao: f.descricao.value.trim(), valor, pessoa: f.pessoa.value, categoria: f.categoria.value, rec, ativo: it.ativo !== false };
  if (f.obs.value.trim()) v.obs = f.obs.value.trim();
  return v;
}
