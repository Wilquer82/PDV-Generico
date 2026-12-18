const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../server');
const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const { AguaProduto } = require('../../models/Agua');
const { runWithTenant } = require('../../utils/tenantContext');

const jwtSecret = process.env.JWT_SECRET;
const tokenDe = (user) => jwt.sign(
  { id: user._id, username: user.username, role: user.role }, jwtSecret, { expiresIn: '1h' },
);

async function criarLoja({ slug, modulos, ramo = 'deposito_agua' }) {
  const tenant = await Tenant.create({
    nome: `Loja ${slug}`, slug, telefone: '11999990000', endereco: 'Rua Teste, 1',
    ramo, modulos, appName: `Marca ${slug}`, corPrimaria: '#14666b',
  });
  const dono = await User.create({
    username: `dono-${slug}`, password: 'senha-segura-123', role: 'tenant_admin', tenantId: tenant._id,
  });
  return { tenant, dono, token: tokenDe(dono) };
}

describe('PDV comércio/MEI multi-tenant white label modular', () => {
  test('isolamento: loja A não vê nem altera produto da loja B', async () => {
    const a = await criarLoja({ slug: 'loja-a', modulos: { aguaVasilhame: true, fiscalNfe: true, fiado: true, entrega: true } });
    const b = await criarLoja({ slug: 'loja-b', modulos: { aguaVasilhame: true, fiscalNfe: true, fiado: true, entrega: true } });

    const criado = await request(app).post('/api/agua/produtos')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ nome: 'Galão 20L da loja A', preco: 13, custo: 7, estoqueCheios: 10 });
    expect(criado.status).toBe(201);

    const listaB = await request(app).get('/api/agua/produtos').set('Authorization', `Bearer ${b.token}`);
    expect(listaB.status).toBe(200);
    expect(listaB.body).toHaveLength(0);

    const listaA = await request(app).get('/api/agua/produtos').set('Authorization', `Bearer ${a.token}`);
    expect(listaA.body).toHaveLength(1);

    // Consulta direta no contexto do tenant B também não enxerga o documento de A.
    const vazamento = await runWithTenant(String(b.tenant._id), async () => AguaProduto.find({}).lean());
    expect(vazamento).toHaveLength(0);
  });

  test('módulos: sem módulo fiscal/fiado, rotas respondem 403; núcleo segue aberto', async () => {
    const loja = await criarLoja({
      slug: 'loja-sem-modulos', ramo: 'comercio_geral',
      modulos: { aguaVasilhame: false, fiscalNfe: false, fiado: false, entrega: false },
    });
    const fiscal = await request(app).get('/api/agua/fiscal/fila').set('Authorization', `Bearer ${loja.token}`);
    expect(fiscal.status).toBe(403);
    expect(fiscal.body.modulo).toBe('fiscalNfe');

    const fiado = await request(app).get('/api/agua/fiado').set('Authorization', `Bearer ${loja.token}`);
    expect(fiado.status).toBe(403);

    const dashboard = await request(app).get('/api/agua/dashboard').set('Authorization', `Bearer ${loja.token}`);
    expect(dashboard.status).toBe(200);

    const config = await request(app).get('/api/agua/config').set('Authorization', `Bearer ${loja.token}`);
    expect(config.body.modulos.fiscalNfe).toBe(false);
    expect(config.body.branding.name).toBe('Marca loja-sem-modulos');
  });

  test('branding público por loja e provisionamento pelo admin Fox Tail', async () => {
    const adminPlataforma = await User.create({
      username: 'foxtail-admin', password: 'senha-segura-123', role: 'admin_plataforma',
    });
    const tokenPlataforma = tokenDe(adminPlataforma);

    const provisionada = await request(app).post('/api/agua-plataforma/tenants')
      .set('Authorization', `Bearer ${tokenPlataforma}`)
      .send({
        nome: 'Depósito da Maria', slug: 'deposito-da-maria', telefone: '19999990001',
        endereco: 'Rua das Fontes, 10', ramo: 'deposito_agua',
        dono: { username: 'maria-dona', password: 'senha-segura-123' },
        branding: { name: 'Águas da Maria', themeColor: '#0e7490' },
        modulos: { aguaVasilhame: true, fiscalNfe: true, fiado: true, entrega: false },
      });
    expect(provisionada.status).toBe(201);
    expect(provisionada.body.tenant.branding.name).toBe('Águas da Maria');
    expect(provisionada.body.tenant.modulos.entrega).toBe(false);
    expect(provisionada.body.tenant.banco.modo).toBe('logico');

    const branding = await request(app).get('/api/agua-plataforma/branding?loja=deposito-da-maria');
    expect(branding.status).toBe(200);
    expect(branding.body.branding.name).toBe('Águas da Maria');
    expect(branding.body.branding.themeColor).toBe('#0e7490');

    // Admin da plataforma não acessa dado operacional da loja.
    const operacional = await request(app).get('/api/agua/produtos')
      .set('Authorization', `Bearer ${tokenPlataforma}`);
    expect([401, 403]).toContain(operacional.status);
  });

  test('sair do caderninho: conferir não grava, confirmar grava tudo', async () => {
    const loja = await criarLoja({ slug: 'loja-caderninho', modulos: { aguaVasilhame: true, fiscalNfe: true, fiado: true, entrega: true } });
    const payload = {
      clientesTexto: 'Maria Silva;11999990001;Centro;PF',
      fiadoTexto: 'Maria Silva;26,00;2027-01-15',
      estoqueTexto: 'Água mineral 20L;13,00;7,00;48',
      custosTexto: 'Aluguel;800,00',
    };
    const conferencia = await request(app).post('/api/agua/importacao/conferir')
      .set('Authorization', `Bearer ${loja.token}`).send(payload);
    expect(conferencia.status).toBe(200);
    expect(conferencia.body.totais).toEqual({ clientes: 1, fiados: 1, produtos: 1, custosFixos: 1 });

    const antes = await request(app).get('/api/agua/clientes').set('Authorization', `Bearer ${loja.token}`);
    expect(antes.body).toHaveLength(0);

    const confirmada = await request(app).post('/api/agua/importacao/confirmar')
      .set('Authorization', `Bearer ${loja.token}`).send(payload);
    expect(confirmada.status).toBe(201);

    const depois = await request(app).get('/api/agua/clientes').set('Authorization', `Bearer ${loja.token}`);
    expect(depois.body).toHaveLength(1);
    const produtos = await request(app).get('/api/agua/produtos').set('Authorization', `Bearer ${loja.token}`);
    expect(produtos.body[0].estoqueCheios).toBe(48);
  });
});
