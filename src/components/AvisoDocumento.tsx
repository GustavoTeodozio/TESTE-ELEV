import { useRef, useState } from "react";
import { Button } from "primereact/button";
import { api, ErroApi } from "../api/cliente";
import { useApi } from "../api/useApi";

/** Faixa no topo para o investidor quando o admin pediu o documento com foto de novo. Some depois do envio. */
export const AvisoDocumento = () => {
    const pedido = useApi(() => api<{ pedidoEm: string | null }>("GET", "/conta/documento"));
    const arquivo = useRef<HTMLInputElement>(null);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [enviado, setEnviado] = useState(false);

    const enviar = async (f: File | undefined) => {
        if (!f) return;
        setEnviando(true);
        setErro(null);
        try {
            const form = new FormData();
            form.append("documento", f);
            await api("POST", "/conta/documento", form);
            setEnviado(true);
            await pedido.recarregar();
        } catch (e) {
            setErro(e instanceof ErroApi ? (Object.values(e.campos)[0] ?? e.message) : "Não foi possível enviar. Tente de novo.");
        } finally {
            setEnviando(false);
            if (arquivo.current) arquivo.current.value = "";
        }
    };

    if (enviado)
        return (
            <p className="elev-aviso-doc is-ok" role="status">
                <i className="pi pi-check-circle" aria-hidden="true" /> Documento enviado. Obrigado!
            </p>
        );
    if (!pedido.dados?.pedidoEm) return null;
    return (
        <section className="elev-aviso-doc" aria-labelledby="titulo-aviso-doc">
            <i className="pi pi-id-card elev-aviso-doc-icone" aria-hidden="true" />
            <div className="elev-aviso-doc-texto">
                <h2 id="titulo-aviso-doc">Envie de novo seu documento com foto</h2>
                <p className="elev-muted">Precisamos do seu RG ou CNH de novo. Foto (JPG, PNG ou WEBP) ou PDF, de até 5 MB. Sua conta continua funcionando normalmente.</p>
                {erro && (
                    <small className="elev-erro-campo" role="alert">
                        {erro}
                    </small>
                )}
            </div>
            <input
                ref={arquivo}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="p-hidden-accessible"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => void enviar(e.target.files?.[0])}
                data-testid="enviar-documento"
            />
            <Button label="Enviar documento" icon="pi pi-upload" className="elev-btn-neon" loading={enviando} onClick={() => arquivo.current?.click()} />
        </section>
    );
};
