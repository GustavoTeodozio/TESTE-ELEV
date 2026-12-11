/** Deixa a área de rolagem lateral da tabela alcançável pelo teclado. */
export const rolavel = (nome: string) => ({ wrapper: { tabIndex: 0, role: "region", "aria-label": nome } as object });
