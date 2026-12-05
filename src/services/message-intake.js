/**
 * "Portaria" das mensagens: decide se a mensagem é nova ou repetida.
 * A Meta pode reenviar a mesma mensagem; sem isto, o Teela abriria chamados duplicados.
 */
export function createMessageIntake({ repo, logger }) {
  return async function intake(msg) {
    const nova = await repo.claimMessage(msg.id, msg.from);

    if (!nova) {
      logger.info({ messageId: msg.id }, 'Mensagem repetida ignorada (a Meta reenviou)');
      return { status: 'duplicada' };
    }

    return { status: 'nova' };
  };
}