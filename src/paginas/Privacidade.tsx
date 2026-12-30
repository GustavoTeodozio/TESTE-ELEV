/**
 * Aviso de privacidade mostrado no cadastro. ATENÇÃO: texto-base para revisão jurídica antes de publicar.
 * Mudou o texto? Atualize AVISO_PRIVACIDADE_VERSAO aqui e em server/src/modulos/cadastros/dados-pessoais.ts:
 * cada consentimento guarda a versão aceita.
 */
export const AVISO_PRIVACIDADE_VERSAO = "2026-12-30";

/** Canal do encarregado de dados (DPO). Preencha antes de publicar. */
const CANAL_ENCARREGADO: string | null = null;

export const PaginaPrivacidade = () => (
    <div className="elev-publica">
        <img className="elev-publica-logo" src="/brand/elev-logo.png" alt="ELEV Invest" width={170} height={66} />
        <main className="elev-publica-card elev-texto-legal">
            <p className="elev-eyebrow">Versão {AVISO_PRIVACIDADE_VERSAO.split("-").reverse().join("/")}</p>
            <h1>Aviso de privacidade do cadastro</h1>
            <p>
                Este aviso explica como a ELEV Investing trata os dados pessoais enviados no cadastro por convite, de acordo com a Lei Geral de Proteção de Dados
                (Lei 13.709/2018).
            </p>

            <h2>Quais dados coletamos</h2>
            <ul>
                <li>Nome completo, CPF, e-mail e data de nascimento;</li>
                <li>Endereço completo, com cidade, UF e CEP;</li>
                <li>Uma foto ou PDF do seu documento de identificação com foto;</li>
                <li>O seu sonho e o valor dele, se você quiser informar;</li>
                <li>Data, hora, endereço IP e navegador no momento do aceite deste aviso (para comprovar o consentimento).</li>
            </ul>

            <h2>Para que usamos</h2>
            <ul>
                <li>Confirmar a sua identidade e analisar o seu cadastro, inclusive para prevenir fraudes;</li>
                <li>Criar e administrar a sua conta e registrar quem indicou você;</li>
                <li>Mostrar na sua conta quanto falta para o seu sonho, se você informou um;</li>
                <li>Cumprir obrigações legais e regulatórias aplicáveis.</li>
            </ul>
            <p>Não vendemos seus dados e não os usamos para publicidade.</p>

            <h2>Quem tem acesso</h2>
            <p>
                CPF, endereço e documento ficam visíveis apenas para administradores autorizados da ELEV, e cada visualização do documento fica registrada. A pessoa que
                indicou você vê somente o seu nome, o seu nível na rede e se a conta está ativa.
            </p>

            <h2>Como protegemos</h2>
            <p>
                O documento é guardado cifrado, em área privada, e verificado contra arquivos maliciosos. O acesso ao sistema exige login, e as senhas são guardadas de
                forma irreversível.
            </p>

            <h2>Por quanto tempo guardamos</h2>
            <p>
                Enquanto a sua conta existir e, depois disso, pelos prazos exigidos em lei. Se o cadastro for recusado, os dados são guardados apenas pelo tempo necessário
                para registro da análise e defesa de direitos.
            </p>

            <h2>Seus direitos</h2>
            <p>
                Você pode pedir a confirmação do tratamento, o acesso, a correção, a anonimização ou a eliminação dos seus dados, informações sobre compartilhamento e a
                revogação do consentimento (art. 18 da LGPD). A revogação não afeta o que já foi feito antes dela, mas pode impedir a análise do cadastro.
            </p>
            <p>
                {CANAL_ENCARREGADO
                    ? `Fale com o encarregado de dados: ${CANAL_ENCARREGADO}.`
                    : "Para exercer seus direitos, fale com o atendimento da ELEV Investing ou com a pessoa que enviou o convite, que encaminhará o pedido."}
            </p>
        </main>
    </div>
);
