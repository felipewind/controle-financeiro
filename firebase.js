// Login Google, allowlist e grupos (base comum com o shopping-list; ver docs/PLANO-FUTURO.md).
// Aqui só se lê/cria/atualiza a base comum; dados do financeiro ficam em grupos/{g}/fin_*.
import { firebaseConfig, ADMIN_EMAIL, SDK_VERSION } from './config.js';

const CDN = `https://www.gstatic.com/firebasejs/${SDK_VERSION}/`;
const GRUPO_KEY = 'fin.grupo', AUTH_KEY = 'fin.autorizado.';
const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// app: { toast(msg), setGrupo(ctx|null), renderConta(html extra) }
export async function startFirebase(app) {
  const { initializeApp } = await import(CDN + 'firebase-app.js');
  const { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver,
    onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut } = await import(CDN + 'firebase-auth.js');
  const fs = await import(CDN + 'firebase-firestore.js');
  const { doc, collection, query, where, onSnapshot, getDoc, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove, serverTimestamp } = fs;

  // App com nome próprio: cache local e sessão separados do shopping-list (mesma origem github.io)
  const fb = initializeApp(firebaseConfig, 'financeiro');
  const auth = initializeAuth(fb, { persistence: [indexedDBLocalPersistence, browserLocalPersistence], popupRedirectResolver: browserPopupRedirectResolver });
  const db = fs.initializeFirestore(fb, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });

  let user = null, email = '', isAdmin = false, authorized = false, authReady = false;
  let grupos = [], grupoId = null, grupoLoaded = false, allow = [], unsubs = [];
  const fail = e => { console.error(e); app.toast('Erro: ' + (e.code || e.message)); };
  const grupo = () => grupos.find(c => c.id === grupoId);
  const ctx = () => ({ fs, db, email, isAdmin, grupoId, grupo: grupo(), fail });

  function selectGrupo(id) {
    if (id === grupoId) return;
    grupoId = id; if (id) localStorage.setItem(GRUPO_KEY, id);
    app.setGrupo(id ? ctx() : null);
  }
  function stopAll() { unsubs.forEach(u => u()); unsubs = []; grupos = []; allow = []; grupoLoaded = false; selectGrupo(null); }

  function createGrupo(nome) {
    const ref = doc(collection(db, 'grupos'));
    setDoc(ref, { nome, ownerEmail: email, membros: [email], createdAt: serverTimestamp() }).catch(fail);
    return ref.id;
  }

  async function checkAllowed() {
    if (isAdmin) return true;
    const check = getDoc(doc(db, 'allowlist', email)).then(d => { localStorage.setItem(AUTH_KEY + email, d.exists() ? '1' : ''); return d.exists(); });
    if (localStorage.getItem(AUTH_KEY + email)) { check.catch(() => {}); return true; } // já autorizado antes: entra e confere em segundo plano
    try { return await check; } catch { return false; }
  }

  onAuthStateChanged(auth, async u => {
    stopAll(); user = u; authorized = false; authReady = true;
    if (!u) return render();
    email = u.email.toLowerCase(); isAdmin = email === ADMIN_EMAIL;
    authorized = await checkAllowed();
    if (!authorized) return render();
    // grupos onde sou membro + grupos de que sou dono
    const parts = [null, null];
    const onGrupos = (k, snap) => {
      parts[k] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (!parts[0] || !parts[1]) return;
      const byId = {}; parts.flat().forEach(x => byId[x.id] = x);
      grupos = Object.values(byId).sort((a, b) => a.nome.localeCompare(b.nome));
      grupoLoaded = true;
      const c = grupo() || grupos.find(x => x.id === localStorage.getItem(GRUPO_KEY)) || grupos[0];
      if (c && c.id !== grupoId) selectGrupo(c.id);
      else if (c) app.setGrupo(ctx()); // grupo atualizado (membros, nome)
      else selectGrupo(null);
      render();
    };
    unsubs.push(onSnapshot(query(collection(db, 'grupos'), where('membros', 'array-contains', email)), s => onGrupos(0, s), fail));
    unsubs.push(onSnapshot(query(collection(db, 'grupos'), where('ownerEmail', '==', email)), s => onGrupos(1, s),
      () => onGrupos(1, { docs: [] })));
    if (isAdmin) unsubs.push(onSnapshot(collection(db, 'allowlist'), s => { allow = s.docs.map(d => d.id).sort(); render(); }, fail));
  });

  /* ---------- Login e tela de conta ---------- */
  function render() {
    app.setAuth({ ready: authReady, user: !!user, authorized, email, grupo: !!grupo(), loaded: grupoLoaded });
    const body = $('#v-conta'), a = document.activeElement;
    if (a && a.tagName === 'INPUT' && body.contains(a) && a.value) return; // não apaga o que está sendo digitado
    if (!user) { body.innerHTML = ''; return; }
    let h = `<div class="card"><p>${esc(email)}${isAdmin ? ' <b>(admin)</b>' : ''}</p>`;
    if (authorized) {
      const c = grupo();
      h += `<h3>Grupo</h3>`;
      if (c) h += `<select data-act="grupo">${grupos.map(x => `<option value="${x.id}" ${x.id === grupoId ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>`;
      else h += `<p class="muted">${grupoLoaded ? 'Você ainda não participa de nenhum grupo.' : 'Carregando...'}</p>`;
      h += `<div class="btns"><button type="button" data-act="newGrupo">+ Novo grupo</button>`;
      if (c) h += `<button type="button" data-act="renGrupo">✏️ Renomear</button>` +
        (!c.membros.includes(email) ? `<button type="button" data-act="joinGrupo">↩️ Voltar a participar</button>`
          : `<button type="button" class="danger" data-act="leaveGrupo">🚪 Sair do grupo</button>`);
      h += `</div>`;
      if (c) {
        h += `<h3>Membros</h3><ul class="list">${c.membros.map(m => `<li><span>${esc(m)}${m === c.ownerEmail ? ' (dono)' : ''}</span>${m !== c.ownerEmail ? `<button type="button" class="del" data-act="rmMembro" data-e="${esc(m)}">✕</button>` : ''}</li>`).join('')}</ul>`;
        if (!c.membros.includes(c.ownerEmail)) h += `<p class="muted">Dono: ${esc(c.ownerEmail)} (não participa do grupo)</p>`;
        h += `<div class="row"><input id="novoMembro" type="email" placeholder="email@gmail.com" autocomplete="off"><button type="button" class="primary" data-act="addMembro">Convidar</button></div>
          <p class="muted">O grupo é o mesmo da Lista de Compras. Para excluir um grupo, use o app de compras.</p>`;
      }
      if (isAdmin) {
        h += `<h3>Usuários autorizados</h3><ul class="list">${allow.map(e => `<li><span>${esc(e)}</span><button type="button" class="del" data-act="rmUser" data-e="${esc(e)}">✕</button></li>`).join('') || '<li><span class="muted">Ninguém além de você</span></li>'}</ul>
          <div class="row"><input id="novoUser" type="email" placeholder="email@gmail.com" autocomplete="off"><button type="button" class="primary" data-act="addUser">Autorizar</button></div>`;
      }
    }
    h += `<div class="btns"><button type="button" data-act="logout">Sair da conta</button></div></div>`;
    body.innerHTML = h + (app.contaExtra ? app.contaExtra() : '');
  }

  const val = id => { const i = $(id), v = i.value.trim().toLowerCase(); i.value = ''; return /^\S+@\S+\.\S+$/.test(v) ? v : (v && app.toast('E-mail inválido'), ''); };
  const grupoRef = () => doc(db, 'grupos', grupoId);
  const login = async () => {
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (err) { if (err.code === 'auth/popup-blocked') signInWithRedirect(auth, new GoogleAuthProvider()); else if (err.code !== 'auth/popup-closed-by-user') fail(err); }
  };
  $('#loginBtn').onclick = login;

  $('#v-conta').addEventListener('change', e => { if (e.target.dataset.act === 'grupo') { selectGrupo(e.target.value); render(); } });
  $('#v-conta').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
    const c = grupo();
    switch (b.dataset.act) {
      case 'logout': if (confirm('Sair da conta?')) signOut(auth); break;
      case 'newGrupo': { const n = prompt('Nome do novo grupo:'); if (n && n.trim()) { selectGrupo(createGrupo(n.trim())); } break; }
      case 'renGrupo': { const n = prompt('Novo nome do grupo:', c.nome); if (n && n.trim()) updateDoc(grupoRef(), { nome: n.trim() }).catch(fail); break; }
      case 'leaveGrupo': if (confirm(`Sair do grupo "${c.nome}"? Isso vale também para a Lista de Compras.`)) updateDoc(grupoRef(), { membros: arrayRemove(email) }).catch(fail); break;
      case 'joinGrupo': updateDoc(grupoRef(), { membros: arrayUnion(email) }).catch(fail); break;
      case 'addMembro': { const m = val('#novoMembro'); if (m) updateDoc(grupoRef(), { membros: arrayUnion(m) }).catch(fail); break; }
      case 'rmMembro': if (confirm(`Remover ${b.dataset.e} do grupo?`)) updateDoc(grupoRef(), { membros: arrayRemove(b.dataset.e) }).catch(fail); break;
      case 'addUser': { const m = val('#novoUser'); if (m) setDoc(doc(db, 'allowlist', m), { addedAt: serverTimestamp(), addedBy: email }).catch(fail); break; }
      case 'rmUser': if (confirm(`Remover o acesso de ${b.dataset.e}?`)) deleteDoc(doc(db, 'allowlist', b.dataset.e)).catch(fail); break;
    }
  });
  render();
  return { render };
}
