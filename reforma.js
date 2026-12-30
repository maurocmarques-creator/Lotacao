"use strict";
/* Reforma tributária: CBS e IBS calculados "por fora" (somados ao frete).
   Base = frete com ICMS por dentro MENOS o ICMS (LC 214/2025, art. 12, §2º, V — vale de 2026 a 2032).
   Alíquotas de 2027: CBS 10,4% (10,5% de referência, Res. Senado 61/2026, menos 0,1) e IBS 0,1%.
   No lucro presumido o imposto federal é digitável: 8% sem CBS/IBS e 5% com CBS/IBS.
   Cada tela tem seu seletor (<div class="rt-box">). */
const RT_PADRAO = { cbs: 10.4, ibs: 0.1 };
const RT_IMPOSTO = 8; // imposto federal do lucro presumido sem CBS/IBS
const RT_IMPOSTO_CBS = 5; // e com CBS/IBS

const rtNum = (v) => { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; };
const rtCentavos = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const rtPct = (v) => `${Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const rtBox = (nome) => document.querySelector(`.rt-box[data-rt="${nome}"]`);
const rtCampo = (nome, k) => rtBox(nome).querySelector(`[data-rt-k="${k}"]`);

function rtMontar() {
  document.querySelectorAll(".rt-box").forEach((box) => {
    const comRegime = box.hasAttribute("data-regime");
    const comImposto = comRegime && box.dataset.rt !== "cotacaoManual"; // lá o campo já existe no DRE
    box.innerHTML = `
      ${comRegime ? `<label class="rt-regime">Regime do DRE
        <select data-rt-k="regime"><option value="presumido">Lucro presumido</option><option value="real">Lucro real</option></select></label>` : ""}
      ${comImposto ? `<label class="rt-imposto">Imposto federal — Lucro presumido (%)<input type="number" min="0" step="0.01" data-rt-k="imposto" value="${RT_IMPOSTO}"></label>` : ""}
      <label class="rt-check"><input type="checkbox" data-rt-k="ativo"> Calcular com CBS e IBS</label>
      <div class="rt-campos" hidden>
        <label>CBS (%)<input type="number" min="0" step="0.01" data-rt-k="cbs" value="${RT_PADRAO.cbs}"></label>
        <label>IBS (%)<input type="number" min="0" step="0.01" data-rt-k="ibs" value="${RT_PADRAO.ibs}"></label>
        <label class="rt-check" title="Marcado: frete peso + seguro + pedágio + CBS/IBS, com ICMS por dentro. Desmarcado: frete peso + seguro + pedágio, com ICMS por dentro, e CBS/IBS somados por cima."><input type="checkbox" data-rt-k="naBase"> Incluir CBS/IBS na base de cálculo do ICMS</label>
        ${comRegime ? `<label class="rt-so-real">IRPJ + CSLL (%)<input type="number" min="0" step="0.01" data-rt-k="irpj" value="34"></label>` : ""}
        <small class="rt-so-presumido">Lucro presumido: imposto federal de ${RT_IMPOSTO_CBS}% com CBS e IBS e de ${RT_IMPOSTO}% sem.</small>
        <small>Base = frete sem o ICMS. No Simples Nacional a CBS/IBS fica dentro da guia do Simples.</small>
      </div>`;
    box.addEventListener("change", (e) => {
      // Lucro real: calcula CBS/IBS, fora da base do ICMS. Lucro presumido: começa sem CBS/IBS, com o imposto digitado.
      if (e.target.dataset.rtK === "regime") box.querySelector(`[data-rt-k="${e.target.value === "real" ? "naBase" : "ativo"}"]`).checked = false;
      // marcar ou desmarcar o CBS/IBS troca o percentual do imposto federal (dá para digitar outro depois)
      const imposto = box.querySelector('[data-rt-k="imposto"]');
      if (imposto && ["ativo", "regime"].includes(e.target.dataset.rtK)) {
        imposto.value = box.querySelector('[data-rt-k="ativo"]').checked && e.target.value !== "real" ? RT_IMPOSTO_CBS : RT_IMPOSTO;
      }
      rtAtualizarVisao(box);
    });
    rtAtualizarVisao(box);
  });
}

/** Mostra as alíquotas quando o seletor está ligado ou o regime é Lucro real. */
function rtAtualizarVisao(box) {
  const real = box.querySelector('[data-rt-k="regime"]')?.value === "real";
  box.querySelector(".rt-campos").hidden = !(real || box.querySelector('[data-rt-k="ativo"]').checked);
  box.querySelectorAll(".rt-so-real").forEach((el) => (el.hidden = !real));
  box.querySelectorAll(".rt-so-presumido").forEach((el) => (el.hidden = real));
  const ativo = box.querySelector('[data-rt-k="ativo"]');
  if (real) ativo.checked = true; // lucro real sempre tem CBS/IBS
  ativo.disabled = real;
  const imposto = box.querySelector('[data-rt-k="imposto"]');
  if (imposto) imposto.closest("label").hidden = real;
}

/** Regime do DRE: {real, cbs, ibs, irpj}. Lucro real usa CBS/IBS mesmo com o "por fora" desligado. */
function rtRegime(nome) {
  if (!rtBox(nome) || !rtBox(nome).hasAttribute("data-regime")) return { real: false };
  return { real: rtCampo(nome, "regime").value === "real", cbs: rtNum(rtCampo(nome, "cbs").value), ibs: rtNum(rtCampo(nome, "ibs").value), irpj: rtNum(rtCampo(nome, "irpj").value) };
}

/** % de imposto federal digitado no seletor (null se o seletor não tem o campo). */
function rtImposto(nome) {
  const el = rtBox(nome)?.querySelector('[data-rt-k="imposto"]');
  return el ? rtNum(el.value) : null;
}

/** Com ISS não existe "CBS/IBS na base do ICMS": desmarca e trava a opção. */
function rtTravarNaBase(nome, travar) {
  if (!rtBox(nome)) return;
  const campo = rtCampo(nome, "naBase");
  if (travar) campo.checked = false;
  campo.disabled = travar;
}

/** null quando o seletor está desligado; senão {cbs, ibs} em % e naBase. */
function rtLer(nome) {
  if (!rtBox(nome) || !(rtCampo(nome, "ativo").checked || rtRegime(nome).real)) return null;
  return { cbs: rtNum(rtCampo(nome, "cbs").value), ibs: rtNum(rtCampo(nome, "ibs").value), naBase: rtCampo(nome, "naBase").checked };
}

/** Deixa o seletor como foi salvo (rt = objeto salvo ou null/undefined = desligado). */
function rtDefinir(nome, rt, regime, imposto) {
  if (!rtBox(nome)) return;
  const real = regime && regime.real ? regime : null;
  rtCampo(nome, "ativo").checked = !!rt;
  rtCampo(nome, "naBase").checked = !!rt?.naBase;
  rtCampo(nome, "naBase").disabled = false;
  const campoImposto = rtBox(nome).querySelector('[data-rt-k="imposto"]');
  if (campoImposto) campoImposto.value = imposto ?? (rt && !real ? RT_IMPOSTO_CBS : RT_IMPOSTO);
  ["cbs", "ibs"].forEach((k) => (rtCampo(nome, k).value = rt?.[k] ?? real?.[k] ?? RT_PADRAO[k]));
  if (rtBox(nome).hasAttribute("data-regime")) {
    rtCampo(nome, "regime").value = real ? "real" : "presumido";
    rtCampo(nome, "irpj").value = real?.irpj ?? 34;
  }
  rtAtualizarVisao(rtBox(nome));
}

/** CBS e IBS por fora de um frete (com ICMS por dentro). Sem rt, o total é o próprio frete.
 *  Com rt.naBase, CBS/IBS entram na base do ICMS: o ICMS sobre eles (icmsExtra, por dentro,
 *  na mesma alíquota do frete) também é somado ao total. A base de CBS/IBS continua sem ICMS. */
function rtCalcular(frete, icms, rt) {
  const base = Math.max((Number(frete) || 0) - (Number(icms) || 0), 0);
  const cbs = rt ? rtCentavos(base * (rt.cbs / 100)) : 0;
  const ibs = rt ? rtCentavos(base * (rt.ibs / 100)) : 0;
  const icmsExtra = rt && rt.naBase && base ? rtCentavos((cbs + ibs) * ((Number(icms) || 0) / base)) : 0;
  return { base, cbs, ibs, icmsExtra, naBase: !!(rt && rt.naBase), total: (Number(frete) || 0) + cbs + ibs + icmsExtra };
}

/** Dados de CBS/IBS para guardar junto da cotação. */
function rtParaSalvar(rt, frete, icms) {
  if (!rt || frete === null || frete === undefined) return null;
  const r = rtCalcular(frete, icms, rt);
  return { cbs: rt.cbs, ibs: rt.ibs, naBase: !!rt.naBase, valorCbs: r.cbs, valorIbs: r.ibs, icmsExtra: r.icmsExtra, total: r.total };
}

function rtAoMudar(nome, fn) {
  const box = rtBox(nome);
  if (!box) return;
  box.addEventListener("input", fn);
  box.addEventListener("change", fn);
}

rtMontar();
