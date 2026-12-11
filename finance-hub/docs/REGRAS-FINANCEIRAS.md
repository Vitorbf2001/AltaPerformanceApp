# Regras financeiras e contábeis

Implementadas em `src/lib/finance/` (testadas em `tests/`) e reforçadas no banco (constraints/triggers).

## 1. Dinheiro
- Sempre **centavos inteiros** (`bigint` no banco, `number` seguro no TS). Nunca float.
- Divisões (casal, parcelas, percentuais) usam o **método do maior resto**: a soma das partes é sempre igual ao total, sem perder ou criar centavos.
- Parcelas: centavos que sobram vão para a 1ª parcela (ex.: 1.000,00 em 3x = 333,34 + 333,33 + 333,33).

## 2. Tipos de lançamento
| Tipo | Entra como receita? | Entra como despesa (consumo)? | Afeta saldo bancário? |
|---|---|---|---|
| Receita | ✅ | — | ✅ quando recebida |
| Despesa | — | ✅ | ✅ quando paga |
| Transferência | ❌ nunca | ❌ nunca | ✅ origem −, destino + |
| Ajuste | ❌ | ❌ | ✅ (correção de saldo, com sinal) |

- **Transferência entre contas próprias/compartilhadas não é receita nem despesa.** No consolidado ela soma zero.
- **Aportes em reservas e metas** são transferências com categoria de natureza `reserve`/`goal`. Não são consumo: o dinheiro continua sendo patrimônio. O banco **rejeita** despesa com categoria de reserva/meta.
- **Estorno:** lançamento do mesmo tipo com valor negativo e `reversal_of` apontando o original, na competência do dia do estorno. O original nunca é apagado (rastreabilidade).
- **Pagamento parcial:** a parte paga vira um lançamento pago; o original continua pendente com o restante. Soma inalterada.

## 3. Datas: competência x caixa
- **Data da transação**: quando aconteceu.
- **Competência**: mês a que pertence (padrão = data da transação). Relatórios de consumo, orçamento e divisão do casal usam **competência**.
- **Vencimento**: usado para status "vencido" e para previsão de caixa.
- **Pagamento**: quando o dinheiro saiu/entrou. **Saldo bancário** usa apenas lançamentos pagos, na data de pagamento.
- "Hoje" é calculado no fuso **America/Bahia** (UTC−3, sem horário de verão).

## 4. Status
Armazenados: `previsto`, `pendente`, `pago`, `cancelado`. **Vencido é derivado** (previsto/pendente com vencimento antes de hoje) — nunca fica desatualizado.
Cancelados não entram em nenhum cálculo.

## 5. Cartão de crédito (sem contagem dupla)
- Cartão é uma conta `credit_card`. Compra no cartão = **despesa** na conta-cartão, na data/competência da compra → afeta categoria e orçamento uma única vez.
- O saldo do cartão fica negativo (dívida). **Limite não é renda** e o cartão não entra no "saldo consolidado".
- **Pagamento da fatura = transferência** conta corrente → cartão. Reduz o saldo bancário e zera a dívida, **sem gerar nova despesa**.
- Fatura de uma compra: compras **no dia do fechamento ou depois** vão para a fatura seguinte. Mês da fatura = mês do vencimento.
- Parcelado no cartão: cada parcela é consumo no mês em que entra na fatura. O limite é ocupado pelo valor total ainda não pago.
- **Situação da fatura** (calculada): *aberta* (antes do fechamento), *fechada* (entre fechamento e vencimento), *paga parcialmente*, *paga*, *vencida*. Pagamentos quitam primeiro a dívida anterior ao cadastro e depois as faturas mais antigas (FIFO); excesso vira crédito.
- **Simulador de compra:** calcula as faturas afetadas e o limite após a compra sem gravar nada; só vira lançamento se o usuário clicar em "Registrar esta compra".
- Alerta de uso do limite a partir de 80%.

## 6. Recorrências
- Cada regra gera a obrigação do mês como **pendente** (despesa) ou **prevista** (receita/valor variável). **Nunca como paga**, nem com débito automático — exige confirmação.
- Idempotência: `UNIQUE(regra, data da ocorrência)` no banco.
- Se já existe um lançamento manual equivalente no mês (mesma categoria/conta e mesmo valor ou descrição), ele é **vinculado** à regra em vez de duplicado.
- Reajuste: novo valor com data de vigência; o histórico fica em `recurring_rule_amounts`. Obrigações já geradas não mudam.
- Anual: equivalente mensal (valor ÷ 12) só para análise; o caixa reflete o mês da cobrança.

### Assinaturas
- São recorrências marcadas como assinatura. Cada cobrança entra como **pendente** no mês em que ocorre (caixa); o **equivalente mensal** (anual ÷ 12, trimestral ÷ 3) é só para análise.
- Cancelar: a regra deixa de gerar cobranças a partir da data informada, cobranças futuras **não pagas** são removidas e as pagas continuam no histórico. Economia com cancelamentos = equivalente mensal das canceladas.
- Renovações anuais geram alerta 30 dias antes.

### Metas e reserva de emergência
- Cada meta tem uma **conta** onde o dinheiro fica. **Aporte = transferência para essa conta; retirada = transferência dela**, com `goal_id`. Nunca despesa nem receita (o banco rejeita).
- Saldo da meta = saldo inicial + aportes pagos − retiradas pagas. Agendados aparecem separados. Estorno de aporte reduz o saldo.
- Projeção: meses restantes = falta ÷ ritmo (aporte mensal planejado ou, sem ele, média dos 3 últimos meses completos). Com prazo: aporte necessário = falta ÷ meses até o prazo (incluindo o atual).
- Reserva de emergência: meta = meses (3 a 6, configurável) × despesas essenciais mensais (média dos últimos meses completos das categorias essenciais; sem histórico, o orçamento planejado delas) — ou um valor personalizado.
- O dinheiro das metas continua no patrimônio (contas de ativo), mas não está "disponível para gastar" no mês.

### Comprovantes
- Arquivos (JPG, PNG, WEBP, PDF até 5 MB) em bucket **privado**, na pasta `<espaço>/<transação>/`. Leitura via link temporário (60 s) somente se a transação for visível ao usuário.

## 7. Orçamento x realizado
- Orçamento é **plano**. Realizado = despesas pagas da categoria no mês (competência). Comprometido = pendentes/previstas do mês.
- Saldo da categoria = planejado − realizado − comprometido. Situação: dentro (< 85%), próximo do limite (≥ 85%), acima (> 100%).
- Seções do planejamento: **Despesas do mês** e **Distribuição do saldo**. A seção é apresentação; a contabilidade vem da natureza da categoria (Lazer está na distribuição, mas é consumo).
- Caso de teste: renda 5.449,00 − despesas 3.229,75 = 2.219,25 = viagem 800 + reserva 800 + lazer 500 + imprevistos 119,25 → **não alocado 0,00**.

## 8. Rendas e divisão do casal
- Renda planejada por pessoa com **vigência mensal**: um aumento vale a partir do mês escolhido; meses anteriores mantêm o valor.
- Métodos: 50/50, proporcional à renda, percentual personalizado (pontos-base, soma = 100%), valor fixo por pessoa (diferença dividida igualmente).
- Base: despesas **compartilhadas** (não canceladas) do mês por competência.
- **Contribuição** de cada pessoa = despesas compartilhadas pagas a partir de conta pessoal (ou sem conta) + transferências da conta pessoal para conta compartilhada (exceto contas de poupança/investimento, que são aportes).
- Despesa compartilhada paga **pela conta compartilhada** não é contribuição individual (o dinheiro já foi aportado via transferência).
- **Transferência necessária para a conta da casa** (ex.: Nubank — Apartamento) = despesas do mês debitadas nela × cota de cada pessoa.
- **Fechamento mensal** congela regra, rendas e prestação de contas (snapshot) e bloqueia alterações no mês. Mudanças posteriores na regra não afetam meses fechados. Só administrador reabre.

## 9. Previsão de fechamento do mês
```
saldo atual (contas de ativo, pagos até hoje)
+ entradas previstas até o fim do mês
− saídas pendentes/previstas até o fim do mês (inclui vencidas)
− faturas de cartão a vencer sem pagamento lançado
− orçamento variável ainda não gasto (estimativa de gasto)
= saldo projetado antes dos aportes
− aportes planejados ainda não feitos
= dinheiro livre após todas as obrigações
```

## 10. Médias e indicadores
- Médias usam **apenas meses completos**; o mês em andamento é excluído e a interface informa quantos meses entraram.
- Mediana disponível para despesas.

## 11. Projeção de caixa (3, 6 e 12 meses)
- **Mês atual:** a previsão detalhada do item 9.
- **Meses seguintes:** receita = renda líquida planejada de cada pessoa vigente no mês (sem renda planejada, usa receitas já lançadas/recorrentes). Despesa = para cada categoria de consumo, o **maior** entre o orçamento e o que já está comprometido (contas previstas, recorrências ainda não lançadas, parcelas e compras no cartão no mês de **vencimento da fatura**) — nunca a soma. Sem orçamento no mês, vale o último definido.
- **Saldo total** inclui o dinheiro guardado em metas (é patrimônio). **Saldo livre** = saldo total − o que já está nas metas − aportes planejados.
- Transferências entre contas próprias e pagamento de fatura não entram (o cartão já entra pela fatura).

## 12. Simulações
- Cenários são calculados à parte e **não alteram dados**. Aplicar exige confirmação; a renda nova vale a partir do mês escolhido (meses anteriores e fechados preservados).
- Guardar mais muda o saldo livre, não o patrimônio.

## 13. Importação de extratos
- Valor do extrato com sinal: negativo = saída (despesa), positivo = entrada (receita). No cartão, entradas (pagamento, estorno) começam como "Ignorar".
- Linhas importadas entram como **pagas** na data do extrato (competência = data).
- Impressão digital: conta + data + valor + descrição normalizada (ou FITID do OFX); linhas idênticas no mesmo arquivo recebem um número de ocorrência. Reimportar o mesmo arquivo não duplica nada.
- Lançamentos manuais com mesmo valor, conta e data próxima aparecem como "possível duplicata" e começam ignorados.
- Linhas em meses fechados não são importadas.
