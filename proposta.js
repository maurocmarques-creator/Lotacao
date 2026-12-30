"use strict";
/* 1) Salvar o DRE Manual no Histórico (mesma numeração das cotações) e reabrir/editar.
   2) Proposta comercial (2 páginas A4) a partir de qualquer cotação salva: preenche os dados do
      cliente, pré-visualiza, salva junto da cotação e imprime / salva em PDF.
   A proposta NUNCA mostra custo, DRE ou margem — só o preço e as condições.
   Script clássico carregado depois do app.js (usa as funções e variáveis globais dele). */

/* ==================== DRE Manual: salvar no Histórico ==================== */
let dmEditandoId = null;
let dmSalvoId = null;

function dmAtualizarBotoes() {
  const c = dmEditandoId ? historicoCotacoes.find((x) => x.id === dmEditandoId) : null;
  $("dmBtnSalvar").textContent = c ? `Atualizar cotação nº ${c.numeroFormatado}` : "Salvar no Histórico";
  $("dmBtnNova").hidden = !c;
  $("dmBtnProposta").disabled = !dmSalvoId;
  $("dmBtnImprimir").disabled = !dmSalvoId;
  $("dmBtnImprimirDre").disabled = !dmSalvoId;
}

async function dmSalvar() {
  const msg = (t) => ($("dmMsg").textContent = t);
  const u = dmUltimo;
  if (!u) return msg("Preencha Origem, Destino e o frete antes de salvar.");
  $("dmBtnSalvar").disabled = true;
  msg("Salvando...");
  const agora = new Date();
  const editando = dmEditandoId ? historicoCotacoes.find((c) => c.id === dmEditandoId) : null;
  let ano = agora.getFullYear();
  let numero;
  if (editando) ({ numero, ano } = editando);
  else {
    try {
      numero = await proximoNumeroCotacao(ano);
    } catch (e) {
      $("dmBtnSalvar").disabled = false;
      return msg("Erro ao salvar: não foi possível gerar o número da cotação.");
    }
  }
  const m = u.montagem;
  const registro = {
    id: editando ? editando.id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    numero,
    ano,
    numeroFormatado: `${numero}/${ano}`,
    criadoEm: editando ? editando.criadoEm : agora.toISOString(),
    ...(editando ? { atualizadoEm: agora.toISOString() } : {}),
    ...(editando && editando.proposta ? { proposta: editando.proposta } : {}),
    tipo: "dre",
    vendedor: $("dmVendedor").value || "",
    origem: $("dreManualOrigem").value.trim(),
    destino: $("dreManualDestino").value.trim(),
    ufOrigem: dreManualUfOrigem,
    ufDestino: dreManualUfDestino,
    tipoVeiculoMercado: $("tipoVeiculoManual").value || "",
    valorMercadoria: u.valorMercadoria,
    fretePesoEfetivo: m.fretePeso,
    advalorem: m.seguro,
    pedagio: m.pedagio,
    impostoBase: u.impostoBase,
    aliquotaIcms: u.aliquota,
    icmsEfetivo: u.icms,
    totalEfetivo: u.freteTotal,
    reforma: rtParaSalvar(u.rt, u.freteTotal, u.icms),
    regime: u.regime.real ? u.regime : null,
    entradas: u.entradas,
  };
  if (editando) {
    historicoCotacoes[historicoCotacoes.indexOf(editando)] = registro;
    renderHistorico();
    await atualizarCotacao(registro);
  } else {
    historicoCotacoes.push(registro);
    renderHistorico();
    await inserirCotacao(registro);
  }
  dmEditandoId = registro.id;
  dmSalvoId = registro.id;
  $("dmBtnSalvar").disabled = false;
  dmAtualizarBotoes();
  msg(`Cotação nº ${registro.numeroFormatado} ${editando ? "atualizada" : "salva no histórico"}.`);
}

/** Devolve uma cotação do DRE Manual para a tela, para corrigir e salvar no mesmo número. */
function dmCarregar(id) {
  const c = historicoCotacoes.find((x) => x.id === id);
  if (!c || c.tipo !== "dre") return;
  const e = c.entradas || {};
  const set = (el, v) => ($(el).value = v ?? "");
  set("dreManualOrigem", c.origem);
  set("dreManualDestino", c.destino);
  dreManualUfOrigem = c.ufOrigem || "";
  dreManualUfDestino = c.ufDestino || "";
  if (c.tipoVeiculoMercado) set("tipoVeiculoManual", c.tipoVeiculoMercado);
  set("mkpSelecionadoManual", e.mkp ?? "");
  if (c.vendedor) set("dmVendedor", c.vendedor);
  document.querySelector(`input[name="dmBaseImposto"][value="${c.impostoBase === "iss" ? "iss" : "icms"}"]`).checked = true;
  set("dreManualFretePeso", e.fretePeso || 0);
  // cotação salva mantém o Frete Peso gravado, a não ser que ele tenha sido automático
  $("dreManualFretePeso").dataset.manual = e.fretePesoManual === false ? "" : "1";
  $("dreManualComissao").checked = e.comissaoOn ?? e.pctComissao > 0;
  set("dreManualPctSeguro", e.pctSeguro ?? 0.1);
  set("dreManualCustoContratacao", e.custoContratacao || 0);
  set("dreManualPedagio", e.pedagio || 0);
  set("dreManualCustoExtra", e.custoExtra || 0);
  set("dreManualValorMercadoria", e.valorMercadoria || 0);
  set("dreManualPctFixo", e.pctCustoFixo ?? 0);
  $("dreManualPctFixo").dataset.manual = "1";
  rtDefinir("dreManual", c.reforma, c.regime, impostoPresumidoSalvo(c));
  calcularDreManual();
  dmEditandoId = id;
  dmSalvoId = id;
  dmAtualizarBotoes();
  $("dmMsg").textContent = "";
  ativarAba("dreManual");
}

function dmNova() {
  dmEditandoId = null;
  dmSalvoId = null;
  ["dreManualOrigem", "dreManualDestino"].forEach((i) => ($(i).value = ""));
  ["dreManualFretePeso", "dreManualCustoContratacao", "dreManualPedagio", "dreManualCustoExtra", "dreManualValorMercadoria"].forEach((i) => ($(i).value = "0"));
  $("dreManualPctSeguro").value = "0.10";
  rtCampo("dreManual", "imposto").value = rtCampo("dreManual", "ativo").checked ? RT_IMPOSTO_CBS : RT_IMPOSTO;
  $("dreManualFretePeso").dataset.manual = "";
  $("dreManualComissao").checked = false;
  document.querySelector('input[name="dmBaseImposto"][value="icms"]').checked = true;
  delete $("dreManualPctFixo").dataset.manual;
  dreManualUfOrigem = "";
  dreManualUfDestino = "";
  calcularDreManual();
  dmAtualizarBotoes();
  $("dmMsg").textContent = "";
}

/** DRE salvo de uma cotação do DRE Manual, aberto pelo número no Histórico. */
function renderDreSalvo(c) {
  const e = c.entradas || {};
  const calc = (pct) => calcularDreLado(c.totalEfetivo, e.custoContratacao + e.custoExtra, c.icmsEfetivo, e.pedagio, e.valorMercadoria,
    rtImposto("dreProjetado"), pct, parseFloat($("dreProjetadoPctFixo").value) || 0, e.custoExtra, "", rtLer("dreProjetado"), rtRegime("dreProjetado"));
  // cotações anteriores à flag continuam como foram salvas
  const d = e.comissaoOn === undefined ? calc(e.pctComissao) : dreComComissao(calc, e.pctComissao);
  if (e.fretePeso > 0) d.composicao = composicaoDe(c);
  d.tributo = tributoDe(c);
  preencherTabelaDre("dreTabelaEfetivo", d);
}
function abrirDreSalvo(c) {
  dreAtualCotacaoId = c.id;
  $("dreNumeroCotacao").textContent = `— Cotação Nº ${c.numeroFormatado} (DRE manual)`;
  $("dreSubtitulo").textContent = `${c.origem || "?"} → ${c.destino || "?"} · ${fmtDataHora(c.criadoEm)} · Vendedor: ${c.vendedor || "—"} · Frete Total: ${fmtBRL(c.reforma?.total ?? c.totalEfetivo)}`;
  $("dreSingleBox").hidden = false;
  $("dreManualLadoALado").hidden = true;
  $("dreSingleTitulo").textContent = "DRE Manual";
  $("dreEfetivoVazio").hidden = true;
  $("btnExportarDreExcel").hidden = true;
  $("btnEditarCotacaoManual").hidden = false;
  rtDefinir("dreProjetado", c.reforma, c.regime, impostoPresumidoSalvo(c));
  $("dreProjetadoPctFixo").value = c.entradas?.pctCustoFixo ?? 0;
  $("dreProjetadoFixoBox").hidden = false;
  rtTravarNaBase("dreProjetado", tributoDe(c) === "ISS");
  renderDreSalvo(c);
  ativarAba("dre");
}
function abrirDetalheDreSalvo(c) {
  const linhas = [
    linhaSecao("Cotação (DRE manual)"),
    linhaCampo("Nº Cotação", c.numeroFormatado),
    linhaCampo("Data/Hora", fmtDataHora(c.criadoEm)),
    linhaCampo("Vendedor", escHtml(c.vendedor || "—")),
    linhaCampo("Origem", escHtml(c.origem || "—")),
    linhaCampo("Destino", escHtml(c.destino || "—")),
    linhaCampo("Veículo", escHtml(c.tipoVeiculoMercado || "—")),
    linhaCampo("Valor da Mercadoria", fmtBRL(c.valorMercadoria)),
    linhaSecao("Preço"),
    linhaCampo("Frete Peso", fmtBRL(c.fretePesoEfetivo)),
    linhaCampo("Seguro", fmtBRL(c.advalorem)),
    linhaCampo("Pedágio", fmtBRL(c.pedagio)),
    linhaCampo(tributoDe(c), fmtBRL(c.icmsEfetivo)),
    linhaCampo(c.reforma ? `Frete com ${tributoDe(c)}` : "Frete Total", fmtBRL(c.totalEfetivo)),
    ...linhasDetalheReforma(c.reforma),
  ];
  $("detalheCotacaoTabela").innerHTML = linhas.join("");
  $("detalheCotacaoOverlay").hidden = false;
}

function preencherVendedorDm() {
  const sel = $("dmVendedor");
  const atual = sel.value;
  const nomes = vendedoresTable.map((v) => v.nome).filter(Boolean);
  sel.innerHTML = nomes.length ? nomes.map((n) => `<option value="${escHtml(n)}">${escHtml(n)}</option>`).join("") : `<option value="">Nenhum vendedor cadastrado</option>`;
  if (nomes.includes(atual)) sel.value = atual;
}

$("dmBtnSalvar").addEventListener("click", dmSalvar);
$("dmBtnNova").addEventListener("click", dmNova);
$("dmBtnProposta").addEventListener("click", () => dmSalvoId && abrirProposta(dmSalvoId));
$("dmBtnImprimir").addEventListener("click", () => dmSalvoId && imprimirCotacao(dmSalvoId));
$("dmBtnImprimirDre").addEventListener("click", () => dmSalvoId && imprimirCotacao(dmSalvoId, true));
// mudou algo depois de salvar: proposta/PDF só depois de salvar de novo
["input", "change"].forEach((ev) => $("tab-dreManual").addEventListener(ev, (e) => {
  if (e.target.id === "dmVendedor" || e.target.closest("#dmAcoes")) return;
  if (dmSalvoId) { dmSalvoId = null; dmAtualizarBotoes(); }
}));

/* ==================== Proposta comercial ==================== */
let ppId = null;

const PP_APRESENTACAO =
  "Agradecemos a oportunidade de apresentar nossa proposta. A PortoEx transporta soluções desde 2007, com matriz em Itajaí/SC e filial em São Paulo/SP, e desenvolve operações personalizadas para cargas de valor, com atenção à segurança da sua mercadoria e informação clara durante todo o transporte.";

const PP_CAMPOS = ["cliente", "cnpj", "contato", "email", "telefone", "validade", "prazo", "pagamento", "apresentacao", "seguroModo", "generalidades", "padrao", "observacoes"];

function ppPadrao() {
  return { cliente: "", cnpj: "", contato: "", email: "", telefone: "", validade: 5, prazo: "", pagamento: "", apresentacao: PP_APRESENTACAO, seguroModo: "valor", generalidades: "", padrao: "sim", observacoes: "" };
}
function ppLer() {
  return Object.fromEntries(PP_CAMPOS.map((k) => [k, $(`pp_${k}`).value.trim()]));
}
const ppTexto = (s) => escHtml(s).replace(/\n/g, "<br>");

/** Uma generalidade por linha; linha que começa em minúscula é continuação da anterior (texto colado). */
function ppItens(texto) {
  return String(texto || "")
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^generalidades\s*:?$/i.test(l))
    .reduce((itens, l) => {
      if (itens.length && /^[a-zà-ú]/.test(l)) itens[itens.length - 1] += ` ${l}`;
      else itens.push(l);
      return itens;
    }, []);
}
const PP_CONDICOES_OPCIONAIS = ["Ajudante", "Tempo de descarga", "Descarga sem ajudante"];

function ppHtml(c, p, separarAceite = false) {
  const numero = escHtml(c.numeroFormatado || "—");
  const veic = veiculosTable.find((v) => v.tipo === c.tipoVeiculoMercado);
  const pesoMax = veic && veic.pesoMax ? `${fmtNum(veic.pesoMax, 0)} kg` : "";
  const capacidade = [veic?.cubagem && `${fmtNum(veic.cubagem, veic.cubagem % 1 ? 1 : 0)} m³`, veic?.paletes && `${fmtNum(veic.paletes, 0)} paletes`].filter(Boolean).join(" · ");
  const aliq = Number(c.aliquotaIcms || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const rt = c.reforma;
  const tributo = tributoDe(c);
  const validade = Math.max(1, parseInt(p.validade, 10) || 5);
  const linhas = [["Frete peso", c.fretePesoEfetivo]];
  const pctSeguro = c.entradas?.pctSeguro || c.pctAdvalorem || (c.valorMercadoria ? (c.advalorem / c.valorMercadoria) * 100 : 0);
  const txtSeguro = pctSeguro ? `${Number(pctSeguro).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}% sobre o valor da mercadoria` : "";
  // "Imprimir valores: Não" sai como tabela de condições: percentuais, sem pedágio/ICMS em R$ e sem total
  const semValores = p.seguroModo === "pct";
  if ((c.advalorem || 0) > 0) linhas.push(["Seguro da mercadoria", c.advalorem]);
  if ((c.pedagio || 0) > 0) linhas.push(["Pedágio", c.pedagio]);
  const naBase = !!(rt && rt.naBase);
  if (!naBase) linhas.push([`${tributo} (${aliq}%)`, c.icmsEfetivo]);
  if (rt) {
    if (!naBase) linhas.push([`Frete com ${tributo}`, c.totalEfetivo]);
    linhas.push([`CBS (${rtPct(rt.cbs)})`, rt.valorCbs], [`IBS (${rtPct(rt.ibs)})`, rt.valorIbs]);
  }
  // CBS/IBS na base do ICMS: o ICMS sai numa linha só, já com a parte sobre eles
  if (naBase) linhas.push([`ICMS (${aliq}%)`, c.icmsEfetivo + (rt.icmsExtra || 0)]);
  const total = rt ? rt.total : c.totalEfetivo;
  if (semValores) {
    linhas.splice(1);
    if ((c.advalorem || 0) > 0 && txtSeguro) linhas.push(["Seguro (sobre o valor da mercadoria)", txtSeguro.split(" ")[0]]);
    if (rt) linhas.push(["CBS", rtPct(rt.cbs)], ["IBS", rtPct(rt.ibs)]);
    linhas.push([tributo, "Conforme legislação"], ["Pedágio", "Conforme trecho operacional"]);
  }

  const gerais = ppItens(p.generalidades);
  const condicoes = GENERALIDADES_COTACAO.filter(([n]) => p.padrao !== "nao" || !PP_CONDICOES_OPCIONAIS.includes(n)).map(([n, t]) => {
    if (n === "Seguro" && semValores && txtSeguro && (c.advalorem || 0) > 0) return [n, `Seguro de ${txtSeguro}. ${t}`];
    if (n === "Validade") return [n, `Valores válidos por ${validade} dias úteis a partir da emissão e sujeitos à confirmação de disponibilidade de veículo.`];
    if (n === "Reforma tributária" && rt) return [n, textoReforma(rt, "proposta", tributo)];
    return [n, t];
  });
  if (p.prazo) condicoes.unshift(["Prazo de coleta / entrega", ppTexto(p.prazo)]);
  if (p.pagamento) condicoes.unshift(["Condição de pagamento", ppTexto(p.pagamento)]);

  const paginas = separarAceite ? 3 : 2;
  const faixa = `<header class="pp-faixa"><b>PORTO<span>EX</span></b><span>Proposta Comercial Nº ${numero}</span></header>`;
  const rodape = (n) => `<div class="pp-rodape">
      <div><b>Matriz Itajaí/SC</b> (47) 3348-1714</div><div><b>Filial São Paulo/SP</b> (11) 3498-0141</div>
      <div><b>WhatsApp</b> (47) 99759-0059</div><div>portoex.com.br</div><div class="pp-pag">Proposta ${numero} · ${n}/${paginas}</div></div>`;

  const dadosCliente = [p.cnpj && `CNPJ ${escHtml(p.cnpj)}`, p.contato && `A/C ${escHtml(p.contato)}`, p.email && escHtml(p.email), p.telefone && escHtml(p.telefone)].filter(Boolean).join(" · ");

  return `
  <section class="pp-pagina">
    <header class="pp-capa">
      <div class="pp-marca"><b>PORTO<span>EX</span></b><small>TRANSPORTANDO SOLUÇÕES</small></div>
      <div class="pp-titulo"><small>PROPOSTA COMERCIAL</small><b>Nº ${numero}</b><span>${new Date().toLocaleDateString("pt-BR")}</span></div>
    </header>
    <div class="pp-corpo">
      <div class="pp-cliente">
        <small>Preparada para</small>
        <b>${escHtml(p.cliente || "Cliente")}</b>
        ${dadosCliente ? `<span>${dadosCliente}</span>` : ""}
      </div>
      <p class="pp-intro">${ppTexto(p.apresentacao)}</p>

      <h3>Sua operação</h3>
      <div class="pp-rota">
        <div><small>Origem</small><b>${escHtml(localComUf(c.origem, c.ufOrigem))}</b></div>
        <i>&#10142;</i>
        <div><small>Destino</small><b>${escHtml(localComUf(c.destino, c.ufDestino))}</b></div>
      </div>
      <div class="pp-fichas">
        <div><small>Modalidade</small><b>Carga lotação dedicada</b></div>
        <div><small>Veículo</small><b>${escHtml(c.tipoVeiculoMercado || "A definir")}${pesoMax ? ` · até ${pesoMax}` : ""}</b>${capacidade ? `<span>Capacidade: ${capacidade}</span>` : ""}</div>
        ${c.valorMercadoria && !semValores ? `<div><small>Valor da mercadoria</small><b>${fmtBRL(c.valorMercadoria)}</b></div>` : ""}
      </div>

      <h3>Investimento</h3>
      <table class="pp-preco">
        ${linhas.map(([n, v]) => `<tr><td>${escHtml(n)}</td><td>${typeof v === "string" ? v : fmtBRL(v)}</td></tr>`).join("")}
      </table>
      ${semValores ? "" : `<div class="pp-total"><span>VALOR TOTAL DO TRANSPORTE</span><b>${fmtBRL(total)}</b></div>`}
    </div>
    ${rodape(1)}
  </section>

  <section class="pp-pagina">
    ${faixa}
    <div class="pp-corpo">
      <h3>Condições comerciais</h3>
      <div class="pp-condicoes">
        ${condicoes.map(([n, t], i) => `<div><em>${i + 1}</em><p><b>${escHtml(n)}</b>${t}</p></div>`).join("")}
      </div>
      ${gerais.length ? `<h3>Generalidades</h3><ul class="pp-gerais">${gerais.map((g) => `<li>${escHtml(g)}</li>`).join("")}</ul>` : ""}
      ${p.observacoes ? `<div class="pp-obs"><b>Observações</b><p>${ppTexto(p.observacoes)}</p></div>` : ""}
      ${separarAceite ? `</div>${rodape(2)}</section><section class="pp-pagina">${faixa}<div class="pp-corpo">` : ""}

      <h3>Aceite</h3>
      <p class="pp-aceite-txt">Declaramos estar de acordo com os valores e as condições desta proposta.</p>
      <div class="pp-assinaturas">
        <div><i></i><b>PORTOEXPRESS LOGÍSTICA LTDA</b><small>CNPJ 22.725.000/0001-91${c.vendedor ? " · " + escHtml(c.vendedor) : ""}</small></div>
        <div><i></i><b>${escHtml(p.cliente || "CLIENTE")}</b><small>Nome, cargo e data</small></div>
      </div>
      <p class="pp-lema">A nossa rota é ir além das entregas.</p>
    </div>
    ${rodape(paginas)}
  </section>`;
}

let ppSepararAceite = false;
/** A folha tem altura fixa: alguma página da prévia passou do fim? */
const ppTransbordou = () => [...$("ppPrevia").querySelectorAll(".pp-pagina")].some((s) => s.scrollHeight > s.clientHeight + 2);

function ppAtualizarPrevia() {
  const c = historicoCotacoes.find((x) => x.id === ppId);
  if (!c) return;
  const p = ppLer();
  ppSepararAceite = false;
  $("ppPrevia").innerHTML = ppHtml(c, p);
  if (ppTransbordou()) {
    ppSepararAceite = true;
    $("ppPrevia").innerHTML = ppHtml(c, p, true);
  }
  if (ppTransbordou()) $("ppMsg").textContent = "Atenção: o texto não coube na página. Reduza as generalidades ou observações.";
  else if ($("ppMsg").textContent.startsWith("Atenção")) $("ppMsg").textContent = "";
}

function abrirProposta(id) {
  const c = historicoCotacoes.find((x) => x.id === id);
  if (!c) return;
  if (c.totalEfetivo == null || c.icmsEfetivo == null) {
    alert("Esta cotação não tem o valor final calculado, então não dá para gerar a proposta.");
    return;
  }
  ppId = id;
  const dados = { ...ppPadrao(), ...(c.proposta || {}) };
  PP_CAMPOS.forEach((k) => ($(`pp_${k}`).value = dados[k] ?? ""));
  $("ppTituloModal").textContent = `Proposta comercial — Cotação Nº ${c.numeroFormatado}`;
  $("ppMsg").textContent = c.proposta ? "Proposta salva anteriormente." : "";
  $("ppOverlay").hidden = false;
  ppAtualizarPrevia();
}

async function ppSalvar() {
  const c = historicoCotacoes.find((x) => x.id === ppId);
  if (!c) return false;
  const p = ppLer();
  if (!p.cliente) {
    $("ppMsg").textContent = "Informe o nome do cliente para salvar.";
    $("pp_cliente").focus();
    return false;
  }
  c.proposta = { ...p, salvoEm: new Date().toISOString() };
  $("ppMsg").textContent = "Salvando...";
  await atualizarCotacao(c);
  renderHistorico();
  $("ppMsg").textContent = "Proposta salva.";
  return true;
}

function ppImprimir() {
  const c = historicoCotacoes.find((x) => x.id === ppId);
  if (!c) return;
  const p = ppLer();
  ppAtualizarPrevia(); // decide em quantas páginas sai
  $("cotacaoPrint").innerHTML = ppHtml(c, p, ppSepararAceite);
  const tituloOriginal = document.title;
  const estiloPagina = document.createElement("style");
  estiloPagina.textContent = "@page { size: A4; margin: 0; }";
  document.head.appendChild(estiloPagina);
  document.body.classList.add("imprimindo-cotacao");
  document.title = `Proposta-${String(c.numeroFormatado || "").replace("/", "-")}${p.cliente ? "-" + p.cliente.replace(/[\\/:*?"<>|]+/g, " ").trim() : ""}`;
  const limpar = () => {
    document.body.classList.remove("imprimindo-cotacao");
    estiloPagina.remove();
    document.title = tituloOriginal;
    $("cotacaoPrint").innerHTML = "";
    window.removeEventListener("afterprint", limpar);
  };
  window.addEventListener("afterprint", limpar);
  window.print();
}

$("ppForm").addEventListener("input", ppAtualizarPrevia);
$("ppForm").addEventListener("submit", (e) => e.preventDefault());
$("ppBtnSalvar").addEventListener("click", ppSalvar);
$("ppBtnImprimir").addEventListener("click", ppImprimir);
$("ppBtnFechar").addEventListener("click", () => ($("ppOverlay").hidden = true));
$("cmBtnProposta").addEventListener("click", () => cmSalvoId && abrirProposta(cmSalvoId));
dmAtualizarBotoes();
preencherVendedorDm();
