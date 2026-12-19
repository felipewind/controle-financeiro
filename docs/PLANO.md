# Plano inicial: implantação

Status: planejado, nada implementado. O plano anterior (extratos, cartão, projeção diária) virou `docs/PLANO-FUTURO.md`, opcional.

## Objetivo
Cadastrar o que entra (salários do Felipe e da Luciana, outras receitas) e o que sai de forma fixa (escola, inglês, streamings, água, luz, telefone...) e ver o **balanço** entre receitas e despesas, por mês.

## Decisões
- HTML/CSS/JS puro, PWA instalável e offline (ver `CLAUDE.md`).
- Mesmo Firebase do shopping-list: login Google, mesma `allowlist` e mesmos `grupos` (o grupo "Casa Felipe e Luciana" já existe). Felipe e Luciana entram com a conta Google; sem login autorizado, o app não mostra dados.
- Dados só em coleções `fin_*` dentro do grupo (contrato em `PLANO-FUTURO.md`, vale desde já).
- Tudo visível para os dois; filtro por pessoa (Felipe, Luciana, Casa).
- Mês do calendário. Valores em centavos.
- **Acesso**: GitHub Pages, como o shopping-list (decisão pendente: tornar o repo público). Vantagens: zero infra nova e o domínio `felipewind.github.io` já está autorizado no Firebase Auth e na chave. Alternativa se o repo ficar privado: Firebase Hosting com deploy via GitHub Actions.

## Modelo de dados
```
grupos/{g}/fin_itens/{id}   { tipo: receita|despesa, descricao, valor, pessoa: email|'casa',
                              categoria, rec: { tipo: mensal|anual|parcelas|unica, dia?, mes?, parcelas?,
                              inicio: 'YYYY-MM', fim?: 'YYYY-MM' }, ativo, obs?, atualizadoEm, por }
grupos/{g}/fin_config/geral { categorias: { despesa: [...], receita: [...] } }
```
- Categorias padrão (editáveis): Despesa: Moradia, Contas da casa, Mercado, Alimentação fora, Transporte, Saúde, Educação, Lazer, Assinaturas, Compras, Outros. Receita: Salário, Outras receitas.
- Mudança de valor (ex: reajuste da escola): encerra o item (`fim`) e cria outro a partir do mês novo, preservando o histórico.

## Telas
1. **Balanço do mês**: seletor de mês; total de receitas, despesas e saldo; listas por categoria e por pessoa; filtro por pessoa.
2. **Próximos 12 meses**: saldo previsto mês a mês (mostra o impacto das anuais e parceladas).
3. **Cadastro**: lista de receitas e despesas com adicionar, editar, encerrar e excluir.
4. **Conta**: login, grupo, membros (mesmo padrão do shopping-list), versão do app.

## Fases
1. **Base**: PWA, login Google, allowlist/grupos compatíveis com o shopping-list, `config.js`, versão 0.1.0, deploy.
2. **Cadastro** de receitas e despesas fixas, com categorias.
3. **Balanço** do mês e próximos 12 meses.

## Pendências
- Tornar o repositório público (para GitHub Pages) ou usar Firebase Hosting.
