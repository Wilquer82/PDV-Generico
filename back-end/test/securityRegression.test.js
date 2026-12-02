const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const response = () => ({
  statusCode: 200, body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test('modo demo autentica como administrador apenas em chamadas locais de desenvolvimento', async () => {
  const auth = require('../middleware/auth');
  const previous = {
    demo: process.env.PDV_DEMO_MODE,
    public: process.env.PDV_DEMO_PUBLIC,
    demoDatabase: process.env.PDV_DEMO_DATABASE_NAME,
    database: process.env.MONGO_DB_NAME,
    nodeEnv: process.env.NODE_ENV,
  };
  const originalFindOne = User.findOne;
  const admin = { _id: '507f1f77bcf86cd799439011', username: 'admin-demo', tenantId: 'tenant-demo', tokenVersion: 2 };
  let nextCalled = false;
  const req = {
    headers: { host: 'localhost:5000' },
    socket: { remoteAddress: '::ffff:127.0.0.1' },
  };
  const res = response();
  process.env.PDV_DEMO_MODE = 'true';
  process.env.PDV_DEMO_PUBLIC = 'false';
  process.env.NODE_ENV = 'development';
  User.findOne = () => ({
    sort() { return this; },
    select() { return this; },
    lean: async () => admin,
  });

  try {
    await auth(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.deepEqual(req.user, {
      id: admin._id,
      username: admin.username,
      role: 'admin',
      tokenVersion: admin.tokenVersion,
      tenantId: admin.tenantId,
    });
  } finally {
    User.findOne = originalFindOne;
    if (previous.demo === undefined) delete process.env.PDV_DEMO_MODE;
    else process.env.PDV_DEMO_MODE = previous.demo;
    if (previous.public === undefined) delete process.env.PDV_DEMO_PUBLIC;
    else process.env.PDV_DEMO_PUBLIC = previous.public;
    if (previous.demoDatabase === undefined) delete process.env.PDV_DEMO_DATABASE_NAME;
    else process.env.PDV_DEMO_DATABASE_NAME = previous.demoDatabase;
    if (previous.database === undefined) delete process.env.MONGO_DB_NAME;
    else process.env.MONGO_DB_NAME = previous.database;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  }
});

test('modo demo nega chamadas remotas sem a configuração segura do banco de demonstração', async () => {
  const auth = require('../middleware/auth');
  const previous = {
    demo: process.env.PDV_DEMO_MODE,
    public: process.env.PDV_DEMO_PUBLIC,
    demoDatabase: process.env.PDV_DEMO_DATABASE_NAME,
    database: process.env.MONGO_DB_NAME,
    nodeEnv: process.env.NODE_ENV,
  };
  const originalFindOne = User.findOne;
  let queried = false;
  let nextCalled = false;
  User.findOne = () => { queried = true; throw new Error('Não deveria consultar o administrador'); };
  process.env.PDV_DEMO_MODE = 'true';
  process.env.PDV_DEMO_PUBLIC = 'false';
  delete process.env.PDV_DEMO_DATABASE_NAME;
  delete process.env.MONGO_DB_NAME;

  try {
    for (const testCase of [
      { nodeEnv: 'development', address: '192.168.1.20', host: 'localhost:5000' },
      { nodeEnv: 'development', address: '127.0.0.1', host: 'demo.example:5000' },
      { nodeEnv: 'production', address: '127.0.0.1', host: 'localhost:5000' },
      {
        nodeEnv: 'production',
        address: '10.0.0.5',
        host: 'demo.example',
        public: 'true',
        demoDatabase: 'TesteOffDelivery',
        database: 'Production',
      },
    ]) {
      process.env.NODE_ENV = testCase.nodeEnv;
      process.env.PDV_DEMO_PUBLIC = testCase.public || 'false';
      if (testCase.demoDatabase) process.env.PDV_DEMO_DATABASE_NAME = testCase.demoDatabase;
      else delete process.env.PDV_DEMO_DATABASE_NAME;
      if (testCase.database) process.env.MONGO_DB_NAME = testCase.database;
      else delete process.env.MONGO_DB_NAME;
      const res = response();
      nextCalled = false;
      await auth({
        headers: { host: testCase.host },
        socket: { remoteAddress: testCase.address },
      }, res, () => { nextCalled = true; });
      assert.equal(res.statusCode, 401);
      assert.equal(nextCalled, false);
    }
    assert.equal(queried, false);
  } finally {
    User.findOne = originalFindOne;
    if (previous.demo === undefined) delete process.env.PDV_DEMO_MODE;
    else process.env.PDV_DEMO_MODE = previous.demo;
    if (previous.public === undefined) delete process.env.PDV_DEMO_PUBLIC;
    else process.env.PDV_DEMO_PUBLIC = previous.public;
    if (previous.demoDatabase === undefined) delete process.env.PDV_DEMO_DATABASE_NAME;
    else process.env.PDV_DEMO_DATABASE_NAME = previous.demoDatabase;
    if (previous.database === undefined) delete process.env.MONGO_DB_NAME;
    else process.env.MONGO_DB_NAME = previous.database;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  }
});

test('modo demo público autentica admin no deploy somente com banco demo correspondente', async () => {
  const auth = require('../middleware/auth');
  const previous = {
    demo: process.env.PDV_DEMO_MODE,
    public: process.env.PDV_DEMO_PUBLIC,
    demoDatabase: process.env.PDV_DEMO_DATABASE_NAME,
    database: process.env.MONGO_DB_NAME,
    nodeEnv: process.env.NODE_ENV,
  };
  const originalFindOne = User.findOne;
  const admin = { _id: '507f1f77bcf86cd799439011', username: 'admin-demo', tokenVersion: 0 };
  const req = {
    headers: { host: 'pdv-demo.onrender.com' },
    socket: { remoteAddress: '10.0.0.5' },
  };
  const res = response();
  let nextCalled = false;
  process.env.PDV_DEMO_MODE = 'true';
  process.env.PDV_DEMO_PUBLIC = 'true';
  process.env.PDV_DEMO_DATABASE_NAME = 'TesteOffDelivery';
  process.env.MONGO_DB_NAME = 'TesteOffDelivery';
  process.env.NODE_ENV = 'production';
  User.findOne = () => ({
    sort() { return this; },
    select() { return this; },
    lean: async () => admin,
  });

  try {
    await auth(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(req.user.role, 'admin');
    assert.equal(req.user.username, admin.username);
  } finally {
    User.findOne = originalFindOne;
    if (previous.demo === undefined) delete process.env.PDV_DEMO_MODE;
    else process.env.PDV_DEMO_MODE = previous.demo;
    if (previous.public === undefined) delete process.env.PDV_DEMO_PUBLIC;
    else process.env.PDV_DEMO_PUBLIC = previous.public;
    if (previous.demoDatabase === undefined) delete process.env.PDV_DEMO_DATABASE_NAME;
    else process.env.PDV_DEMO_DATABASE_NAME = previous.demoDatabase;
    if (previous.database === undefined) delete process.env.MONGO_DB_NAME;
    else process.env.MONGO_DB_NAME = previous.database;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  }
});

test('modo demo informa quando não existe administrador ativo', async () => {
  const auth = require('../middleware/auth');
  const previous = {
    demo: process.env.PDV_DEMO_MODE,
    public: process.env.PDV_DEMO_PUBLIC,
    nodeEnv: process.env.NODE_ENV,
  };
  const originalFindOne = User.findOne;
  const req = {
    headers: { host: '127.0.0.1:5000' },
    socket: { remoteAddress: '127.0.0.1' },
  };
  const res = response();
  process.env.PDV_DEMO_MODE = 'true';
  process.env.PDV_DEMO_PUBLIC = 'false';
  process.env.NODE_ENV = 'development';
  User.findOne = () => ({
    sort() { return this; },
    select() { return this; },
    lean: async () => null,
  });

  try {
    await auth(req, res, () => {});
    assert.equal(res.statusCode, 503);
    assert.match(res.body.msg, /administrador ativo/);
  } finally {
    User.findOne = originalFindOne;
    if (previous.demo === undefined) delete process.env.PDV_DEMO_MODE;
    else process.env.PDV_DEMO_MODE = previous.demo;
    if (previous.public === undefined) delete process.env.PDV_DEMO_PUBLIC;
    else process.env.PDV_DEMO_PUBLIC = previous.public;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  }
});

test('a chave pública antiga nunca autentica um administrador', () => {
  const auth = require('../middleware/auth');
  const token = jwt.sign({ role: 'admin' }, 'desenvolvimento-altere-esta-chave');
  const res = response();
  let nextCalled = false;
  auth({ headers: { authorization: `Bearer ${token}` } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.ok([401, 503].includes(res.statusCode));
});

test('requisição sem token de autorização do gerente retorna 403 em vez de 500', async () => {
  const { exigirAutorizacao } = require('../middleware/exigirAutorizacao');
  const previous = process.env.FORCAR_AUTORIZACAO_GERENTE;
  process.env.FORCAR_AUTORIZACAO_GERENTE = 'true';
  const req = { headers: {}, user: { id: 'user-1', tokenVersion: 0, sid: 'sessao-1' }, ip: '127.0.0.1' };
  const res = response();
  let nextCalled = false;

  try {
    await exigirAutorizacao('alterar_configuracao')(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.acao, 'alterar_configuracao');
  } finally {
    if (previous === undefined) delete process.env.FORCAR_AUTORIZACAO_GERENTE;
    else process.env.FORCAR_AUTORIZACAO_GERENTE = previous;
  }
});

test('senha ausente retorna erro de entrada sem consultar banco', async () => {
  const router = require('../routes/auth');
  const handler = router.stack.find((layer) => layer.route?.path === '/login').route.stack[0].handle;
  const original = User.findOne;
  let queried = false;
  User.findOne = () => { queried = true; return { select: async () => null }; };
  try {
    const res = response();
    await handler({ body: { username: 'admin' } }, res, () => {});
    assert.equal(res.statusCode, 400);
    assert.equal(queried, false);
  } finally { User.findOne = original; }
});

test('erro assíncrono do login chega ao tratamento global', async () => {
  const router = require('../routes/auth');
  const handler = router.stack.find((layer) => layer.route?.path === '/login').route.stack[0].handle;
  const original = User.findOne;
  const failure = new Error('banco indisponível');
  User.findOne = () => ({ select: async () => { throw failure; } });
  let captured;
  try {
    await handler({ body: { username: 'admin', password: 'senha' } }, response(), (error) => { captured = error; });
    assert.equal(captured, failure);
  } finally { User.findOne = original; }
});

const fiscalEnv = [
  'NFCE_CNPJ', 'NFCE_IE', 'NFCE_RAZAO_SOCIAL', 'NFCE_ENDERECO_LOGRADOURO',
  'NFCE_ENDERECO_NUMERO', 'NFCE_ENDERECO_BAIRRO', 'NFCE_ENDERECO_MUNICIPIO',
  'NFCE_ENDERECO_UF', 'NFCE_ENDERECO_CEP', 'NFCE_CERTIFICATE_PFX_BASE64',
  'NFCE_CERTIFICATE_PASSWORD', 'NFCE_PROVIDER_URL',
];

const withProvider = async (body, run, status = 200) => {
  const previous = Object.fromEntries(fiscalEnv.map((key) => [key, process.env[key]]));
  const previousFetch = global.fetch;
  fiscalEnv.forEach((key) => { process.env[key] = 'test-placeholder'; });
  global.fetch = async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  try { await run(); } finally {
    global.fetch = previousFetch;
    fiscalEnv.forEach((key) => {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    });
  }
};

test('HTTP 200 com emissão pendente não representa autorização fiscal', async () => {
  const { emitirNfce } = require('../utils/nfce');
  await withProvider({ status: 'processando' }, async () => {
    await assert.rejects(emitirNfce({ order: { _id: 'test', itens: [] }, products: [] }),
      (error) => error.code === 'PROVIDER_PENDING');
  });
});

test('HTTP 200 vazio não representa autorização fiscal', async () => {
  const { emitirNfce } = require('../utils/nfce');
  await withProvider({}, async () => {
    await assert.rejects(emitirNfce({ order: { _id: 'test', itens: [] }, products: [] }),
      (error) => error.code === 'INVALID_PROVIDER_RESPONSE');
  });
});

test('resposta fiscal completa continua sendo aceita', async () => {
  const { emitirNfce } = require('../utils/nfce');
  await withProvider({ numero: '1', serie: '1', chaveAcesso: '1'.repeat(44), protocolo: '123456789012345' }, async () => {
    const result = await emitirNfce({ order: { _id: 'test', itens: [] }, products: [] });
    assert.equal(result.numero, '1');
    assert.equal(result.protocolo, '123456789012345');
  });
});

for (const status of [408, 409, 500, 502, 503, 504]) {
  test(`HTTP ${status} do provedor fiscal conserva resultado indeterminado`, async () => {
    const { emitirNfce } = require('../utils/nfce');
    await withProvider({ message: 'Falha ao confirmar resultado' }, async () => {
      await assert.rejects(emitirNfce({ order: { _id: 'test', itens: [] }, products: [] }),
        (error) => error.code === 'INVALID_PROVIDER_RESPONSE');
    }, status);
  });
}

test('HTTP 422 continua representando rejeicao explicita do provedor', async () => {
  const { emitirNfce } = require('../utils/nfce');
  await withProvider({ status: 'rejeitada', motivo: 'Dados invalidos' }, async () => {
    await assert.rejects(emitirNfce({ order: { _id: 'test', itens: [] }, products: [] }),
      (error) => error.code === 'SEFAZ_REJECTED');
  }, 422);
});
