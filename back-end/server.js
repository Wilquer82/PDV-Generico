require('dotenv').config();
require('./instrument');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const colors = require('colors');
const path = require('path'); // ← ADICIONADO
const fs = require('fs');
const connectDB = require('./db');
const { initializeAuth } = require('./utils/authConfig');
const provisionarAdmin = require('./utils/provisionarAdmin');
const errorHandler = require('./middleware/errorHandler');

const app = express();

const { allowedOrigins } = require('./utils/sessionOrigins');


const corsOptions = {
  origin: (requestOrigin, callback) => {
    const normalizedOrigin = requestOrigin?.replace(/\/$/, '');
    if (!normalizedOrigin || allowedOrigins().includes(normalizedOrigin)) {
      return callback(null, true);
    }
    const error = new Error('Origem não autorizada pelo CORS');
    error.status = 403;
    return callback(error);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-CSRF-Protection', 'X-Autorizacao-Gerente'],
};

// Middlewares
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: { frameSrc: ["'self'", "https://www.openstreetmap.org"] } } }));
app.use(cors(corsOptions));
app.options('/api/*', cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

const limiteLogApiLentaMs = Math.max(100, Number(process.env.SLOW_API_LOG_MS) || 1000);
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) return next();
  const iniciadoEm = Date.now();
  let registrado = false;

  const registrarConclusao = (aborted = false) => {
    if (registrado) return;
    registrado = true;
    const duracaoMs = Date.now() - iniciadoEm;
    const erroServidor = res.statusCode >= 500;
    if (erroServidor && !req.sentryCaptured) require('./instrument').captureException(new Error('HTTP 5xx'), req.user?.id);
    if (!aborted && !erroServidor && duracaoMs < limiteLogApiLentaMs) return;
    const registro = JSON.stringify({
      evento: aborted ? 'api_aborted' : erroServidor ? 'api_error' : 'api_slow',
      metodo: req.method,
      caminho: req.path,
      status: res.statusCode,
      duracaoMs,
    });
    if (aborted || erroServidor) console.error(`[API] ${registro}`);
    else console.warn(`[API] ${registro}`);
  };

  res.once('finish', () => registrarConclusao());
  res.once('close', () => { if (!res.writableEnded) registrarConclusao(true); });
  next();
});

app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { msg: 'Muitas tentativas de login. Tente novamente mais tarde.' },
}));

// Rotas da API
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/production', require('./routes/production'));
app.use('/api/customers', require('./routes/customers'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/comandas', require('./routes/comandas'));
app.use('/api/contas-receber', require('./routes/contasReceber'));
app.use('/api/estoque', require('./routes/estoque'));
app.use('/api/caixa', require('./routes/caixa'));
app.use('/api/fiscal', require('./routes/fiscal'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/despesas', require('./routes/despesas'));
app.use('/api/contabil', require('./routes/contabil'));
app.use('/api/payment-settings', require('./routes/paymentSettings'));
app.use('/api/insumos', require('./routes/insumos'));
app.use('/api/compras', require('./routes/purchases'));
app.use('/api/receitas', require('./routes/receitas'));
app.use('/api/produtos', require('./routes/products'));
app.use('/api/mesas', require('./routes/mesas'));
app.use('/api/configuracoes', require('./routes/configuracoes'));
app.use('/api/auditoria', require('./routes/auditoria'));
app.use('/api', require('./routes/delivery'));

// Rota base da API
app.get('/api', (req, res) => {
  res.json({ 
    msg: 'API PDV MERN funcionando!',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      products: '/api/products',
      production: '/api/production',
      customers: '/api/customers',
      orders: '/api/orders',
      comandas: '/api/comandas',
      fiscal: '/api/fiscal'
    }
  });
});

app.use('/api', (req, res) => {
  res.status(404).json({ msg: 'Rota da API não encontrada' });
});

app.get('/health', (req, res) => {
  res.json({ ok: true, status: 'healthy' });
});

// ============================================================
// ↓↓↓ CORREÇÃO DOS 404 — Frontend SPA (Vite/React) ↓↓↓
// ============================================================
// 1) Serve o frontend publicado pelo build. Aceita também o dist legado
//    já salvo em back-end/dist.
const distDir = fs.existsSync(path.join(__dirname, 'dist', 'index.html'))
  ? path.join(__dirname, 'dist')
  : path.join(__dirname, '..', 'front-end', 'dist');

app.use((req, res, next) => {
  if (req.path === '/index.html' || req.path === '/version.json') {
    res.setHeader('Cache-Control', 'no-store');
  } else if (req.path.startsWith('/assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
  next();
});
app.use(express.static(distDir, { index: false }));

// 2) Catch-all: qualquer rota GET que não seja /api/* nem arquivo
//    estático devolve o index.html, e o React Router cuida da navegação.
//    Fica DEPOIS das rotas de API para não interceptá-las.
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'index.html'));
});
// ============================================================

// Tratamento de erro global
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  await require('./models/Comanda').init();
  await Promise.all(['Tenant', 'PedidoEntrega', 'Entregador', 'User'].map(name => require(`./models/${name}`).init()));
  await initializeAuth();
  await provisionarAdmin();
  await require('./utils/provisionarDeliveryAdmin')();
  require('./utils/deliveryOutbox').iniciar();
  const server = app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`.yellow.bold);
  });
  if (connectDB.isEphemeralDemoEnabled(process.env)) {
    let shuttingDown = false;
    const shutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      server.close(() => {
        connectDB.stopEphemeralDemoDatabase().catch(error => {
          console.error(`Erro ao encerrar o banco de demonstração: ${error.message}`.red.bold);
          process.exitCode = 1;
        });
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }
};

if (require.main === module) {
  startServer().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = app;
module.exports.startServer = startServer;
