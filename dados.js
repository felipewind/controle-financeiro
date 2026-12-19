// Dados do financeiro no grupo (grupos/{g}/fin_*), formatação e recorrência.
export const CATS_PADRAO = {
  despesa: ['Moradia', 'Contas da casa', 'Mercado', 'Alimentação fora', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Assinaturas', 'Compras', 'Outros'],
  receita: ['Salário', 'Outras receitas'],
};
export const REC = { mensal: 'Mensal', anual: 'Anual', parcelas: 'Parcelado', unica: 'Única' };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const state = { itens: [], config: {}, ok: false };
let unsubs = [], onChange = () => {};

export function assinar(ctx, cb) {
  unsubs.forEach(u => u()); unsubs = []; state.itens = []; state.config = {}; state.ok = false; onChange = cb;
  if (!ctx) return;
  const { fs, db, grupoId, fail } = ctx;
  unsubs.push(fs.onSnapshot(fs.collection(db, 'grupos', grupoId, 'fin_itens'), s => {
    state.itens = s.docs.map(d => ({ id: d.id, ...d.data() })); state.ok = true; onChange();
  }, fail));
  unsubs.push(fs.onSnapshot(fs.doc(db, 'grupos', grupoId, 'fin_config', 'geral'), s => {
    state.config = s.exists() ? s.data() : {}; onChange();
  }, fail));
}

export const categorias = tipo => state.config.categorias?.[tipo] || CATS_PADRAO[tipo];

// Pessoas: membros do grupo + casa. Nome curto editável em fin_config/geral.nomes
export function pessoas(ctx) {
  const ms = ctx?.grupo?.membros || [];
  return [...ms.map(e => [e, nomePessoa(e)]), ['casa', 'Casa']];
}
export function nomePessoa(p) {
  if (p === 'casa') return 'Casa';
  const n = state.config.nomes?.[p];
  if (n) return n;
  const s = String(p).split('@')[0]; return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ---------- valores ---------- */
const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = c => fmt.format((c || 0) / 100);
export function centavos(txt) {
  let s = String(txt).trim().replace(/[R$\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.234
  const v = Math.round(parseFloat(s) * 100);
  return Number.isFinite(v) ? v : NaN;
}
export const paraTexto = c => (c / 100).toFixed(2).replace('.', ',');

/* ---------- meses 'YYYY-MM' ---------- */
export const mesAtual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export function somaMes(m, n) {
  const [y, mm] = m.split('-').map(Number), t = y * 12 + mm - 1 + n;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`;
}
export const difMes = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + m2 - m1; };
export const nomeMes = (m, longo) => { const [y, mm] = m.split('-'); return `${MESES[mm - 1]}${longo ? '/' + y : '/' + y.slice(2)}`; };

/* ---------- recorrência ---------- */
// último mês em que o item ainda ocorre (null = sem fim)
export function fimEfetivo(it) {
  const r = it.rec || {};
  let f = r.fim || null;
  if (r.tipo === 'unica') f = r.inicio;
  if (r.tipo === 'parcelas') { const p = somaMes(r.inicio, (r.parcelas || 1) - 1); f = f && f < p ? f : p; }
  return f;
}
// valor (centavos) que o item tem no mês m, ou 0
export function valorNoMes(it, m) {
  const r = it.rec || {};
  if (it.ativo === false || !r.inicio || m < r.inicio) return 0;
  const f = fimEfetivo(it); if (f && m > f) return 0;
  if (r.tipo === 'anual') return Number(m.slice(5)) === Number(r.mes || r.inicio.slice(5)) ? it.valor : 0;
  return it.valor;
}
export function descRec(it) {
  const r = it.rec || {}, dia = r.dia ? `, dia ${r.dia}` : '';
  switch (r.tipo) {
    case 'anual': return `Anual em ${MESES[(r.mes || Number(r.inicio.slice(5))) - 1]}${dia}`;
    case 'parcelas': { const n = difMes(r.inicio, mesAtual()) + 1; return `${r.parcelas}x desde ${nomeMes(r.inicio)}${n >= 1 && n <= r.parcelas ? ` (${n}/${r.parcelas})` : ''}${dia}`; }
    case 'unica': return `Única em ${nomeMes(r.inicio)}${dia}`;
    default: return `Mensal${dia}`;
  }
}
