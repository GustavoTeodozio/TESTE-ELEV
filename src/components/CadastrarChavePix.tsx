import { type FormEvent, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { api, ErroApi } from "../api/cliente";
import { type ChavePix, NOME_TIPO_CHAVE, type TipoChavePix } from "../api/tipos";

const TIPOS: { value: TipoChavePix; label: string; exemplo: string; teclado: "text" | "numeric" | "email" | "tel" }[] = [
    { value: "cpf", label: "CPF", exemplo: "000.000.000-00", teclado: "numeric" },
    { value: "cnpj", label: "CNPJ", exemplo: "00.000.000/0000-00", teclado: "numeric" },
    { value: "email", label: "E-mail", exemplo: "voce@email.com", teclado: "email" },
    { value: "celular", label: "Celular", exemplo: "(11) 91234-5678", teclado: "tel" },
    { value: "aleatoria", label: "Chave aleatória", exemplo: "123e4567-e89b-12d3-a456-426614174000", teclado: "text" },
];

const a11y = (id: string, erro?: string) => (erro ? { "aria-invalid": true as const, "aria-describedby": `${id}-erro` } : {});

/**
 * Janela para cadastrar (ou trocar) a chave Pix que recebe os saques: tipo, chave e a senha da conta.
 * O servidor confere o formato de cada tipo (CPF e CNPJ com dígito verificador, celular com DDD, chave aleatória no formato do Banco Central).
 */
export const CadastrarChavePix = ({ atual, onFechar, onCadastrou }: { atual: ChavePix | null; onFechar: () => void; onCadastrou: (c: ChavePix) => Promise<void> | void }) => {
    const [tipo, setTipo] = useState<TipoChavePix>(atual?.tipo ?? "cpf");
    const [chave, setChave] = useState("");
    const [senha, setSenha] = useState("");
    const [erros, setErros] = useState<{ chave?: string; senha?: string; geral?: string }>({});
    const [enviando, setEnviando] = useState(false);
    const info = TIPOS.find((t) => t.value === tipo)!;

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        const novos = { chave: chave.trim() ? undefined : "Informe a chave Pix.", senha: senha ? undefined : "Confirme com a sua senha." };
        setErros(novos);
        if (novos.chave || novos.senha) return document.getElementById(novos.chave ? "pix-chave" : "pix-senha")?.focus();
        setEnviando(true);
        try {
            const c = await api<ChavePix>("PATCH", "/conta/pix", { tipo, chave: chave.trim(), senha });
            await onCadastrou(c);
        } catch (err) {
            if (err instanceof ErroApi) setErros({ chave: err.campos.chave ?? err.campos.tipo, senha: err.campos.senha, geral: Object.keys(err.campos).length ? undefined : err.message });
            else setErros({ geral: "Não foi possível salvar a chave Pix." });
        } finally {
            setEnviando(false);
        }
    };

    return (
        <Dialog visible onHide={onFechar} header={atual ? "Trocar chave Pix" : "Cadastrar chave Pix"} className="elev-dialog" style={{ width: "min(480px, 94vw)" }}>
            <form onSubmit={enviar} noValidate>
                <p className="elev-muted" style={{ marginTop: 0 }}>
                    Os saques são pagos nesta chave. Use uma chave em seu nome.
                </p>
                <div className="elev-field">
                    <label htmlFor="pix-tipo">Tipo de chave</label>
                    <Dropdown
                        inputId="pix-tipo"
                        value={tipo}
                        options={TIPOS}
                        onChange={(e) => {
                            setTipo(e.value);
                            setChave("");
                            setErros({});
                        }}
                        pt={{ select: { "aria-hidden": true }, trigger: { "aria-hidden": true } } as object}
                    />
                </div>
                <div className="elev-field">
                    <label htmlFor="pix-chave">Chave {NOME_TIPO_CHAVE[tipo]}</label>
                    <InputText id="pix-chave" value={chave} onChange={(e) => setChave(e.target.value)} placeholder={info.exemplo} inputMode={info.teclado} autoComplete="off" invalid={!!erros.chave} {...a11y("pix-chave", erros.chave)} />
                    {erros.chave && (
                        <small id="pix-chave-erro" className="elev-erro-campo">
                            {erros.chave}
                        </small>
                    )}
                </div>
                <div className="elev-field">
                    <label htmlFor="pix-senha">Sua senha</label>
                    <Password inputId="pix-senha" value={senha} onChange={(e) => setSenha(e.target.value)} feedback={false} toggleMask invalid={!!erros.senha} autoComplete="current-password" className="elev-config-senha" {...a11y("pix-senha", erros.senha)} />
                    {erros.senha && (
                        <small id="pix-senha-erro" className="elev-erro-campo">
                            {erros.senha}
                        </small>
                    )}
                </div>
                {erros.geral && (
                    <p role="alert" className="elev-erro-campo">
                        {erros.geral}
                    </p>
                )}
                <div className="elev-botoes">
                    <Button type="button" label="Voltar" text onClick={onFechar} />
                    <Button type="submit" label="Salvar chave" loading={enviando} className="elev-btn-neon" />
                </div>
            </form>
        </Dialog>
    );
};
