// Navegação, estado de login e telas.
import { startFirebase } from './firebase.js';
import { assinar } from './dados.js';
import { renderCadastro } from './cadastro.js';
import { renderBalanco } from './balanco.js';
import { renderCiclo } from './ciclo.js';

const $ = s => document.querySelector(s);
let ctx = null, lastAuth = '', view = localStorage.getItem('fin.view') || 'balanco';
if (!['balanco', 'ciclo', 'cadastro', 'conta'].includes(view)) view = 'balanco';

const app = {
  toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), 3500);
  },
  setAuth(s) {
    const k = JSON.stringify(s); if (k === lastAuth) return; lastAuth = k;
    const ok = s.ready && s.user && s.authorized;
    $('#tabs').classList.toggle('hidden', !ok);
    $('#loginBtn').classList.toggle('hidden', !s.ready || s.user);
    $('#loginMsg').textContent = !s.ready ? 'Conectando...'
      : !s.user ? 'Entre com sua conta Google para ver as finanças da casa.'
      : !s.authorized ? `A conta ${s.email} ainda não foi autorizada pelo administrador.` : '';
    if (!ok) { show(s.user ? 'conta' : 'login', true); if (s.user && !s.authorized) $('#v-login').classList.remove('hidden'); }
    else if (!s.grupo && s.loaded) show('conta');
    else show(view);
  },
  setGrupo(c) {
    const troca = (c && c.grupoId) !== (ctx && ctx.grupoId); ctx = c;
    $('#grupoNome').textContent = c && c.grupo ? '👥 ' + c.grupo.nome : '';
    if (troca) assinar(c, renderView); else renderView();
  },
};

function show(v, temp) {
  if (!temp) { view = v; localStorage.setItem('fin.view', v); }
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('hidden', s.id !== 'v-' + v));
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  renderView();
}
function renderView() {
  if (view === 'conta' || !ctx) return;
  const el = $('#v-' + view), a = document.activeElement;
  if (a && a.tagName === 'INPUT' && el.contains(a) && a.value) return; // não apaga o que está sendo digitado
  if (view === 'cadastro') renderCadastro(el, ctx, app.toast);
  else if (view === 'ciclo') renderCiclo(el, ctx, app.toast);
  else renderBalanco(el, ctx);
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.v); };
$('#ver').textContent = 'v' + APP_VERSION;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
startFirebase(app).catch(e => { console.error(e); $('#loginMsg').textContent = 'Sem conexão para carregar o app. Tente de novo mais tarde.'; });
