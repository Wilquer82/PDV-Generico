const mongoose = require('mongoose');
const User = require('./models/User');
const Product = require('./models/Product');
const Customer = require('./models/Customer');
const Order = require('./models/Order');
const Comanda = require('./models/Comanda');
const Recipe = require('./models/Recipe');
const Production = require('./models/Production');
const StockMovement = require('./models/StockMovement');
const Despesa = require('./models/Despesa');
const HistoricoCusto = require('./models/HistoricoCusto');
const Auditoria = require('./models/Auditoria');
const migrarCreditosLoja = require('./utils/migrarCreditosLoja');
const databaseOptions = require('./utils/databaseOptions');

const models = [User, Product, Customer, Order, Comanda, Recipe, Production, StockMovement, Despesa, HistoricoCusto, Auditoria];
let ephemeralMongo;
const isEphemeralDemoEnabled = env => env.PDV_DEMO_EPHEMERAL_DB === 'true'
  && env.PDV_DEMO_MODE === 'true'
  && env.PDV_DEMO_PUBLIC === 'true'
  && env.NODE_ENV === 'production';

const connectDB = async () => {
  try {
    let uri = process.env.MONGO_URI;
    if (process.env.PDV_DEMO_EPHEMERAL_DB === 'true') {
      if (!isEphemeralDemoEnabled(process.env)) {
        throw new Error('Banco efêmero só pode ser usado no demo público de produção.');
      }
      const { MongoMemoryServer } = require('mongodb-memory-server');
      ephemeralMongo = await MongoMemoryServer.create({
        instance: { dbName: process.env.MONGO_DB_NAME || 'pdv-demo' },
      });
      uri = ephemeralMongo.getUri();
    }
    if (!uri) throw new Error('Defina MONGO_URI ou habilite o banco efêmero apenas no demo público.');
    const conn = await mongoose.connect(uri, databaseOptions());
    await Promise.all(models.map((model) => model.createCollection()));
    await Product.updateMany({ categoria: 'Alimentos' }, { $set: { categoria: 'Outros' } });
    await Product.updateMany({ categoria: 'Café da manhã' }, { $set: { categoria: 'Outros' } });
    await Product.updateMany({ categoria: 'Bebidas' }, { $set: { categoria: 'Bebidas geladas' } });
    await Product.updateMany({ categoria: 'Padaria' }, { $set: { categoria: 'Salgados' } });
    await Product.updateMany({ categoria: 'Grãos e insumos' }, { $set: { categoria: 'Insumos' } });
    await Product.updateMany({ categoria: { $in: ['Limpeza', 'Higiene', 'Hortifruti'] } }, { $set: { categoria: 'Outros' } });
    const migracaoCreditos = await migrarCreditosLoja({ Comanda, Order });
    if (migracaoCreditos.comandasAtualizadas || migracaoCreditos.pedidosAtualizados) {
      console.log(`Crédito na loja reclassificado: ${migracaoCreditos.comandasAtualizadas} comanda(s), ${migracaoCreditos.pedidosAtualizados} pedido(s)`.yellow);
    }

    console.log(`MongoDB Conectado: ${conn.connection.host}`.cyan.underline.bold);
  } catch (error) {
    console.error(`Erro na conexão: ${error.message}`.red.bold);
    process.exit(1);
  }
};

module.exports = connectDB;
module.exports.isEphemeralDemoEnabled = isEphemeralDemoEnabled;
module.exports.stopEphemeralDemoDatabase = async () => {
  if (!ephemeralMongo) return;
  await mongoose.disconnect();
  await ephemeralMongo.stop();
  ephemeralMongo = undefined;
};
