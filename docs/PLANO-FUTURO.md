# Plano futuro (opcional): importação de extratos, cartão e projeção

Status: guardado para depois do plano inicial (`docs/PLANO.md`). Reaproveita a base, os previstos e as categorias de lá.

## Objetivo
App pessoal para o casal (Felipe e Luciana) responder: para onde vai o dinheiro, como fica o caixa até o próximo salário e o que vem pela frente. O centro é a **projeção do caixa** (linha do tempo do saldo), por pessoa e da casa.

## Decisões
- **App independente**, com login, grupos e membros próprios. Integração **opcional** com o `shopping-list` quando os dois usam o mesmo projeto Firebase.
- Mesmo projeto Firebase e mesmo banco `(default)` (Spark, sem custo). Isolamento por contrato (abaixo), não por instância.
- Repos separados; este é privado hoje, mas escrito para poder virar público (config em `config.js`, roteiro de instalação no README depois).
- Mês = mês do calendário (dia 1 ao último dia) nos resumos. A projeção é uma linha do tempo contínua.
- Tudo visível para todos os membros do grupo; filtros por pessoa (Felipe, Luciana, Casa).
- Sem lançamento manual diário: dados entram por **importação** de extratos/faturas (quando o usuário quiser, ex: semanal) + **previstos** cadastrados.
- Valores em centavos (inteiros). Datas `YYYY-MM-DD`. E-mails em minúsculas.
- Ficam para depois: gasto rápido, limites por categoria.

## Conceitos
- **Contas**, cada uma com dono (pessoa ou casa):
  - Conta corrente Felipe (importada), conta corrente Luciana (importada ou só prevista, a decidir com ela).
  - Visa (casa, usado pelos dois, fatura paga pela conta do Felipe), Mastercard (Felipe), cartão alimentação (casa).
  - Cartão: dia de fechamento, dia de vencimento, conta que paga, finais do cartão → pessoa (para atribuir quem gastou).
  - Modo `importada` (lançamentos vêm de arquivo) ou `prevista` (sem extrato; previstos considerados pagos no vencimento).
- **Previstos**: salários e despesas fixas/anuais (escola, cursos, academia, água, luz, telefone, IPTU, IPVA, material escolar...). Recorrência: mensal, anual, parcelas (N vezes) ou única. A carga inicial sugere fixas mensais pelo que se repete; anuais são cadastradas à mão.
- **Importação**: arquivos de conta, fatura (parcial ou fechada) e alimentação. Reimportar não duplica (chave por lançamento). Casa lançamentos com previstos. Lê "parcela X/Y" e projeta as parcelas futuras. Carga inicial: últimos 3 a 6 meses. Formatos: a definir com arquivos de exemplo **falsos** enviados pelo usuário.
- **Leitura por IA** (PDF da fatura fechada e prints da fatura em aberto): Gemini via Firebase AI Logic, como o cupom do shopping-list, retornando JSON estruturado; o usuário revisa antes de salvar.
  - Fatura fechada (PDF) = valores definitivos; substitui os provisórios daquela fatura.
  - Fatura em aberto (prints): lançamentos provisórios. Se vier só o primeiro print (resumo), grava um único provisório "fatura em aberto" com o total parcial. Cada nova leitura substitui os provisórios da mesma fatura.
  - Futuras: parcelas já conhecidas + total informado nos prints, quando houver.
- **Regras** (aprendem com o uso): texto contido na descrição → apelido (ex: `PAG*JOSE123` → "Cantina do Zé"), categoria e pessoa. Criadas ao editar um lançamento.
- **Transferências** entre os dois e pagamento de fatura não contam como gasto nem receita.
- **Projeção**: saldo informado na última importação de cada conta + salários previstos − faturas (com parcelas) − fixas ainda não pagas, dia a dia.
- **Categorias padrão** (editáveis): Despesa: Moradia, Contas da casa, Mercado, Alimentação fora, Transporte, Saúde, Educação, Lazer, Assinaturas, Compras, Outros. Receita: Salário, Outras receitas.

## Modelo de dados (Firestore)
```
allowlist/{email}                        { addedAt, addedBy }                       (base)
grupos/{g}                               { nome, ownerEmail, membros[], createdAt } (base; cada app só acrescenta campos)

grupos/{g}/fin_contas/{id}       { nome, tipo: corrente|cartao|alimentacao, dono: email|'casa',
                                   modo: importada|prevista, fechamento?, vencimento?, pagaPor?: contaId,
                                   finais?: { '1234': email }, ativa, ordem }
grupos/{g}/fin_categorias/{id}   { nome, tipo: despesa|receita, ordem, ativa }
grupos/{g}/fin_previstos/{id}    { descricao, valor, tipo: despesa|receita, categoriaId, contaId, pessoa,
                                   rec: { tipo: mensal|anual|parcelas|unica, dia, mes?, parcelas?, inicio: 'YYYY-MM', fim? },
                                   casarCom?: texto }
grupos/{g}/fin_lancamentos/{id}  { contaId, data, valor, descricao, nome?, categoriaId?, pessoa?,
                                   fatura?: 'YYYY-MM', parcela?: { n, total }, previstoId?, transferencia?,
                                   compra?: { id }, chave, importacaoId, atualizadoEm, por }
grupos/{g}/fin_regras/{id}       { texto, nome?, categoriaId?, pessoa? }
grupos/{g}/fin_importacoes/{id}  { contaId, arquivo, formato, de, ate, qtd, saldo?, saldoEm?, em, por }
```
- `chave` = hash de conta + data + valor + descrição + ocorrência no dia: base da deduplicação.
- Fatura parcial reimportada: atualiza os existentes, cria os novos e marca os que sumiram para revisão.

## Contrato com o shopping-list (copiar para `docs/CONTRATO-DADOS.md` nos dois repos)
- **Base comum** (os dois apps leem e criam): `allowlist`, `grupos/{g}` com `nome, ownerEmail, membros, createdAt`. Atualizações só com `updateDoc`/merge, nunca apagando campos do outro app.
- **Dono shopping-list**: `grupos/{g}/listas`, `itens`, `compras`, `meta`, campos `produtos` e `categorias` do grupo.
- **Dono financeiro**: `grupos/{g}/fin_*`.
- Cada app só grava no que é dele. O financeiro **só lê** `compras`; o vínculo fica no lançamento (`compra.id`).
- Campos de `compras` usados pelo financeiro: `data, hora, mercado, cnpj, total, forma, canal, quem, itens[]{ produto, nomeCupom, qtd, unidade, precoUnit, total }`. No shopping-list: só acrescentar campos; renomear/remover exige atualizar o contrato.
- No financeiro, toda leitura de compra passa por um único adaptador tolerante a campos ausentes; se falhar, mostra a despesa sem itens.
- Excluir grupo no shopping-list não apaga `fin_*` (Firestore não cascateia): avisar na tela ou o financeiro limpa os seus dados.
- Mudanças a fazer no shopping-list (sessão separada, não obrigatórias): contrato, regra no CLAUDE.md, regras em blocos marcados, aviso ao excluir grupo.

## Regras do Firestore
As regras atuais do shopping-list já liberam `grupos/{g}/{sub=**}` para membros, então `fin_*` funciona sem mudança. O arquivo fica em blocos marcados: **base**, **shopping-list**, **financeiro**. Instalação só do financeiro = base + bloco financeiro. O bloco financeiro só acrescenta (ex: validação de tipos em `fin_*`), sem afrouxar nem quebrar o existente. Publicação manual no console (Firestore → Regras).

## Fases
1. **Base**: PWA instalável/offline, login Google, allowlist, grupos e membros compatíveis com o shopping-list, versão visível (0.1.0), `config.js`, deploy Firebase Hosting via GitHub Actions, domínio autorizado no Auth e na chave.
2. **Cadastro**: contas (dono, tipo, modo, dados do cartão), categorias padrão, previstos com recorrência.
3. **Importação**: leitores dos formatos dos bancos e do vale (depende dos exemplos falsos), deduplicação, carga inicial, regras (apelido/categoria/pessoa), casamento com previstos, parcelas, transferências.
4. **Projeção**: linha do tempo do saldo por pessoa e da casa, faturas e parcelas futuras, anuais no mês certo.
5. **Resumos**: mês do calendário, por categoria e por pessoa.
6. **Integração shopping-list** (opcional): lançamento de mercado mostra itens da compra vinculada (sugere vínculo por data, valor e forma).
7. Depois, conforme o uso: limites por categoria, gasto rápido.

## Pendências
- Formatos de exportação: conta corrente oferece PDF, XLSX, CSV, OFX, BBT e TXT → usar **OFX** (padrão, `FITID` único por lançamento para deduplicar, saldo `LEDGERBAL`); CSV como reserva. Fatura do cartão: fechada só em **PDF**; em aberto só por **prints** do app. Falta o vale-alimentação.
- Conta da Luciana: importada ou só prevista.
- Possível mudança do vencimento do cartão para o dia do salário (20).
