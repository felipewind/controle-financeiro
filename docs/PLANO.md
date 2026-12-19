# Plano inicial: implantação

Status: fases 1, 2 e 3 implementadas; depois, aba "Dia 20" (ciclo 21 a 20, fin_ciclos/{AAAA-MM}) com foto do saldo, cartões e checklist. Desde v0.10.0: sem aba 12 meses nem histórico; Balanço é o Plano mensal fixo (anual ÷ 12, única fora) e Dia 20 mostra só o próximo dia 20 (a partir do dia de virada, padrão 15, já mostra o do mês seguinte). Despesas têm "quem paga" (Felipe ou Luciana), com totais no Balanço. Excel só com a aba Cadastro (v0.11.0). Dia 20 tem duas abas: próximo dia 20 e o seguinte, que começa com a sobra prevista do primeiro (v0.12.0). Dia 20 é a conta do Felipe: itens com quem paga/recebe = Luciana ficam num bloco só de consulta; sem definição contam para o Felipe (v0.13.0). O plano anterior (extratos, cartão, projeção diária) virou `docs/PLANO-FUTURO.md`, opcional.

## Objetivo
Cadastrar o que entra (salários do Felipe e da Luciana, outras receitas) e o que sai de forma fixa (escola, inglês, streamings, água, luz, telefone...) e ver o **balanço** entre receitas e despesas, por mês.

## Decisões
- HTML/CSS/JS puro, PWA instalável e offline (ver `CLAUDE.md`).
- Mesmo Firebase do shopping-list: login Google, mesma `allowlist` e mesmos `grupos` (o grupo "Casa Felipe e Luciana" já existe). Felipe e Luciana entram com a conta Google; sem login autorizado, o app não mostra dados.
- Dados só em coleções `fin_*` dentro do grupo (contrato em `PLANO-FUTURO.md`, vale desde já).
- Tudo visível para os dois e tudo é da casa (sem divisão por pessoa, decidido em dez/2026).
- Mês do calendário. Valores em centavos.
- **Acesso**: repo público + GitHub Pages (workflow igual ao do shopping-list), em `felipewind.github.io/controle-financeiro`. O domínio já está autorizado no Firebase Auth e na chave.

## Modelo de dados
```
grupos/{g}/fin_itens/{id}   { tipo: receita|despesa, descricao, valor,
                              categoria, rec: { tipo: mensal|anual|parcelas|unica, dia?, mes?, parcelas?,
                              inicio: 'YYYY-MM', fim?: 'YYYY-MM' }, ativo, obs?, atualizadoEm, por }
grupos/{g}/fin_config/geral { categorias: { despesa: [...], receita: [...] } }
```
- Categorias padrão (editáveis): Despesa: Moradia, Contas da casa, Mercado, Alimentação fora, Transporte, Saúde, Educação, Lazer, Assinaturas, Compras, Outros. Receita: Salário, Outras receitas.
- Mudança de valor (ex: reajuste da escola): encerra o item (`fim`) e cria outro a partir do mês novo, preservando o histórico.

## Telas
1. **Balanço do mês**: seletor de mês; total de receitas, despesas e saldo; listas por categoria.
2. **Próximos 12 meses**: saldo previsto mês a mês (mostra o impacto das anuais e parceladas).
3. **Cadastro**: lista de receitas e despesas com adicionar, editar, encerrar e excluir.
4. **Conta**: login, grupo, membros (mesmo padrão do shopping-list), versão do app.

## Fases
1. **Base**: PWA, login Google, allowlist/grupos compatíveis com o shopping-list, `config.js`, versão 0.1.0, deploy.
2. **Cadastro** de receitas e despesas fixas, com categorias.
3. **Balanço** do mês e próximos 12 meses.

## Pendências
- Nenhuma para a fase 1 (repo público e Pages com Source = GitHub Actions já configurados; o workflow vem na fase 1).
