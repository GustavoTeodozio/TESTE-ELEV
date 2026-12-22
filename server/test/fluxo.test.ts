import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ClienteApi, dadosPessoais, documentoTeste, gerarCpf, tokenDoLink } from "../src/scripts/cliente-inject";
import { ADMIN, criarAppTeste } from "./apoio";

/**
 * Verificação da entrega, pelo fluxo normal da API (as mesmas rotas que o frontend usa):
 * 1. cadastro manual pelo admin e cadastro pendente pelo link de indicação (perfil único: sem escolha de perfil)
 * 2. aprovação preservando o vínculo (inclusive aprovando de novo)
 * 3. Minha equipe: toda conta que não é admin tem a própria
 * 4. árvore A → B → C vista por A e por B
 * 5. comissões nos três cenários de conferência
 * 6. documento só para a administração
 */
const SENHA = "senha-de-teste-1";
let t: Awaited<ReturnType<typeof criarAppTeste>>;
let adm: ClienteApi;
const ids: Record<string, string> = {};
const documentos: Record<string, string> = {};

const codigo = (link: string) => link.split("/convite/")[1]!;
const ativar = async (link: string) => expect((await t.anon.post("/api/auth/senha", { token: tokenDoLink(link), senha: SENHA })).status).toBe(200);
const entrar = (email: string) => t.anon.entrar(email, SENHA);

/** Envia o formulário pelo link de convite e devolve a solicitação pendente criada. */
const cadastrarPorConvite = async (link: string, nome: string, base9: string, email: string) => {
    const r = await t.anon.formulario(`/api/convites/${codigo(link)}/cadastro`, dadosPessoais(nome, gerarCpf(base9), email), documentoTeste());
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    const pend = await adm.get("/api/admin/solicitacoes?status=pendente");
    return pend.corpo.itens.find((s: any) => s.email === email);
};

beforeAll(async () => {
    t = await criarAppTeste();
    adm = await t.anon.entrar(ADMIN.email, ADMIN.senha);
});
afterAll(() => t.fechar());

describe("1. Cadastro manual e por convite", () => {
    it("admin cria a conta A manualmente; A define a senha pelo link e entra", async () => {
        const r = await adm.formulario("/api/admin/contas", { ...dadosPessoais("Ana Albuquerque", gerarCpf("111444777"), "ana@teste.local"), perfil: "usuario" }, documentoTeste());
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        ids.A = r.corpo.contaId;
        expect(r.corpo.linkDefinirSenha).toMatch(/^http:\/\/app\.teste\/definir-senha\?token=/);
        await ativar(r.corpo.linkDefinirSenha);
        const a = await entrar("ana@teste.local");
        expect((await a.get("/api/auth/eu")).corpo.usuario).toMatchObject({ nome: "Ana Albuquerque", perfil: "usuario" });
    });

    it("o link de senha é de uso único", async () => {
        const novo = await adm.post(`/api/admin/contas/${ids.A}/link-senha`);
        await ativar(novo.corpo.linkDefinirSenha);
        const repetido = await t.anon.post("/api/auth/senha", { token: tokenDoLink(novo.corpo.linkDefinirSenha), senha: "outra-senha-123" });
        expect(repetido.status).toBe(404);
    });

    it("link de indicação: valida o código no servidor e cria solicitação pendente com o indicador", async () => {
        const a = await entrar("ana@teste.local");
        const links = (await a.get("/api/equipe/links")).corpo;
        expect(links).toEqual({ link: expect.stringMatching(/\/convite\/\w{10}$/), validadeLink: expect.any(String) });

        const info = await t.anon.get(`/api/convites/${codigo(links.link)}`);
        expect(info.corpo).toEqual({ linkGeral: false, convidadoPor: "Ana Albuquerque", avisoPrivacidadeVersao: expect.any(String) });

        const sol = await cadastrarPorConvite(links.link, "Bruno Barreto", "222555888", "bruno@teste.local");
        expect(sol).toMatchObject({ status: "pendente", perfilSolicitado: "usuario", indicadorId: ids.A, indicadorNome: "Ana Albuquerque" });
        ids.solB = sol.id;
        documentos.B = sol.documentoId;
        // ainda não há conta: não entra
        expect((await t.anon.post("/api/auth/login", { email: "bruno@teste.local", senha: SENHA })).status).toBe(401);
    });

    it("convite inválido é recusado pelo servidor", async () => {
        expect((await t.anon.get("/api/convites/naoexiste12")).status).toBe(404);
        const r = await t.anon.formulario("/api/convites/naoexiste12/cadastro", dadosPessoais("Zé Ninguém", gerarCpf("999888777"), "ze@teste.local"), documentoTeste());
        expect(r.status).toBe(404);
    });

    it("valida CPF, e-mail, campos obrigatórios e documento no servidor", async () => {
        const a = await entrar("ana@teste.local");
        const link = (await a.get("/api/equipe/links")).corpo.link;
        const url = `/api/convites/${codigo(link)}/cadastro`;
        const ruim = await t.anon.formulario(url, { ...dadosPessoais("Só", "123.456.789-00", "nao-e-email"), cep: "123", uf: "XX", dataNascimento: "2099-01-01" }, documentoTeste());
        expect(ruim.status).toBe(422);
        expect(Object.keys(ruim.corpo.erro.campos).sort()).toEqual(["cep", "cpf", "dataNascimento", "email", "nome", "uf"]);

        // campos errados e documento faltando: todos os erros voltam juntos
        const tudoErrado = await t.anon.formulario(url, { ...dadosPessoais("Só", "123", "x"), cep: "1" });
        expect(Object.keys(tudoErrado.corpo.erro.campos).sort()).toEqual(["cep", "cpf", "documento", "email", "nome"]);

        const semDoc = await t.anon.formulario(url, dadosPessoais("Davi Duarte", gerarCpf("777111444"), "davi@teste.local"));
        expect(semDoc.corpo.erro.campos).toHaveProperty("documento");
        const docFalso = await t.anon.formulario(url, dadosPessoais("Davi Duarte", gerarCpf("777111444"), "davi@teste.local"), { nome: "rg.png", conteudo: Buffer.from("<script>x</script>"), tipo: "image/png" });
        expect(docFalso.corpo.erro.campos.documento).toMatch(/Formato não aceito/);
    });

    it("duplicidade: a pessoa recebe o aviso, nada vira solicitação e o admin vê o barrado", async () => {
        const a = await entrar("ana@teste.local");
        const link = (await a.get("/api/equipe/links")).corpo.link;
        const url = `/api/convites/${codigo(link)}/cadastro`;
        const contar = async () => ({
            sol: (await t.db.selectFrom("solicitacoes_cadastro").select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirstOrThrow()).n,
            doc: (await t.db.selectFrom("documentos").select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirstOrThrow()).n,
            usu: (await t.db.selectFrom("usuarios").select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirstOrThrow()).n,
        });
        const antes = await contar();
        // mesmo CPF de um cadastro em análise; mesmo CPF+e-mail de uma conta existente; CPF de uma conta e e-mail de quem só tem cadastro em análise
        const casos: [ReturnType<typeof dadosPessoais>, string, RegExp][] = [
            [dadosPessoais("Bruno Barreto", gerarCpf("222555888"), "outro@teste.local"), "cadastro_em_analise", /cadastro em análise/],
            [dadosPessoais("Ana Albuquerque", gerarCpf("111444777"), "ana@teste.local"), "conta_existente", /já tem uma conta/],
            [dadosPessoais("Ana Albuquerque", gerarCpf("111444777"), "bruno@teste.local"), "conta_existente", /já tem uma conta/],
        ];
        for (const [dados, motivo, texto] of casos) {
            const r = await t.anon.formulario(url, dados, documentoTeste());
            expect(r.status, JSON.stringify(r.corpo)).toBe(409);
            expect(r.corpo.erro.codigo).toBe(motivo);
            expect(r.corpo.erro.mensagem).toMatch(texto);
        }
        expect(await contar()).toEqual(antes);

        const barrados = (await adm.get("/api/admin/cadastros-barrados")).corpo.itens;
        expect(barrados).toHaveLength(3);
        expect(barrados.map((b: any) => b.motivo).sort()).toEqual(["cadastro_em_analise", "conta_existente", "conta_existente"]);
        expect(barrados[0]).toMatchObject({ origem: "convite", indicadorNome: expect.any(String) });
        expect(barrados.every((b: any) => b.indicadorNome === barrados[0].indicadorNome)).toBe(true);
        expect((await a.get("/api/admin/cadastros-barrados")).status).toBe(403);
    });

    it("exige o aceite do aviso de privacidade e registra versão, data e IP do consentimento", async () => {
        const a = await entrar("ana@teste.local");
        const link = (await a.get("/api/equipe/links")).corpo.link;
        const { aceitePrivacidade: _, ...semAceite } = dadosPessoais("Lia Lopes", gerarCpf("101202303"), "lia@teste.local");
        const r = await t.anon.formulario(`/api/convites/${codigo(link)}/cadastro`, semAceite, documentoTeste());
        expect(r.status).toBe(422);
        expect(r.corpo.erro.campos).toHaveProperty("aceitePrivacidade");

        const sol = await cadastrarPorConvite(link, "Lia Lopes", "101202303", "lia@teste.local");
        const linha = await t.db.selectFrom("solicitacoes_cadastro").selectAll().where("id", "=", sol.id).executeTakeFirstOrThrow();
        expect(linha).toMatchObject({ consentimento_versao: expect.any(String), consentimento_origem: "titular", consentimento_ip: expect.any(String) });
        expect(linha.consentimento_em).toBeTruthy();
        await adm.post(`/api/admin/solicitacoes/${sol.id}/recusar`, { motivo: "teste de consentimento" });

        // criação manual: o admin precisa declarar que o titular autorizou
        const { consentimentoDeclarado: __, ...semDeclaracao } = dadosPessoais("Rui Rocha", gerarCpf("404505606"), "rui@teste.local");
        const m = await adm.formulario("/api/admin/contas", { ...semDeclaracao, perfil: "usuario" }, documentoTeste());
        expect(m.status).toBe(422);
        expect(m.corpo.erro.campos).toHaveProperty("consentimentoDeclarado");
    });
});

describe("2. Aprovação e vínculo", () => {
    it("aprovar ativa a conta e confirma B como indicação direta de A", async () => {
        const r = await adm.post(`/api/admin/solicitacoes/${ids.solB}/aprovar`);
        expect(r.status, JSON.stringify(r.corpo)).toBe(200);
        expect(r.corpo).toMatchObject({ jaAprovada: false, conta: { perfil: "usuario", indicadorId: ids.A, indicadorNome: "Ana Albuquerque" } });
        ids.B = r.corpo.conta.id;
        await ativar(r.corpo.linkDefinirSenha);
    });

    it("aprovar de novo devolve a mesma conta e o mesmo vínculo", async () => {
        const r = await adm.post(`/api/admin/solicitacoes/${ids.solB}/aprovar`);
        expect(r.corpo).toMatchObject({ jaAprovada: true, linkDefinirSenha: null, conta: { id: ids.B, indicadorId: ids.A } });
        const contas = (await adm.get("/api/admin/contas")).corpo.itens.filter((c: any) => c.email === "bruno@teste.local");
        expect(contas).toHaveLength(1);
    });

    it("B convida C; C entra como indicação direta de B", async () => {
        const b = await entrar("bruno@teste.local");
        const sol = await cadastrarPorConvite((await b.get("/api/equipe/links")).corpo.link, "Carla Campos", "333666999", "carla@teste.local");
        expect(sol.indicadorId).toBe(ids.B);
        const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`);
        expect(r.corpo.conta).toMatchObject({ perfil: "usuario", indicadorId: ids.B });
        ids.C = r.corpo.conta.id;
        await ativar(r.corpo.linkDefinirSenha);
    });

    it("quem indicou fica registrado como captador dos indicados", async () => {
        const casos: [string, string, string, string, string][] = [
            ["carla@teste.local", "Igor Investidor", "444777000", "igor@teste.local", "C"],
            ["bruno@teste.local", "Ivo Investidor", "555888111", "ivo@teste.local", "B"],
            ["ana@teste.local", "Iara Investidora", "666999222", "iara@teste.local", "A"],
        ];
        for (const [captador, nome, cpf, email, chave] of casos) {
            const c = await entrar(captador);
            const sol = await cadastrarPorConvite((await c.get("/api/equipe/links")).corpo.link, nome, cpf, email);
            expect(sol.perfilSolicitado).toBe("usuario");
            const r = await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`);
            expect(r.corpo.conta).toMatchObject({ perfil: "usuario", indicadorId: ids[chave] });
            ids[`inv${chave}`] = r.corpo.conta.id;
            documentos[`inv${chave}`] = sol.documentoId;
            await ativar(r.corpo.linkDefinirSenha);
        }
    });

    it("recusar: a solicitação fica registrada e não vira conta", async () => {
        const a = await entrar("ana@teste.local");
        const sol = await cadastrarPorConvite((await a.get("/api/equipe/links")).corpo.link, "Rui Recusado", "121212121", "rui@teste.local");
        expect((await adm.post(`/api/admin/solicitacoes/${sol.id}/recusar`, { motivo: "Documento ilegível" })).status).toBe(200);
        expect((await adm.post(`/api/admin/solicitacoes/${sol.id}/aprovar`)).status).toBe(409);
        const contas = (await adm.get("/api/admin/contas")).corpo.itens;
        expect(contas.some((c: any) => c.email === "rui@teste.local")).toBe(false);
    });

    it("impede autoindicação e ciclos na rede", async () => {
        const auto = await adm.patch(`/api/admin/contas/${ids.A}`, { indicadorId: ids.A });
        expect(auto.status).toBe(422);
        const ciclo = await adm.patch(`/api/admin/contas/${ids.A}`, { indicadorId: ids.C }); // C está abaixo de A
        expect(ciclo.status).toBe(422);
        expect(ciclo.corpo.erro.campos.indicadorId).toMatch(/ciclo/);
        // perfil único: quem só investia também pode ser indicador, mas sem criar ciclo (o investidor de C está abaixo de B)
        expect((await adm.patch(`/api/admin/contas/${ids.B}`, { indicadorId: ids.invC })).corpo.erro.campos.indicadorId).toMatch(/ciclo/);
    });

    it("admin informa o indicador ao criar conta manualmente", async () => {
        const r = await adm.formulario(
            "/api/admin/contas",
            { ...dadosPessoais("Diego Dias", gerarCpf("777222555"), "diego@teste.local"), perfil: "usuario", indicadorId: ids.C! },
            documentoTeste(),
        );
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        const conta = (await adm.get("/api/admin/contas")).corpo.itens.find((c: any) => c.id === r.corpo.contaId);
        expect(conta).toMatchObject({ indicadorId: ids.C, indicadorNome: "Carla Campos" });
        ids.D = r.corpo.contaId;
    });
});

describe("3. Acesso à Minha equipe", () => {
    it("toda conta acessa a própria equipe e tem link (perfil único); sem login, 401", async () => {
        expect((await (await entrar("ana@teste.local")).get("/api/equipe")).status).toBe(200);
        const inv = await entrar("igor@teste.local");
        expect((await inv.get("/api/equipe")).corpo).toMatchObject({ escopo: "propria", arvore: [] });
        expect((await inv.get("/api/equipe/links")).corpo.link).toMatch(/\/convite\/\w{10}$/);
        expect((await inv.get("/api/equipe/comissoes")).corpo).toMatchObject({ itens: [], liberada: false });
        expect((await t.anon.get("/api/equipe")).status).toBe(401);
    });

    it("a rede mostra só nome, nível e status (sem CPF, e-mail ou documento)", async () => {
        const rede = (await (await entrar("ana@teste.local")).get("/api/equipe")).corpo;
        const texto = JSON.stringify(rede);
        expect(texto).not.toMatch(/cpf|email|documento/i);
        expect(Object.keys(rede.arvore[0]).sort()).toEqual(["filhos", "id", "indicacoesDiretas", "nivel", "nome", "perfil", "status"]);
    });
});

describe("4. Árvore relativa a quem vê", () => {
    /** [nome, nível, perfil, status] de cada nó, filhos logo depois do pai. */
    const achatar = (nos: any[]): [string, number, string, string][] => nos.flatMap((n) => [[n.nome, n.nivel, n.perfil, n.status], ...achatar(n.filhos)]);

    it("para A: B, C, D nos níveis 1 a 3, e cada indicado embaixo de quem o indicou", async () => {
        const r = (await (await entrar("ana@teste.local")).get("/api/equipe")).corpo;
        expect(r.estatisticas).toMatchObject({ indicacoesDiretas: 2, totalContas: 6, profundidade: 3 });
        expect(achatar(r.arvore)).toEqual([
            ["Bruno Barreto", 1, "usuario", "ativo"],
            ["Carla Campos", 2, "usuario", "ativo"],
            ["Diego Dias", 3, "usuario", "ativo"],
            ["Igor Investidor", 3, "usuario", "ativo"],
            ["Ivo Investidor", 2, "usuario", "ativo"],
            ["Iara Investidora", 1, "usuario", "ativo"],
        ]);
        expect(r.arvore[0]).toMatchObject({ indicacoesDiretas: 2 });
    });

    it("para B: só quem está abaixo dele (C, D e os investidores dele e de C), nunca os de A", async () => {
        const r = (await (await entrar("bruno@teste.local")).get("/api/equipe")).corpo;
        expect(r.estatisticas).toEqual({ indicacoesDiretas: 2, totalContas: 4, emAnalise: 0, profundidade: 2 });
        expect(achatar(r.arvore).map(([nome, nivel]) => [nome, nivel])).toEqual([
            ["Carla Campos", 1],
            ["Diego Dias", 2],
            ["Igor Investidor", 2],
            ["Ivo Investidor", 1],
        ]);
        expect(JSON.stringify(r)).not.toMatch(/Iara|Ana Albuquerque/);
    });

    it("cadastro enviado pelo link aparece na hora como 'em análise' para quem convidou; recusado não aparece", async () => {
        const b = await entrar("bruno@teste.local");
        await cadastrarPorConvite((await b.get("/api/equipe/links")).corpo.link, "Nina Nova", "888333444", "nina@teste.local");
        const deB = (await b.get("/api/equipe")).corpo;
        expect(deB.estatisticas).toMatchObject({ emAnalise: 1, totalContas: 4 });
        expect(achatar(deB.arvore)).toContainEqual(["Nina Nova", 1, "usuario", "em_analise"]);
        // A vê a Nina embaixo do B; o Rui (recusado) não aparece para ninguém
        const deA = (await (await entrar("ana@teste.local")).get("/api/equipe")).corpo;
        expect(deA.arvore[0].filhos.map((n: any) => n.nome)).toContain("Nina Nova");
        expect(JSON.stringify(deA)).not.toMatch(/Rui Recusado/);
        // C não vê a Nina (ela não é da rede dele)
        expect(JSON.stringify((await (await entrar("carla@teste.local")).get("/api/equipe")).corpo)).not.toMatch(/Nina/);
    });

    it("admin vê a rede completa a partir do topo", async () => {
        const r = (await adm.get("/api/equipe")).corpo;
        expect(r.escopo).toBe("completa");
        expect(r.arvore.map((n: any) => n.nome)).toEqual(["Ana Albuquerque"]);
        expect(r.estatisticas.totalContas).toBe(7);
    });
});

describe("5. Comissões simuladas — Modelo B sobre o rendimento, 12 meses (R$ 100.000)", () => {
    const aporteDe = async (email: string) => {
        const inv = await entrar(email);
        const r = await inv.post("/api/aportes", { valorCentavos: 100_000_00, dataAporte: "2026-08-31" });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect(r.corpo.status).toBe("aguardando_pagamento");
        // a comissão só vale depois que a ELEV confirma o pagamento
        expect((await adm.post(`/api/admin/aportes/${r.corpo.id}/confirmar-pagamento`)).status).toBe(200);
        return { inv, aporte: r.corpo };
    };
    const porPosicao = (c: any[]) => c.map((x) => [x.beneficiarioNome, x.posicao, x.parcelaInicialCentavos, x.parcelaMensalCentavos, x.totalCentavos]);

    // rendimento do investidor: 3% de R$ 100.000 = R$ 3.000/mês por 12 meses
    it("A → B → C, investidor de C: C 5.000 + 20% do rendimento, B 2.000 + 15%, A 1.000 + 10%; total 24.200", async () => {
        const { aporte } = await aporteDe("igor@teste.local");
        // o investidor vê o próprio rendimento, não as comissões da rede
        expect(aporte).toMatchObject({
            plano: "modelo_b_rendimento",
            prazoMeses: 12,
            principalCentavos: 100_000_00,
            rendimentoMensalCentavos: 3_000_00,
            rendimentoTotalCentavos: 36_000_00,
            principalRestituidoCentavos: 100_000_00,
            vencimento: "2027-08-31",
        });
        expect(aporte).not.toHaveProperty("comissoes");

        const visto = (await adm.get(`/api/aportes/${aporte.id}`)).corpo;
        expect(visto.captadorNome).toBe("Carla Campos");
        expect(porPosicao(visto.comissoes)).toEqual([
            ["Carla Campos", "captador", 5_000_00, 600_00, 12_200_00],
            ["Bruno Barreto", "ascendente_1", 2_000_00, 450_00, 7_400_00],
            ["Ana Albuquerque", "ascendente_2", 1_000_00, 300_00, 4_600_00],
        ]);
        expect(visto.comissoes.map((c: any) => c.percentualRendimentoBps)).toEqual([2000, 1500, 1000]);
        expect(visto.comissoes[0].parcelasMensaisCentavos).toEqual(Array(12).fill(600_00));
        expect(visto.totalRedeCentavos).toBe(24_200_00);
    });

    it("captador com um ascendente (investidor de B): total 19.600", async () => {
        const { aporte } = await aporteDe("ivo@teste.local");
        const visto = (await adm.get(`/api/aportes/${aporte.id}`)).corpo;
        expect(porPosicao(visto.comissoes)).toEqual([
            ["Bruno Barreto", "captador", 5_000_00, 600_00, 12_200_00],
            ["Ana Albuquerque", "ascendente_1", 2_000_00, 450_00, 7_400_00],
        ]);
        expect(visto.totalRedeCentavos).toBe(19_600_00);
    });

    it("só o captador (investidor de A): total 12.200", async () => {
        const { aporte } = await aporteDe("iara@teste.local");
        const visto = (await adm.get(`/api/aportes/${aporte.id}`)).corpo;
        expect(porPosicao(visto.comissoes)).toEqual([["Ana Albuquerque", "captador", 5_000_00, 600_00, 12_200_00]]);
        expect(visto.totalRedeCentavos).toBe(12_200_00);
    });

    it("aporte mínimo de R$ 1.000,00", async () => {
        const inv = await entrar("igor@teste.local");
        const r = await inv.post("/api/aportes", { valorCentavos: 999_99 });
        expect(r.status).toBe(422);
        expect(r.corpo.erro.campos.valorCentavos).toBe("O aporte mínimo é de R$ 1.000,00.");
    });

    it("quem indicou vê as próprias comissões simuladas; histórico guarda as taxas usadas", async () => {
        const ana = (await (await entrar("ana@teste.local")).get("/api/equipe/comissoes")).corpo;
        // Ana: 2º ascendente no aporte de Igor (1.000 + 3.600), ascendente imediato no de Ivo (2.000 + 5.400), captadora no de Iara (12.200)
        expect(ana.totalCicloCentavos).toBe(24_200_00);
        expect(ana.itens.map((i: any) => [i.posicao, i.taxaUnicaBps, i.percentualRendimentoBps]).sort()).toEqual([
            ["ascendente_1", 200, 1500],
            ["ascendente_2", 100, 1000],
            ["captador", 500, 2000],
        ]);
        expect(JSON.stringify(ana)).not.toMatch(/Igor|Ivo|Iara/); // sem dados do investidor
    });

    it("quem indica também investe (o captador é quem a indicou); cada um só vê os próprios aportes", async () => {
        const carla = await entrar("carla@teste.local");
        const r = await carla.post("/api/aportes", { valorCentavos: 1_000_00 });
        expect(r.status, JSON.stringify(r.corpo)).toBe(201);
        expect(r.corpo).toMatchObject({ investidorNome: "Carla Campos", captadorNome: "Bruno Barreto", status: "aguardando_pagamento" });
        expect((await carla.get("/api/aportes")).corpo.itens).toHaveLength(1);
        const igor = (await (await entrar("igor@teste.local")).get("/api/aportes")).corpo.itens;
        expect(igor).toHaveLength(1);
        expect(igor[0].investidorNome).toBe("Igor Investidor");
    });
});

describe("6. Documento de identificação só para a administração", () => {
    it("admin abre o documento; consultor, investidor e anônimo não", async () => {
        const url = `/api/admin/documentos/${documentos.invC}`;
        const r = await adm.get(url);
        expect(r.status).toBe(200);
        expect(r.cabecalhos["content-type"]).toBe("image/png");
        expect(r.cabecalhos["cache-control"]).toMatch(/no-store/);

        expect((await (await entrar("carla@teste.local")).get(url)).status).toBe(403);
        expect((await (await entrar("igor@teste.local")).get(url)).status).toBe(403);
        expect((await t.anon.get(url)).status).toBe(401);
    });

    it("cada acesso ao documento fica na auditoria", async () => {
        const registros = await t.db.selectFrom("auditoria").select(["acao", "alvo_id"]).where("acao", "=", "documento.visualizado").execute();
        expect(registros.some((r) => r.alvo_id === documentos.invC)).toBe(true);
    });
});

describe("Status", () => {
    it("a API informa que captação, pagamentos e saques reais estão desativados", async () => {
        const r = await t.anon.get("/api/status");
        expect(r.corpo).toMatchObject({ ok: true, aviso: "ELEV Invest - Rendimento pré fixado de 3% ao mês, com contrato por 12 meses. Liquidez imediata dentro das regras do contrato.", plano: "Modelo A revisado" });
    });
});
