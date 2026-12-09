import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export type DadosPessoais = {
    nome: string;
    cpf: string;
    email: string;
    dataNascimento: string;
    cep: string;
    logradouro: string;
    numero: string;
    complemento: string;
    bairro: string;
    cidade: string;
    uf: string;
};

export const DADOS_VAZIOS: DadosPessoais = { nome: "", cpf: "", email: "", dataNascimento: "", cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" };

const mascara = (v: string, partes: [number, string][]) => {
    const d = v.replace(/\D/g, "");
    let out = "";
    let i = 0;
    for (const [n, sep] of partes) {
        if (i >= d.length) break;
        out += d.slice(i, i + n) + (i + n < d.length ? sep : "");
        i += n;
    }
    return out;
};
export const mascararCpf = (v: string) => mascara(v, [[3, "."], [3, "."], [3, "-"], [2, ""]]);
export const mascararCep = (v: string) => mascara(v, [[5, "-"], [3, ""]]);

/** Monta o envio multipart (campos + documento) para a API. */
export const montarFormulario = (dados: DadosPessoais, documento: File | null, extras: Record<string, string> = {}) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ ...dados, ...extras })) f.append(k, v);
    if (documento) f.append("documento", documento);
    return f;
};

type Props = {
    valores: DadosPessoais;
    onChange: (v: DadosPessoais) => void;
    erros: Record<string, string>;
    documento: File | null;
    onDocumento: (f: File | null) => void;
    prefixo?: string;
};

/** Campos do cadastro: nome, CPF, e-mail, nascimento, endereço completo e documento com foto. */
export const FormDadosPessoais = ({ valores, onChange, erros, documento, onDocumento, prefixo = "cad" }: Props) => {
    const id = (campo: string) => `${prefixo}-${campo}`;
    const a11y = (campo: string) => (erros[campo] ? { "aria-invalid": true as const, "aria-describedby": `${id(campo)}-erro` } : {});
    const erro = (campo: string) =>
        erros[campo] ? (
            <small id={`${id(campo)}-erro`} className="elev-erro-campo">
                {erros[campo]}
            </small>
        ) : null;
    const texto = (campo: keyof DadosPessoais, rotulo: string, extra: Record<string, unknown> = {}, classe = "") => (
        <div className={`elev-field ${classe}`}>
            <label htmlFor={id(campo)}>{rotulo}</label>
            <InputText id={id(campo)} value={valores[campo]} onChange={(e) => onChange({ ...valores, [campo]: e.target.value })} invalid={!!erros[campo]} {...a11y(campo)} {...extra} />
            {erro(campo)}
        </div>
    );

    return (
        <div className="elev-form-grid">
            {texto("nome", "Nome completo", { autoComplete: "name" }, "elev-col-2")}
            <div className="elev-field">
                <label htmlFor={id("cpf")}>CPF</label>
                <InputText
                    id={id("cpf")}
                    value={valores.cpf}
                    inputMode="numeric"
                    placeholder="000.000.000-00"
                    onChange={(e) => onChange({ ...valores, cpf: mascararCpf(e.target.value) })}
                    invalid={!!erros.cpf}
                    {...a11y("cpf")}
                />
                {erro("cpf")}
            </div>
            {texto("dataNascimento", "Data de nascimento", { type: "date", max: new Date().toISOString().slice(0, 10) })}
            {texto("email", "E-mail", { type: "email", autoComplete: "email", inputMode: "email" }, "elev-col-2")}
            <div className="elev-field">
                <label htmlFor={id("cep")}>CEP</label>
                <InputText
                    id={id("cep")}
                    value={valores.cep}
                    inputMode="numeric"
                    placeholder="00000-000"
                    autoComplete="postal-code"
                    onChange={(e) => onChange({ ...valores, cep: mascararCep(e.target.value) })}
                    invalid={!!erros.cep}
                    {...a11y("cep")}
                />
                {erro("cep")}
            </div>
            {texto("logradouro", "Endereço (rua, avenida…)", { autoComplete: "address-line1" })}
            {texto("numero", "Número")}
            {texto("complemento", "Complemento (opcional)", { autoComplete: "address-line2" })}
            {texto("bairro", "Bairro")}
            {texto("cidade", "Cidade", { autoComplete: "address-level2" })}
            <div className="elev-field">
                <label htmlFor={id("uf")}>UF</label>
                <Dropdown
                    inputId={id("uf")}
                    value={valores.uf || null}
                    options={UFS}
                    onChange={(e) => onChange({ ...valores, uf: e.value })}
                    placeholder="Selecione"
                    filter
                    invalid={!!erros.uf}
                    pt={{ input: a11y("uf"), select: { "aria-hidden": true } } as object}
                />
                {erro("uf")}
            </div>
            <div className="elev-field elev-col-2">
                <label htmlFor={id("documento")}>Documento de identificação com foto</label>
                <input
                    id={id("documento")}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className={`elev-arquivo ${erros.documento ? "is-invalid" : ""}`}
                    onChange={(e) => onDocumento(e.target.files?.[0] ?? null)}
                    {...a11y("documento")}
                />
                <small className="elev-muted">{documento ? `${documento.name} • ${(documento.size / 1024).toFixed(0)} KB` : "RG, CNH ou passaporte • JPG, PNG, WEBP ou PDF, até 5 MB"}</small>
                {erro("documento")}
            </div>
        </div>
    );
};
