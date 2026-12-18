'use strict';
/**
 * Camada de banco por tenant — UMA API central, vários vendedores.
 *
 * Padrão atual (real): isolamento LÓGICO no mesmo MongoDB, com `tenantId`
 * obrigatório em todas as consultas (utils/tenantSchema) e resolução do
 * tenant pelo login/empresa (middleware/exigirTenant).
 *
 * Preparado para banco FÍSICO por tenant: se existir a variável de ambiente
 * `TENANT_DB_<SLUG>_URI` (cofre do servidor, nunca no Git/front), o tenant
 * é marcado como físico e `conectarTenant` abre/reusa uma conexão Mongoose
 * própria para ele. Nenhum banco de produção é criado por este código:
 * provisionar é etapa operacional (conta Render/Atlas do cliente).
 *
 * Quando físico compensa: cliente exige dado fora da base compartilhada,
 * volume alto, backup/restauração individual ou contrato que pede isolamento
 * físico. Custo: uma connection string e um banco para operar/migrar/backup
 * por cliente. Para o pequeno comércio típico, o lógico com teste de
 * vazamento é mais barato e suficiente.
 */
const mongoose = require('mongoose');

const conexoes = new Map();

function nomeVariavelEnv(slug) {
  return `TENANT_DB_${String(slug || '').toUpperCase().replace(/[^A-Z0-9]/g, '_')}_URI`;
}

/** Descritor seguro (nunca expõe a connection string). */
function resolverBancoTenant(tenant, env = process.env) {
  const variavelEnv = nomeVariavelEnv(tenant?.slug);
  if (env[variavelEnv]) {
    return { modo: 'fisico', slug: tenant.slug, variavelEnv, fonte: 'cofre_env' };
  }
  return { modo: 'logico', slug: tenant?.slug || null, variavelEnv, fonte: 'mongo_central_tenant_id' };
}

async function conectarTenant(tenant, env = process.env) {
  const descriptor = resolverBancoTenant(tenant, env);
  if (descriptor.modo === 'logico') return { ...descriptor, conexao: mongoose.connection };
  const chave = descriptor.variavelEnv;
  if (!conexoes.has(chave)) {
    conexoes.set(chave, mongoose.createConnection(env[chave], { maxPoolSize: 5 }));
  }
  return { ...descriptor, conexao: conexoes.get(chave) };
}

/** Módulos contratáveis por tenant. Núcleo é sempre ligado.
 * Cara enxuta do comércio simples: recursos do PDV genérico
 * (comandas, mesas, delivery, cardápio, cozinha, produção, reservas,
 * gestão avançada) nascem DESLIGADOS e o dono liga em Configurações. */
const MODULOS = [
  'aguaVasilhame', 'fiscalNfe', 'fiado', 'entrega',
  'comandas', 'mesas', 'delivery', 'cardapio', 'cozinha',
  'producao', 'reservas', 'gestaoAvancada',
];
const MODULOS_PADRAO = {
  aguaVasilhame: false, fiscalNfe: true, fiado: true, entrega: true,
  comandas: false, mesas: false, delivery: false, cardapio: false,
  cozinha: false, producao: false, reservas: false, gestaoAvancada: false,
};

function modulosAtivos(tenant) {
  const gravados = tenant?.modulos || {};
  return Object.fromEntries(MODULOS.map((m) => [
    m, gravados[m] !== undefined ? Boolean(gravados[m]) : MODULOS_PADRAO[m],
  ]));
}

function moduloAtivo(tenant, modulo) {
  if (!MODULOS.includes(modulo)) return true; // núcleo
  return modulosAtivos(tenant)[modulo];
}

module.exports = { resolverBancoTenant, conectarTenant, nomeVariavelEnv, MODULOS, MODULOS_PADRAO, modulosAtivos, moduloAtivo };
