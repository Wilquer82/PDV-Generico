const normalizeMessage = message => message
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase();

export const shouldSuppressDemoConnectionToast = (message, demoMode) => (
  demoMode
  && typeof message === 'string'
  && /nao foi possivel conectar(?: ao servidor)?/.test(normalizeMessage(message))
);
