/**
 * "Me explica minha carteira": assistente local, sem servidor.
 * Responde só com base nos lançamentos, comunicados e na frota, e sempre
 * aponta as fontes. Também roda cenários de preço por marca/tipo de veículo.
 */
import { brl, meses } from "./data";
import {
    CENARIO_BASE,
    type Cenario,
    type Choque,
    comunicadosDoMes,
    CUSTO_FINANCEIRO_TOTAL,
    doMes,
    ehResultado,
    frota,
    lancamentos,
    MESES_LONGOS,
    marcas,
    OBRIGACAO_INVESTIDORES,
    PARTICIPACAO,
    type ResultadoCenario,
    resultadoCarteira,
    simular,
    suaParte,
    type Tipo,
} from "./operacao";

export type Fonte = { tipo: "lancamento" | "comunicado"; id: string; mes: number; rotulo: string; valor?: number };
export type Resposta = {
    texto: string[];
    fontes: Fonte[];
    cenario?: { descricao: string; base: ResultadoCenario; simulado: ResultadoCenario };
    sugestoes?: string[];
};

export const SUGESTOES_INICIAIS = [
    "Por que setembro caiu?",
    "E se o preço do elétrico da BYD subir 10%?",
    "E se os carros a combustão caírem 5%?",
    "Qual foi o melhor mês?",
];

/** Perguntas de exemplo da página do assistente, por assunto. */
export const EXEMPLOS_ASSISTENTE = [
    { grupo: "Meses", icone: "pi pi-calendar", perguntas: ["Por que setembro caiu?", "O que aconteceu em outubro?", "Qual foi o pior mês?"] },
    {
        grupo: "Preço por marca e tipo",
        icone: "pi pi-car",
        perguntas: ["E se o preço do elétrico da BYD subir 10%?", "E se os carros a combustão caírem 5%?", "E se combustão subir 5% e elétricos caírem 10%?"],
    },
    { grupo: "Operação", icone: "pi pi-wrench", perguntas: ["E se a manutenção subir 50%?", "E se os carros ficarem 30 dias a mais parados?"] },
    { grupo: "Carteira", icone: "pi pi-wallet", perguntas: ["Me explica minha carteira", "Quanto rendeu no total?"] },
];

/* ---------------------------------------------------------------- texto */

const normalizar = (s: string) =>
    s
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "");
const pct = (v: number, casas = 1) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
const sinal = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + brl(Math.abs(v));
/** Só a primeira letra em minúscula: mantém "BYD", "HB20" etc. */
const inicioMinusculo = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const pp = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`;

const ALIAS_MARCA: Record<string, string> = {
    byd: "BYD",
    dolphin: "BYD",
    gwm: "GWM",
    ora: "GWM",
    renault: "Renault",
    kwid: "Renault",
    chevrolet: "Chevrolet",
    gm: "Chevrolet",
    onix: "Chevrolet",
    volkswagen: "Volkswagen",
    vw: "Volkswagen",
    polo: "Volkswagen",
    fiat: "Fiat",
    argo: "Fiat",
    toyota: "Toyota",
    corolla: "Toyota",
    hyundai: "Hyundai",
    hb20: "Hyundai",
};

const MESES_BUSCA = MESES_LONGOS.map((longo, i) => ({ i, re: new RegExp(`\\b(${longo}|${normalizar(meses[i] ?? "")})\\b`) }));

const acharMes = (q: string): number | null => {
    for (const m of MESES_BUSCA) if (m.re.test(q)) return m.i;
    if (/\b(ultimo mes|mes passado|este mes|esse mes|mes atual)\b/.test(q)) return meses.length - 1;
    return null;
};

const fonteLanc = (id: string): Fonte => {
    const lanc = lancamentos.find((x) => x.id === id)!;
    return { tipo: "lancamento", id, mes: lanc.mes, rotulo: lanc.descricao, valor: lanc.valor };
};
const fontesComunicados = (mes: number): Fonte[] => comunicadosDoMes(mes).map((c) => ({ tipo: "comunicado", id: c.id, mes, rotulo: c.titulo }));

/* ------------------------------------------------------------- intenções */

/** Explica o resultado de um mês com os lançamentos que mais pesaram. */
const explicarMes = (mes: number, q: string): Resposta => {
    const carteira = resultadoCarteira(mes);
    const voce = suaParte(carteira);
    const anterior = mes > 0 ? suaParte(resultadoCarteira(mes - 1)) : null;
    const lancs = doMes(mes).filter(ehResultado);
    const nome = MESES_LONGOS[mes];
    const texto: string[] = [];

    if (!lancs.length) {
        return {
            texto: [`Em ${nome} ainda não houve resultado: foi o mês de compra e preparação dos primeiros veículos.`, `O capital foi alocado na frota, por isso o patrimônio ficou estável.`],
            fontes: [...doMes(mes).map((l) => fonteLanc(l.id)), ...fontesComunicados(mes)],
            sugestoes: ["Por que julho subiu?", "Qual foi o melhor mês?"],
        };
    }

    const perguntouQueda = /\b(caiu|cai|queda|perdeu|perda|negativ|baixou|piorou)\b/.test(q);
    const perguntouAlta = /\b(subiu|sobe|alta|ganhou|melhorou|cresceu)\b/.test(q);
    if (perguntouQueda && voce >= 0) texto.push(`Na verdade ${nome} não caiu: fechou positivo em ${sinal(voce)} para você.`);
    else if (perguntouAlta && voce < 0) texto.push(`Na verdade ${nome} não subiu: fechou negativo em ${sinal(voce)} para você.`);

    texto.push(
        `${nome[0].toUpperCase()}${nome.slice(1)} fechou em ${sinal(voce)} para você (${sinal(carteira)} na carteira coletiva, da qual você tem ${pct(PARTICIPACAO, 0)})` +
            (anterior !== null ? `, contra ${sinal(anterior)} no mês anterior.` : "."),
    );

    const negativos = lancs.filter((l) => l.valor < 0).sort((a, b) => a.valor - b.valor);
    const positivos = lancs.filter((l) => l.valor > 0).sort((a, b) => b.valor - a.valor);
    if (voce < 0 && negativos.length) {
        const top = negativos.slice(0, 3);
        texto.push(`O que derrubou o mês: ${top.map((l) => `${inicioMinusculo(l.descricao)} (${sinal(l.valor)})`).join("; ")}.`);
        if (positivos.length) texto.push(`Do lado positivo, ${positivos.map((l) => `${inicioMinusculo(l.descricao)} (${sinal(l.valor)})`).join(" e ")} não foi suficiente para compensar.`);
    } else {
        if (positivos.length) texto.push(`O resultado veio de ${positivos.map((l) => `${inicioMinusculo(l.descricao)} (${sinal(l.valor)})`).join(" e ")}.`);
        if (negativos.length) texto.push(`Custos do mês: ${negativos.map((l) => `${inicioMinusculo(l.descricao)} (${sinal(l.valor)})`).join("; ")}.`);
    }
    const coms = comunicadosDoMes(mes);
    if (coms.length) texto.push(`Contexto: ${coms.map((c) => c.texto).join(" ")}`);

    const ordem = voce < 0 ? [...negativos, ...positivos] : [...positivos, ...negativos];
    return {
        texto,
        fontes: [...ordem.map((l) => fonteLanc(l.id)), ...fontesComunicados(mes)],
        sugestoes: mes === 3 ? ["E se os elétricos caírem mais 8%?", "E se a manutenção subir 30%?"] : ["Qual foi o pior mês?", "Quanto rendeu no total?"],
    };
};

const melhorPior = (melhor: boolean): Resposta => {
    const valores = meses.map((_, i) => ({ i, v: suaParte(resultadoCarteira(i)) })).filter((x) => x.i > 0);
    const alvo = valores.reduce((a, b) => (melhor ? (b.v > a.v ? b : a) : b.v < a.v ? b : a));
    const r = explicarMes(alvo.i, "");
    r.texto.unshift(`O ${melhor ? "melhor" : "pior"} mês até agora foi ${MESES_LONGOS[alvo.i]}.`);
    return r;
};

const total = (): Resposta => {
    const soma = meses.reduce((s, _, i) => s + suaParte(resultadoCarteira(i)), 0);
    const positivos = meses.map((_, i) => i).filter((i) => i > 0 && resultadoCarteira(i) > 0).length;
    return {
        texto: [
            `Desde junho, a carteira gerou ${sinal(soma)} para você, ou ${pct(soma / 20_000, 2)} sobre os R$ 20.000,00 aportados.`,
            `Foram ${positivos} meses positivos e 1 negativo (setembro). A remuneração do contrato é de até 3% ao mês, em juros simples, sobre o valor aportado.`,
        ],
        fontes: meses.flatMap((_, i) => doMes(i).filter(ehResultado).slice(0, 1).map((l) => fonteLanc(l.id))),
        sugestoes: ["Por que setembro caiu?", "Qual foi o melhor mês?"],
    };
};

const carteira = (): Resposta => {
    const eletricos = frota.filter((v) => v.tipo === "Elétrico");
    const base = simular(CENARIO_BASE);
    return {
        texto: [
            `Você tem R$ 20.000,00 numa carteira coletiva de R$ 400.000,00 (${pct(PARTICIPACAO, 0)}). O dinheiro compra veículos antes do leilão, prepara e revende.`,
            `A frota atual tem ${frota.length} veículos: ${eletricos.length} elétricos (${eletricos.map((v) => `${v.marca} ${v.modelo}`).join(", ")}) e ${frota.length - eletricos.length} a combustão.`,
            `No cenário-base, a operação projeta margem de ${pct(base.margem)} no ciclo de 6 meses. O custo contratado é ${pct(OBRIGACAO_INVESTIDORES, 0)} para os investidores e ${pct(CUSTO_FINANCEIRO_TOTAL)} somando a rede.`,
        ],
        fontes: [],
        sugestoes: ["E se o preço dos elétricos cair 10%?", "E se os carros ficarem 30 dias a mais parados?"],
    };
};

/* ------------------------------------------------------------- cenários */

type Interpretado = { cenario: Cenario; partes: string[]; assumiu: string[] };

const NEG = /\b(cai|cair|caiu|caem|cairem|queda|baix|reduz|desvaloriz|despenc|recu|diminu|menos|perde)/;
const POS = /\b(sobe|subir|subiu|sobem|subirem|alta|aument|valoriz|encarec|cresc|mais caro|dispar)/;

/** Lê cada trecho ("BYD subir 10% e combustão cair 5%") como um choque separado. */
const interpretarCenario = (q: string): Interpretado | null => {
    const trechos = q.split(/\s+e\s+|,|;|\s+mas\s+/).filter(Boolean);
    const cenario: Cenario = { preco: [], manutencao: 0, diasExtras: 0 };
    const partes: string[] = [];
    const assumiu: string[] = [];

    for (const t of trechos) {
        const num = t.match(/(\d+(?:[.,]\d+)?)\s*(%|por cento)/);
        const dias = t.match(/(\d+)\s*dias?/);
        const negativo = NEG.test(t) && !POS.test(t);
        const sinalT = negativo ? -1 : 1;
        const temManut = /\b(manutenc|reparo|peca|pecas|oficina|conserto|preparac)/.test(t);
        const temParado = /\b(parad|inativ|encalh|demor|patio|sem vender|giro)/.test(t) || (!!dias && !num);

        if (temParado) {
            const d = dias ? Number(dias[1]) : 30;
            if (!dias) assumiu.push("30 dias");
            cenario.diasExtras += negativo ? -d : d;
            partes.push(`${d} dias a ${negativo ? "menos" : "mais"} parado por giro`);
            continue;
        }
        if (temManut) {
            const v = num ? Number(num[1].replace(",", ".")) / 100 : 0.2;
            if (!num) assumiu.push("20% na manutenção");
            cenario.manutencao += sinalT * v;
            partes.push(`custos de manutenção ${negativo ? "caindo" : "subindo"} ${pct(v, 0)}`);
            continue;
        }

        const marca = Object.entries(ALIAS_MARCA).find(([k]) => new RegExp(`\\b${k}\\b`).test(t))?.[1];
        const tipo: Tipo | undefined = /\b(eletric|ev|bateria)/.test(t) ? "Elétrico" : /\b(combust|gasolina|flex|etanol|diesel)/.test(t) ? "Combustão" : undefined;
        const falaDePreco = /\b(preco|valor|revenda|tabela|fipe|mercado|carro|carros|veiculo|veiculos)\b/.test(t) || !!marca || !!tipo;
        if (!falaDePreco || (!num && !NEG.test(t) && !POS.test(t))) continue;

        const v = num ? Number(num[1].replace(",", ".")) / 100 : 0.1;
        if (!num) assumiu.push("10% no preço");
        const choque: Choque = { pct: sinalT * v, ...(tipo ? { tipo } : {}), ...(marca ? { marca } : {}) };
        cenario.preco.push(choque);
        const alvo = marca ? `${tipo ? (tipo === "Elétrico" ? "elétricos" : "carros a combustão") + " da " : "veículos da "}${marca}` : tipo ? (tipo === "Elétrico" ? "elétricos" : "carros a combustão") : "todos os veículos";
        partes.push(`preço de revenda dos ${alvo} ${negativo ? "caindo" : "subindo"} ${pct(v, 0)}`);
    }
    return partes.length ? { cenario, partes, assumiu } : null;
};

const responderCenario = (i: Interpretado): Resposta => {
    const base = simular(CENARIO_BASE);
    const sim = simular(i.cenario);
    const dif = sim.resultado - base.resultado;
    const afetados = sim.veiculos.filter((v, k) => Math.abs(v.resultado - (base.veiculos[k]?.resultado ?? 0)) > 0.5);
    const semEfeito = i.cenario.preco.length > 0 && afetados.length === 0;
    const marcaSemFrota = i.cenario.preco.find((c) => c.marca && !frota.some((v) => v.marca === c.marca && (!c.tipo || v.tipo === c.tipo)));

    const texto: string[] = [`Simulei ${i.partes.join(" e ")}.`];
    if (i.assumiu.length) texto.push(`Como você não disse quanto, usei ${i.assumiu.join(" e ")}.`);
    if (semEfeito || marcaSemFrota) {
        texto.push(
            marcaSemFrota
                ? `Não há ${marcaSemFrota.tipo ? (marcaSemFrota.tipo === "Elétrico" ? "elétricos" : "carros a combustão") + " da " : "veículos da "}${marcaSemFrota.marca} na frota atual, então esse choque não muda o resultado.`
                : "Nenhum veículo da frota atual é afetado por esse cenário.",
        );
        texto.push(`Marcas na frota: ${marcas.join(", ")}.`);
    }
    if (!afetados.length) {
        return { texto, fontes: [], sugestoes: ["E se o preço do elétrico da BYD subir 10%?", "E se os carros a combustão caírem 5%?"] };
    }
    texto.push(
        `Resultado projetado do ciclo: ${brl(base.resultado)} → ${brl(sim.resultado)} (${sinal(dif)}). Margem sobre o capital: ${pct(base.margem)} → ${pct(sim.margem)} (${pp(sim.margem - base.margem)}).`,
    );
    if (afetados.length && afetados.length < frota.length) texto.push(`Veículos afetados: ${afetados.map((v) => `${v.marca} ${v.modelo}`).join(", ")}.`);
    texto.push(
        sim.cobreCustoTotal
            ? `A margem ${dif < 0 ? "ainda " : ""}cobre o custo contratado de ${pct(CUSTO_FINANCEIRO_TOTAL)} (investidores + rede).`
            : sim.cobreInvestidores
              ? `Nesse cenário a margem cobre os ${pct(OBRIGACAO_INVESTIDORES, 0)} dos investidores, mas não o custo total de ${pct(CUSTO_FINANCEIRO_TOTAL)} com a rede.`
              : `Atenção: nesse cenário a margem não cobre nem os ${pct(OBRIGACAO_INVESTIDORES, 0)} prometidos aos investidores. A diferença precisaria sair da reserva.`,
    );
    texto.push("A remuneração do contrato não muda (até 3% a.m.); o que varia é a folga da operação para pagá-la.");

    return {
        texto,
        // o histórico de setembro é a evidência de como elétricos reagem a choques de preço
        fontes: afetados.some((v) => v.tipo === "Elétrico") && i.cenario.preco.length
            ? [fonteLanc("L0901"), { tipo: "comunicado", id: "C0901", mes: 3, rotulo: "Queda no preço dos elétricos usados" }]
            : [],
        cenario: { descricao: i.partes.join(" e "), base, simulado: sim },
        sugestoes: ["E se os carros ficarem 30 dias a mais parados?", "E se a manutenção subir 50%?", "E se combustão subir 5% e elétricos caírem 10%?"],
    };
};

/* ------------------------------------------------------------- roteador */

export const responder = (pergunta: string): Resposta => {
    const q = normalizar(pergunta.trim());
    if (!q) return { texto: ["Escreva uma pergunta sobre a sua carteira."], fontes: [], sugestoes: SUGESTOES_INICIAIS };

    const cen = interpretarCenario(q);
    const pedeSimulacao = /\b(e se|se o|se a|se os|se as|simul|cenario|caso)\b/.test(q) || /%/.test(q);
    if (cen && pedeSimulacao) return responderCenario(cen);

    if (/\b(melhor mes|mes mais forte|maior resultado)\b/.test(q)) return melhorPior(true);
    if (/\b(pior mes|mes mais fraco|menor resultado)\b/.test(q)) return melhorPior(false);
    if (/\b(quanto (rendeu|ganhei|deu)|total|acumulad|desde o inicio)\b/.test(q) && acharMes(q) === null) return total();

    const mes = acharMes(q);
    if (mes !== null) return explicarMes(mes, q);
    if (cen) return responderCenario(cen);
    if (/\b(carteira|frota|aloca|como funciona|onde esta|meu dinheiro)\b/.test(q)) return carteira();

    return {
        texto: [
            "Não encontrei isso nos lançamentos e comunicados da carteira.",
            "Posso explicar um mês específico, comparar meses ou simular mudanças de preço por marca ou tipo (elétrico ou combustão), de manutenção e de tempo parado.",
        ],
        fontes: [],
        sugestoes: SUGESTOES_INICIAIS,
    };
};

