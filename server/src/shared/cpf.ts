export const soDigitos = (v: string) => v.replace(/\D/g, "");

/** Valida os dois dígitos verificadores do CPF (rejeita sequências repetidas como 111.111.111-11). */
export const cpfValido = (valor: string): boolean => {
    const cpf = soDigitos(valor);
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
    const digito = (base: string) => {
        const soma = [...base].reduce((s, d, i) => s + Number(d) * (base.length + 1 - i), 0);
        const resto = (soma * 10) % 11;
        return resto === 10 ? 0 : resto;
    };
    return digito(cpf.slice(0, 9)) === Number(cpf[9]) && digito(cpf.slice(0, 10)) === Number(cpf[10]);
};

/** Mostra só o começo e o fim (para listas e logs): 123.***.***-09 */
export const mascararCpf = (cpf: string | null) => (cpf ? `${cpf.slice(0, 3)}.***.***-${cpf.slice(9)}` : null);
