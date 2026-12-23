import type { Contexto, UsuarioSessao } from "../../contexto";
import type { ArquivoRecebido } from "../../shared/arquivo";
import { detectarTipoDocumento } from "../../shared/arquivo";
import { auditar } from "../../shared/auditoria";
import { mascararCpf } from "../../shared/cpf";
import { conflito, erroValidacao, naoEncontrado } from "../../shared/erros";
import { agoraIso } from "../../shared/tempo";
import { gerarPdf, type LinhaPdf } from "../../shared/pdf";
import { guardarDocumento, lerArquivoGuardado } from "../documentos/servico";
import { ativarAporte } from "../pagamentos/servico";
import { aplicarBps } from "./modelo-a";
import { detalharAporte } from "./servico";

/**
 * Contrato de cada aporte: o PDF gerado pelo sistema, a confirmação do pagamento
 * pelo administrador e o PDF assinado, que o administrador anexa e o investidor baixa.
 */

const brl = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const pct = (bps: number) => `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

/** O aporte, se quem pede pode vê-lo (o próprio investidor ou o administrador). */
const aporteVisivel = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    const a = await ctx.db.selectFrom("aportes_simulados").selectAll().where("id", "=", id).executeTakeFirst();
    if (!a || (ator.perfil === "usuario" && a.investidor_id !== ator.id)) throw naoEncontrado("Aporte não encontrado.");
    return a;
};

/** Nome do arquivo do contrato: contrato-elev-2026-12-01-ab12cd34.pdf */
export const nomeDoContrato = (a: { id: string; data_aporte: string }, assinado = false) => `contrato-elev-${a.data_aporte}-${a.id.slice(0, 8)}${assinado ? "-assinado" : ""}.pdf`;

/** PDF do contrato do aporte (gerado na hora com os dados gravados no aporte). */
export const contratoPdf = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    const a = await aporteVisivel(ctx, ator, id);
    const inv = await ctx.db.selectFrom("usuarios").selectAll().where("id", "=", a.investidor_id).executeTakeFirstOrThrow();
    const mensal = aplicarBps(a.principal_centavos, a.taxa_investidor_mes_bps);
    const endereco = [inv.logradouro && `${inv.logradouro}, ${inv.numero ?? "s/n"}`, inv.complemento, inv.bairro, inv.cidade && `${inv.cidade}/${inv.uf}`, inv.cep && `CEP ${inv.cep.replace(/(\d{5})(\d{3})/, "$1-$2")}`]
        .filter(Boolean)
        .join(" · ");
    const linhas: LinhaPdf[] = [
        { texto: "ELEV INVEST", tamanho: 18, negrito: true },
        { texto: "Contrato de participação na carteira", tamanho: 13, negrito: true, espaco: 4 },
        { texto: `Contrato nº ${a.id.slice(0, 8).toUpperCase()} · emitido em ${dataBr(agoraIso())}`, tamanho: 9 },
        { texto: "ELEV Invest - Rendimento pré fixado de 3% ao mês, com contrato por 12 meses. Liquidez imediata dentro das regras do contrato.", tamanho: 9, negrito: true, espaco: 6 },

        { texto: "1. Partes", tamanho: 11, negrito: true, espaco: 14 },
        { texto: "CONTRATADA: ELEV Investing (razão social, CNPJ e endereço a preencher pela ELEV).", espaco: 4 },
        { texto: `INVESTIDOR: ${inv.nome}, CPF ${mascararCpf(inv.cpf) ?? "não informado"}, e-mail ${inv.email}.` },
        ...(endereco ? [{ texto: `Endereço: ${endereco}.` }] : []),

        { texto: "2. Aporte", tamanho: 11, negrito: true, espaco: 14 },
        { texto: `Valor aportado: ${brl(a.principal_centavos)}.`, espaco: 4 },
        { texto: `Data do aporte: ${dataBr(a.data_aporte)}. Prazo: ${a.prazo_meses} meses. Vencimento: ${dataBr(a.vencimento)}.` },
        {
            texto:
                a.status === "ativo"
                    ? `Pagamento confirmado pela ELEV em ${dataBr(a.pagamento_confirmado_em ?? a.criado_em)}.`
                    : "Pagamento ainda não confirmado: o contrato só produz efeitos depois da confirmação do pagamento pela ELEV.",
        },

        { texto: "3. Remuneração", tamanho: 11, negrito: true, espaco: 14 },
        { texto: `Rendimento fixo de ${pct(a.taxa_investidor_mes_bps)} ao mês, em juros simples, sobre o valor aportado: ${brl(mensal)} por mês.`, espaco: 4 },
        { texto: `Rendimento total no prazo: ${brl(a.rendimento_total_centavos)}. O rendimento é creditado mensalmente, na data de aniversário do aporte, e pode ser sacado.` },
        { texto: `No vencimento, o valor aportado (${brl(a.principal_centavos)}) é restituído ao investidor. Total previsto: ${brl(a.principal_centavos + a.rendimento_total_centavos)}.` },
        { texto: "O rendimento do investidor não depende do resultado de cada lote da carteira." },

        { texto: "4. Saques", tamanho: 11, negrito: true, espaco: 14 },
        { texto: "Os saques são pagos por Pix, somente para chave em nome do investidor (CPF ou e-mail da conta), em até 2 dias úteis após o pedido.", espaco: 4 },
        { texto: "Cada pedido de saque é de no mínimo R$ 100,00, e só pode haver um pedido em andamento por vez." },

        { texto: "5. Dados pessoais", tamanho: 11, negrito: true, espaco: 14 },
        { texto: "Os dados do investidor são tratados conforme o aviso de privacidade aceito no cadastro, para execução deste contrato e cumprimento de obrigações legais (LGPD).", espaco: 4 },

        { texto: "6. Assinaturas", tamanho: 11, negrito: true, espaco: 14 },
        { texto: "_______________________________________          _______________________________________", espaco: 30 },
        { texto: `ELEV Investing                                                              ${inv.nome}`, tamanho: 9 },
    ];
    await auditar(ctx.db, { atorId: ator.id, acao: "contrato.gerado", alvoTipo: "aporte", alvoId: a.id });
    return { nome: nomeDoContrato(a), conteudo: gerarPdf(linhas) };
};

/** Administrador confirma que o dinheiro chegou (TED, depósito...): o aporte passa a render e a gerar comissão. */
export const confirmarPagamento = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    if (!(await ativarAporte(ctx.db, id, { porId: ator.id }))) {
        const existe = await ctx.db.selectFrom("aportes_simulados").select(["id", "status"]).where("id", "=", id).executeTakeFirst();
        if (!existe) throw naoEncontrado("Aporte não encontrado.");
        if (existe.status === "nao_pago") throw conflito("aporte_nao_pago", "Este aporte está marcado como não pago. Desfaça a marcação antes de confirmar.");
        throw conflito("pagamento_ja_confirmado", "O pagamento deste aporte já foi confirmado.");
    }
    return detalharAporte(ctx, id, ator);
};

/**
 * O dinheiro não veio: o aporte sai das listas (não rende nem gera comissão). Dá para desfazer.
 * Vale também para um aporte confirmado à mão (reverter); o pago online não, porque o dinheiro entrou de fato.
 */
export const marcarNaoPago = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    const a = await aporteVisivel(ctx, ator, id);
    if (a.status === "nao_pago") return detalharAporte(ctx, id, ator);
    if (a.status === "ativo") {
        const pagoOnline = await ctx.db.selectFrom("pagamentos").select("id").where("aporte_id", "=", id).where("status", "=", "pago").executeTakeFirst();
        if (pagoOnline) throw conflito("pago_online", "Este aporte foi pago online: o dinheiro entrou, então ele não pode ser marcado como não pago.");
    }
    await ctx.db.transaction().execute(async (trx) => {
        await trx
            .updateTable("aportes_simulados")
            .set({ status: "nao_pago", pagamento_confirmado_em: null, pagamento_confirmado_por: null })
            .where("id", "=", id)
            .where("status", "in", ["aguardando_pagamento", "ativo"])
            .execute();
        await auditar(trx, {
            atorId: ator.id,
            acao: "aporte.nao_pago",
            alvoTipo: "aporte",
            alvoId: id,
            detalhes: { antes: a.status, confirmadoEm: a.pagamento_confirmado_em, confirmadoPor: a.pagamento_confirmado_por },
        });
    });
    return detalharAporte(ctx, id, ator);
};

/** Desfaz o "não pago": o aporte volta a aguardar pagamento. */
export const desfazerNaoPago = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    const a = await aporteVisivel(ctx, ator, id);
    if (a.status === "nao_pago") {
        await ctx.db.transaction().execute(async (trx) => {
            await trx.updateTable("aportes_simulados").set({ status: "aguardando_pagamento" }).where("id", "=", id).where("status", "=", "nao_pago").execute();
            await auditar(trx, { atorId: ator.id, acao: "aporte.nao_pago_desfeito", alvoTipo: "aporte", alvoId: id });
        });
    }
    return detalharAporte(ctx, id, ator);
};

/** Administrador anexa o contrato assinado (só PDF). Anexar de novo substitui o anterior. */
export const anexarContratoAssinado = async (ctx: Contexto, ator: UsuarioSessao, id: string, arquivo: ArquivoRecebido | null) => {
    const a = await aporteVisivel(ctx, ator, id);
    if (!arquivo || arquivo.conteudo.length === 0) throw erroValidacao({ documento: "Envie o PDF do contrato assinado." });
    const tipo = detectarTipoDocumento(arquivo.conteudo);
    if (tipo?.mime !== "application/pdf") throw erroValidacao({ documento: "Envie o contrato assinado em PDF." });
    const guardado = await guardarDocumento(ctx, { ...arquivo, ...tipo });
    try {
        await ctx.db.transaction().execute(async (trx) => {
            await trx.insertInto("documentos").values(guardado.registro).execute();
            await trx.updateTable("aportes_simulados").set({ contrato_assinado_id: guardado.id, contrato_assinado_em: agoraIso() }).where("id", "=", a.id).execute();
            await auditar(trx, { atorId: ator.id, acao: "contrato.assinado_anexado", alvoTipo: "aporte", alvoId: a.id, detalhes: { documentoId: guardado.id, substituiu: a.contrato_assinado_id } });
        });
    } catch (e) {
        await guardado.desfazer();
        throw e;
    }
    return detalharAporte(ctx, a.id, ator);
};

/** Contrato assinado: o próprio investidor ou o administrador baixam; cada acesso fica auditado. */
export const contratoAssinado = async (ctx: Contexto, ator: UsuarioSessao, id: string) => {
    const a = await aporteVisivel(ctx, ator, id);
    if (!a.contrato_assinado_id) throw naoEncontrado("O contrato assinado ainda não foi anexado.");
    const doc = await ctx.db.selectFrom("documentos").selectAll().where("id", "=", a.contrato_assinado_id).executeTakeFirstOrThrow();
    const conteudo = await lerArquivoGuardado(ctx, doc.chave_armazenamento);
    await auditar(ctx.db, { atorId: ator.id, acao: "contrato.assinado_baixado", alvoTipo: "aporte", alvoId: a.id });
    return { nome: nomeDoContrato(a, true), conteudo };
};
