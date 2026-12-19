# controle-financeiro

App web pessoal (pt-BR) para um casal controlar receitas, despesas e projeção de caixa. Plano atual: `docs/PLANO.md`. Plano futuro opcional: `docs/PLANO-FUTURO.md`.

## Forma de trabalhar
- Economizar tokens: respostas curtas, ler só o necessário, sem resumos longos.
- Commit e push direto na `main`, sem PR e sem esperar aprovação (só esperar se o usuário pedir).
- Autor dos commits: apenas `Felipe Wind <47837222+felipewind@users.noreply.github.com>`. Sem nome do Claude, sem `Co-Authored-By`, sem links de sessão.
  Use: `git -c user.name="Felipe Wind" -c user.email="47837222+felipewind@users.noreply.github.com" commit ...`
- Versão visível no app (começa em 0.1.0, em `version.js`); aumentar a cada mudança (também renova o cache do service worker).
- Nunca commitar extratos, faturas, CSV/OFX/XLS/PDF ou dados reais. Exemplos de teste só com dados falsos.

## Stack
- HTML/CSS/JS puro, sem build e sem dependências npm. Firebase via CDN (SDK modular).
- PWA instalável no Android e funcionando offline (service worker + `persistentLocalCache` do Firestore).
- Código escrito como se fosse público: nada de segredo no repo; config num único arquivo (`config.js`).

## Infra
- Firebase `shopping-list-c69c3` (plano Spark): Auth Google + Firestore `southamerica-east1`, banco `(default)`.
- Compartilhado com o app `felipewind/shopping-list` (público). Admin único: felipewind@gmail.com.
- Base comum (allowlist, grupos) e coleções próprias `fin_*`: ver contrato em `docs/PLANO-FUTURO.md`. Nunca gravar em coleções do shopping-list.
- Hosting: ver decisão em `docs/PLANO.md` (GitHub Pages se o repo for público; senão Firebase Hosting via GitHub Actions). Domínio precisa estar autorizado no Auth e na restrição da chave de API.
- Regras do Firestore: arquivo único publicado no console; o bloco do financeiro fica marcado e só acrescenta, sem quebrar as regras atuais.
