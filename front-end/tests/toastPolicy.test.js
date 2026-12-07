import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldSuppressDemoConnectionToast } from '../src/components/toastPolicy.js';

test('suppresses connection-failure toasts only in demo mode', () => {
  assert.equal(shouldSuppressDemoConnectionToast(
    'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    true,
  ), true);
  assert.equal(shouldSuppressDemoConnectionToast(
    'Não foi possível conectar. Verifique sua conexão e tente novamente.',
    true,
  ), true);
  assert.equal(shouldSuppressDemoConnectionToast(
    'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    false,
  ), false);
  assert.equal(shouldSuppressDemoConnectionToast('Falha ao salvar o pedido.', true), false);
});
