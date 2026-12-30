"use strict";
/* DRE "Resumo Resultado Operacional" — usado no DRE Projetado, no DRE Manual e na Cotação Manual.
   Recebe o resultado de calcularDreLado (app.js) e devolve as linhas; clicar numa linha abre a
   conta que a formou (fórmula com os totais), clicar de novo fecha. */
/** Analítico do Faturamento Total: Frete Peso + Seguro + Pedágio, ICMS por dentro e, quando
 *  somados, CBS e IBS (base = frete com ICMS − ICMS). "somado" = null quando não há CBS/IBS. */
function dreAnaliticoFaturamento(m, frete, somado, tributo) {
  const T = tributo || m?.tributo || "ICMS";
  const brl = fmtBRL;
  const pct = (v, base) => (base ? `${fmtNum((v / base) * 100, 2)}%` : "—");
  const item = (nome, valor, classe = "") => `<tr${classe}><td>${nome}</td><td>${brl(valor)}</td></tr>`;
  const naBase = !!(somado && somado.naBase);
  const base = somado ? somado.base : m ? m.fretePeso + m.seguro + m.pedagio : 0;
  const icmsFrete = m ? m.icms : frete - base;
  const itemIcms = (soma, icms) => item(`${T} por dentro (${pct(icms, soma + icms)}): ${brl(soma)} ÷ (1 − ${pct(icms, soma + icms)}) − ${brl(soma)}`, icms);
  let linhas = "";
  if (m) {
    linhas +=
      item("Frete Peso", m.fretePeso) +
      item(m.mercadoria ? `Seguro (${brl(m.mercadoria)} de mercadoria × ${pct(m.seguro, m.mercadoria)})` : "Seguro", m.seguro) +
      item("Pedágio informado", m.pedagio);
    if (!naBase) linhas += itemIcms(base, icmsFrete);
  } else if (naBase) {
    linhas += item(`Frete sem ${T}`, base);
  } else {
    linhas += item(`Frete com ${T}`, frete);
  }
  if (somado) {
    linhas +=
      item(`CBS ${rtPct(somado.aliqCbs)} × ${brl(base)} (peso + seguro + pedágio)`, somado.cbs) +
      item(`IBS ${rtPct(somado.aliqIbs)} × ${brl(base)}`, somado.ibs);
    // com CBS/IBS na base, o ICMS por dentro é calculado depois deles
    if (naBase) linhas += itemIcms(base + somado.cbs + somado.ibs, icmsFrete + somado.icmsExtra);
  }
  linhas += item("= Faturamento Total", somado ? somado.total : frete, ' class="an-total"');
  return `<table class="dre-analitico">${linhas}</table>`;
}

/** A linha única "Faturamento Total" (usada no formulário do DRE Manual); clicar abre o analítico. */
function dreLinhaFaturamento(m, frete, somado) {
  return `<tbody><tr class="dre-op-linha dre-forte dre-pos" tabindex="0" title="Clique para ver o analítico">
      <td>Faturamento Total ▾</td><td>${fmtBRL(somado ? somado.total : frete)}</td><td></td></tr>
    <tr class="dre-conta" hidden><td colspan="3">${dreAnaliticoFaturamento(m, frete, somado)}</td></tr></tbody>`;
}

function dreLinhasOperacional(d, opcoes = {}) {
  const frete = d.freteTotal || 0; // frete com ICMS
  const fat = d.faturamento ?? frete; // inclui CBS/IBS quando somados ao preço
  const somado = d.somado || null;
  const brl = fmtBRL;
  const perc = (v, base = fat) => (base ? `${fmtNum((v / base) * 100, 2)}%` : "—");
  const real = d.real || null;
  const final = real ? real.liquido : d.resultado;
  const rotuloImposto = opcoes.rotuloImposto || "Imposto federal";
  const T = d.tributo || d.composicao?.tributo || "ICMS"; // nas cotações de nota de serviço é o ISS

  function linha(rotulo, valor, conta, o = {}) {
    const cor = o.info ? "dre-info" : valor < -0.004 ? "dre-neg" : valor > 0.004 ? "dre-pos" : "";
    return `<tr class="dre-op-linha ${cor} ${o.classe || ""}" tabindex="0" title="Clique para ver a conta">
        <td>${rotulo}</td><td>${o.texto ?? brl(valor)}</td><td>${o.semPct ? "" : perc(Math.abs(valor))}</td></tr>
      <tr class="dre-conta" hidden><td colspan="3">${conta}</td></tr>`;
  }

  const linhas = [];
  const ci = d.cbsIbs || null;
  const debito = ci ? ci.debito : 0;
  const credito = ci ? ci.credito : 0;
  const grupo = (nome) => `<tr class="dre-grupo"><td colspan="3">${nome}</td></tr>`;
  const custos = d.custoContratacao + d.pedagio + d.servicoAdicional + d.custoSeguro + d.comissao + d.custoFixo;
  const icmsExtra = d.icmsExtra || 0; // ICMS sobre CBS/IBS, quando eles entram na base
  const impostos = d.icms + icmsExtra + d.impostosFederais + debito - credito;

  linhas.push(linha("Faturamento Total", fat, dreAnaliticoFaturamento(d.composicao, frete, somado, T), { classe: "dre-forte" }));

  linhas.push(grupo("Impostos"));
  linhas.push(linha(`(−) ${T}`, -(d.icms + icmsExtra), icmsExtra
    ? `ICMS por dentro sobre frete peso + seguro + pedágio + CBS/IBS (${brl(somado.base + somado.cbs + somado.ibs)}) = <b>${brl(d.icms + icmsExtra)}</b>`
    : `${T} por dentro do frete ${brl(frete)} (${perc(d.icms, frete)}) = <b>${brl(d.icms)}</b>`));
  if (ci) {
    linhas.push(linha("(−) CBS/IBS débito (sobre o faturamento)", -debito,
      `(Frete com ${T} ${brl(frete)} − ${T} ${brl(d.icms)}) = ${brl(ci.base)}; × ${rtPct(ci.aliquota)} = <b>${brl(debito)}</b>`));
    linhas.push(linha("(+) CBS/IBS crédito (contratação + seguro)", credito,
      `Custo da contratação ${brl(d.custoContratacao)} × ${rtPct(ci.aliquota)} = ${brl(ci.creditoContratacao)}<br>
       Custo do seguro ${brl(d.custoSeguro)} × ${rtPct(ci.aliquota)} = ${brl(ci.creditoSeguro)}<br>
       Total do crédito = <b>${brl(credito)}</b>`));
  }
  // subtotal: antes do imposto federal (só existe no presumido) e dos custos
  const receitaBruta = fat - (d.icms + icmsExtra) - debito + credito;
  linhas.push(linha("= Receita Operacional Bruta", receitaBruta,
    `Faturamento ${brl(fat)} − ${T} ${brl(d.icms + icmsExtra)}${ci ? ` − CBS/IBS débito ${brl(debito)} + CBS/IBS crédito ${brl(credito)}` : ""} = <b>${brl(receitaBruta)}</b>`,
    { classe: "dre-total", semPct: true }));
  if (!real) {
    linhas.push(linha(`(−) ${rotuloImposto} (${rtPct(d.pctFederais)})`, -d.impostosFederais,
      `Frete com ${T} ${brl(frete)} × ${perc(d.impostosFederais, frete)} = <b>${brl(d.impostosFederais)}</b>`));
  }

  linhas.push(grupo("Custos"));
  linhas.push(linha("(−) Custo da contratação", -d.custoContratacao,
    `Custo da operação ${brl(d.custoContratacao + d.pedagio + d.servicoAdicional)} − pedágio ${brl(d.pedagio)} − custo extra ${brl(d.servicoAdicional)} = <b>${brl(d.custoContratacao)}</b>`));
  linhas.push(linha("(−) Pedágio", -d.pedagio, `Valor do pedágio informado = <b>${brl(d.pedagio)}</b>`));
  linhas.push(linha(`(−) Custo extra${d.servicoAdicionalDescricao ? " — " + d.servicoAdicionalDescricao : ""}`, -d.servicoAdicional,
    `Valor do custo extra informado = <b>${brl(d.servicoAdicional)}</b>`));
  linhas.push(linha("(−) Seguro (0,04% da mercadoria)", -d.custoSeguro,
    `Valor da mercadoria ${brl(d.custoSeguro / 0.0004)} × 0,04% = <b>${brl(d.custoSeguro)}</b>`));
  linhas.push(linha("(−) Comissão", -d.comissao,
    d.comissao ? `(Frete com ${T} ${brl(frete)} − ${T} ${brl(d.icms)}) × ${perc(d.comissao, frete - d.icms)} = <b>${brl(d.comissao)}</b>` : d.comissaoZerada ? "Comissão zerada: com ela o resultado ficaria negativo." : "Sem comissão nesta conta."));
  linhas.push(linha("(−) Custo fixo", -d.custoFixo, `Faturamento ${brl(fat)} × ${perc(d.custoFixo)} = <b>${brl(d.custoFixo)}</b>`));

  const contaResultado = `Faturamento ${brl(fat)} − impostos ${brl(impostos)} − custos ${brl(custos)} = <b>${brl(d.resultado)}</b>`;
  if (!real) {
    linhas.push(linha("= Resultado", d.resultado, contaResultado, { classe: "dre-total", semPct: true }));
  } else {
    linhas.push(linha("= Receita operacional líquida", d.resultado, contaResultado, { classe: "dre-total", semPct: true }));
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
