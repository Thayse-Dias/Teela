/** WhatsApp FALSO: em vez de enviar, guarda o que seria enviado, para conferirmos. */
export function criarWhatsAppFalso({ falharPara = () => false } = {}) {
  const enviadas = [];
  return {
    enviadas,
    sendText: async (para, texto) => {
      enviadas.push({ para, texto });
      return falharPara(para) ? { ok: false, error: 'falha simulada' } : { ok: true };
    },
  };
}