"use strict";
/* DRE "Resumo Resultado Operacional" — usado no DRE Projetado, no DRE Manual e na Cotação Manual.
   Recebe o resultado de calcularDreLado (app.js) e devolve as linhas; clicar numa linha abre a
   conta que a formou (fórmula com os totais), clicar de novo fecha. */
/** Analítico do Faturamento Total: Frete Peso + Seguro + Pedágio, com o ICMS por dentro. */
function dreAnaliticoFaturamento(m, fat) {
  const brl = fmtBRL;
  const pct = (v, base) => (base ? `${fmtNum((v / base) * 100, 2)}%` : "—");
  if (!m) return `Frete total (com ICMS) = <b>${brl(fat)}</b>`;
  const soma = m.fretePeso + m.seguro + m.pedagio;
  const item = (nome, valor, classe = "") => `<tr${classe}><td>${nome}</td><td>${brl(valor)}</td></tr>`;
  return `<table class="dre-analitico">${
    item("Frete Peso", m.fretePeso) +
    item(m.mercadoria ? `Seguro (${brl(m.mercadoria)} de mercadoria × ${pct(m.seguro, m.mercadoria)})` : "Seguro", m.seguro) +
    item("Pedágio informado", m.pedagio) +
    item(`ICMS por dentro (${pct(m.icms, fat)}): ${brl(soma)} ÷ (1 − ${pct(m.icms, fat)}) − ${brl(soma)}`, m.icms) +
    item("= Faturamento Total", fat, ' class="an-total"')
  }</table>`;
}

/** A linha única "Faturamento Total" (usada no formulário do DRE Manual); clicar abre o analítico. */
function dreLinhaFaturamento(m, fat) {
  return `<tbody><tr class="dre-op-linha dre-forte dre-pos" tabindex="0" title="Clique para ver o analítico">
      <td>Faturamento Total ▾</td><td>${fmtBRL(fat)}</td><td></td></tr>
    <tr class="dre-conta" hidden><td colspan="3">${dreAnaliticoFaturamento(m, fat)}</td></tr></tbody>`;
}

function dreLinhasOperacional(d, opcoes = {}) {
  const fat = d.freteTotal || 0;
  const brl = fmtBRL;
  const perc = (v, base = fat) => (base ? `${fmtNum((v / base) * 100, 2)}%` : "—");
  const real = d.real || null;
  const final = real ? real.liquido : d.resultado;
  const rotuloImposto = opcoes.rotuloImposto || "Imposto federal";

  function linha(rotulo, valor, conta, o = {}) {
    const cor = o.info ? "dre-info" : valor < -0.004 ? "dre-neg" : valor > 0.004 ? "dre-pos" : "";
    return `<tr class="dre-op-linha ${cor} ${o.classe || ""}" tabindex="0" title="Clique para ver a conta">
        <td>${rotulo}</td><td>${o.texto ?? brl(valor)}</td><td>${o.semPct ? "" : perc(Math.abs(valor))}</td></tr>
      <tr class="dre-conta" hidden><td colspan="3">${conta}</td></tr>`;
  }

  const linhas = [];
  linhas.push(linha("Faturamento Total", fat, dreAnaliticoFaturamento(d.composicao, fat), { classe: "dre-forte" }));
  const porFora = d.reforma; // presumido com CBS/IBS por fora: o cliente paga por cima do frete
  if (porFora) {
    linhas.push(linha("Total ao cliente (com CBS/IBS)", porFora.total,
      `Frete total ${brl(fat)} + CBS ${brl(porFora.cbs)} + IBS ${brl(porFora.ibs)} = <b>${brl(porFora.total)}</b>`, { info: true, semPct: true }));
    linhas.push(linha(`CBS ${rtPct(porFora.aliqCbs)} por fora (repasse)`, porFora.cbs,
      `Base = frete total ${brl(fat)} − ICMS ${brl(d.icms)} = ${brl(porFora.base)}; × ${rtPct(porFora.aliqCbs)} = <b>${brl(porFora.cbs)}</b>`, { info: true }));
    linhas.push(linha(`IBS ${rtPct(porFora.aliqIbs)} por fora (repasse)`, porFora.ibs,
      `Base ${brl(porFora.base)} × ${rtPct(porFora.aliqIbs)} = <b>${brl(porFora.ibs)}</b>`, { info: true }));
  }

  if (real && real.cobrado) {
    linhas.push(linha("(+) CBS/IBS cobrado do cliente (por fora)", real.cobrado,
      `Débito de CBS/IBS somado ao preço: <b>${brl(real.cobrado)}</b>`));
  }
  linhas.push(linha("(−) Custo fixo", -d.custoFixo, `Faturamento ${brl(fat)} × ${perc(d.custoFixo)} = <b>${brl(d.custoFixo)}</b>`));
  linhas.push(linha("(−) ICMS", -d.icms, `ICMS por dentro do frete total ${brl(fat)} (${perc(d.icms)}) = <b>${brl(d.icms)}</b>`));
  linhas.push(linha("(−) Custo da contratação", -d.custoContratacao,
    `Custo da operação ${brl(d.custoContratacao + d.pedagio + d.servicoAdicional)} − pedágio ${brl(d.pedagio)} − custo extra ${brl(d.servicoAdicional)} = <b>${brl(d.custoContratacao)}</b>`));
  linhas.push(linha("(−) Pedágio", -d.pedagio, `Valor do pedágio informado = <b>${brl(d.pedagio)}</b>`));
  linhas.push(linha(`(−) Custo extra${d.servicoAdicionalDescricao ? " — " + d.servicoAdicionalDescricao : ""}`, -d.servicoAdicional,
    `Valor do custo extra informado = <b>${brl(d.servicoAdicional)}</b>`));
  linhas.push(linha("(−) Seguro (0,04% da mercadoria)", -d.custoSeguro,
    `Valor da mercadoria ${brl(d.custoSeguro / 0.0004)} × 0,04% = <b>${brl(d.custoSeguro)}</b>`));
  linhas.push(linha("(−) Comissão", -d.comissao,
    d.comissao ? `(Faturamento ${brl(fat)} − ICMS ${brl(d.icms)}) × ${perc(d.comissao, fat - d.icms)} = <b>${brl(d.comissao)}</b>` : "Sem comissão nesta conta."));

  const deducoes = d.custoFixo + d.icms + d.custoContratacao + d.pedagio + d.servicoAdicional + d.custoSeguro + d.comissao;
  if (!real) {
    linhas.push(linha(`(−) ${rotuloImposto}`, -d.impostosFederais,
      `Faturamento ${brl(fat)} × ${perc(d.impostosFederais)}${porFora ? " (sem PIS/COFINS)" : ""} = <b>${brl(d.impostosFederais)}</b>`));
    linhas.push(linha("= Resultado", d.resultado,
      `Faturamento ${brl(fat)} − deduções ${brl(deducoes + d.impostosFederais)} = <b>${brl(d.resultado)}</b>`, { classe: "dre-total", semPct: true }));
  } else {
    linhas.push(linha("CBS/IBS sobre o frete (informativo)", real.debito,
      `(Frete total ${brl(fat)} − ICMS ${brl(d.icms)}) = ${brl(fat - d.icms)}; × ${rtPct(real.aliquota)} = <b>${brl(real.debito)}</b>`, { info: true }));
    linhas.push(linha("Crédito CBS/IBS sobre a contratação (informativo)", real.credito,
      `Contratação ${brl(d.custoContratacao)} × ${rtPct(real.aliquota)} = <b>${brl(real.credito)}</b>`, { info: true }));
    linhas.push(linha("(−) CBS/IBS a pagar (débito − crédito)", -real.aPagar,
      `Débito ${brl(real.debito)} − crédito ${brl(real.credito)} = <b>${brl(real.aPagar)}</b>`));
    linhas.push(linha("= Receita operacional líquida", d.resultado,
      `Faturamento ${brl(fat)}${real.cobrado ? ` + CBS/IBS do cliente ${brl(real.cobrado)}` : ""} − deduções ${brl(deducoes)} − CBS/IBS a pagar ${brl(real.aPagar)} = <b>${brl(d.resultado)}</b>`, { classe: "dre-total", semPct: true }));
    linhas.push(linha(`(−) IRPJ e CSLL (${rtPct(real.pctIrpj)})`, -real.irpj,
      d.resultado > 0 ? `Receita operacional líquida ${brl(d.resultado)} × ${rtPct(real.pctIrpj)} = <b>${brl(real.irpj)}</b>` : "Resultado negativo: IRPJ e CSLL são zero."));
    linhas.push(linha("= Resultado líquido", real.liquido,
      `Receita operacional líquida ${brl(d.resultado)} − IRPJ e CSLL ${brl(real.irpj)} = <b>${brl(real.liquido)}</b>`, { classe: "dre-total", semPct: true }));
  }
  const margem = fat ? (final / fat) * 100 : 0;
  linhas.push(linha("= Margem %", final,
    `${real ? "Resultado líquido" : "Resultado"} ${brl(final)} ÷ faturamento ${brl(fat)} = <b>${fmtNum(margem, 2)}%</b>`,
    { classe: "dre-margem", texto: `${fmtNum(margem, 2)}%`, semPct: true }));

  return `<caption>Resumo Resultado Operacional</caption><tbody>${linhas.join("")}</tbody>`;
}

function dreAlternarConta(tr) {
  const conta = tr.nextElementSibling;
  if (!conta || !conta.classList.contains("dre-conta")) return;
  conta.hidden = !conta.hidden;
  tr.classList.toggle("dre-aberta", !conta.hidden);
}
document.addEventListener("click", (e) => {
  const tr = e.target.closest("tr.dre-op-linha");
  if (tr) dreAlternarConta(tr);
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("tr.dre-op-linha")) {
    e.preventDefault();
    dreAlternarConta(e.target);
  }
});
