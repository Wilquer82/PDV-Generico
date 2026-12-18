'use strict';
/**
 * Plataforma Fox Tail — provisionamento white label modular multi-tenant.
 * Montado em /api/agua-plataforma SEM exigirTenant: quem opera aqui é o
 * admin da plataforma (admin_plataforma), separado do dono da loja
 * (tenant_admin/admin do tenant). Admin da plataforma NÃO acessa dados
 * operacionais da loja pelas rotas /api/agua.
 *
 * Também expõe o branding público por loja (?loja=slug) para a tela de
 * login aplicar a marca do vendedor antes de autenticar.
 */
const express = require('express');
const auth = require('../middleware/auth');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Configuracoes = require('../models/Configuracoes');
const { AguaConfig } = require('../models/Agua');
const { runWithTenant } = require('../utils/tenantContext');
const { resolverBancoTenant, modulosAtivos, MODULOS, MODULOS_PADRAO } = require('../utils/tenantDb');
const {
  CATALOGO, validarModulos, resolverDependencias, modulosDoModelo, rotuloModulo,
} = require('../utils/catalogoModulos');

const router = express.Router();

/**
 * Monta os módulos do tenant do jeito do Master: parte do modelo pronto (ou
 * do padrão), aplica os ajustes e FECHA as dependências — estado inválido
 * nunca é gravado. Devolve também o que foi ligado junto, para avisar.
 */
function sanitizarModulos(entrada = {}, ramo, modelo) {
  const base = modelo ? modulosDoModelo(modelo) : { ...MODULOS_PADRAO };
  const modulos = {};
  MODULOS.forEach((m) => { modulos[m] = entrada[m] !== undefined ? Boolean(entrada[m]) : base[m]; });
  if (ramo === 'deposito_agua' && entrada.aguaVasilhame === undefined && !modelo) modulos.aguaVasilhame = true;
  const resolvido = resolverDependencias(modulos);
  const erros = validarModulos(resolvido.modulos);
  if (erros.length) throw Object.assign(new Error(erros.join(' ')), { status: 422 });
  return resolvido;
}

function resumoTenant(tenant) {
  return {
    id: tenant._id, nome: tenant.nome, slug: tenant.slug, ramo: tenant.ramo,
    ativo: tenant.ativo !== false,
    branding: {
      name: tenant.appName || tenant.nome, logoUrl: tenant.logoUrl || '',
      themeColor: tenant.corPrimaria || '',
    },
    modulos: modulosAtivos(tenant),
    modeloTenant: tenant.modeloTenant || '',
    banco: resolverBancoTenant(tenant),
  };
}

// Público: marca da loja para login white label (sem build separado).
router.get('/branding', async (req, res, next) => {
  try {
    const slug = String(req.query.loja || '').trim().toLowerCase();
    if (!slug) return res.status(400).json({ msg: 'Informe ?loja=slug-da-loja' });
    const tenant = await Tenant.findOne({ slug, ativo: { $ne: false } }).lean();
    if (!tenant) return res.status(404).json({ msg: 'Loja não encontrada' });
    const configuracao = await Configuracoes.findOne({ tenantId: tenant._id }).lean();
    const b = configuracao?.branding || {};
    res.json({
      branding: {
        name: b.name || tenant.appName || tenant.nome,
        shortName: b.shortName || '', tagline: b.tagline || '',
        logoUrl: b.logoUrl || tenant.logoUrl || '',
        themeColor: b.themeColor || tenant.corPrimaria || '',
        backgroundColor: b.backgroundColor || '',
      },
      loja: { nome: tenant.nome, slug: tenant.slug, ramo: tenant.ramo },
    });
  } catch (e) { next(e); }
});

// Manifest PWA instalável com a marca da loja (mobile-first, sem build separado).
router.get('/manifest', async (req, res, next) => {
  try {
    const slug = String(req.query.loja || '').trim().toLowerCase();
    const tenant = slug ? await Tenant.findOne({ slug, ativo: { $ne: false } }).lean() : null;
    const nome = tenant?.appName || tenant?.nome || 'Meu Comércio';
    res.json({
      name: nome, short_name: nome.slice(0, 12),
      description: 'Controle do pequeno comércio no celular: venda, fiado, estoque e dinheiro do mês.',
      theme_color: tenant?.corPrimaria || '#14666b', background_color: '#f4f6f3',
      start_url: '/agua', display: 'standalone', display_override: ['standalone'],
      orientation: 'portrait', scope: '/',
      icons: [{ src: tenant?.logoUrl || '/logo.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
    });
  } catch (e) { next(e); }
});

router.use(auth, auth.allowRoles('admin_plataforma'));

// Catálogo + modelos prontos para a tela Master montar cada tenant.
router.get('/catalogo', (req, res) => {
  res.json({ nucleo: CATALOGO.nucleo, modulos: CATALOGO.modulos, modelos: CATALOGO.modelos });
});

router.get('/tenants', async (req, res, next) => {
  try {
    const tenants = await Tenant.find().sort({ nome: 1 }).lean();
    res.json(tenants.map(resumoTenant));
  } catch (e) { next(e); }
});

/** Provisiona vendedor: empresa + login do dono + marca + módulos + config inicial. */
router.post('/tenants', async (req, res, next) => {
  try {
    const { nome, slug, telefone, endereco, ramo = 'comercio_geral', dono, branding = {}, modulos, modelo } = req.body || {};
    if (!nome?.trim() || !slug?.trim() || !telefone?.trim() || !endereco?.trim()) {
      return res.status(400).json({ msg: 'Nome, slug, telefone e endereço da loja são obrigatórios.' });
    }
    if (!dono?.username?.trim() || !dono?.password) {
      return res.status(400).json({ msg: 'Login do dono (username e senha inicial) é obrigatório.' });
    }
    const montagem = sanitizarModulos(modulos, ramo, modelo);
    const tenant = await Tenant.create({
      nome: nome.trim(), slug: slug.trim().toLowerCase(), telefone: telefone.trim(),
      endereco: endereco.trim(), ramo, modulos: montagem.modulos, modeloTenant: modelo || '',
      appName: branding.name || nome.trim(), logoUrl: branding.logoUrl || '',
      corPrimaria: branding.themeColor || '#14666b',
    });
    const usuarioDono = await User.create({
      username: dono.username.trim(), password: dono.password,
      role: 'tenant_admin', tenantId: tenant._id,
    });
    await runWithTenant(String(tenant._id), async () => {
      await Configuracoes.create({
        exigirAutorizacaoGerente: true,
        branding: {
          name: branding.name || nome.trim(), tagline: branding.tagline || '',
          logoUrl: branding.logoUrl || '', themeColor: branding.themeColor || '#14666b',
        },
      });
      await AguaConfig.create({ razaoSocial: nome.trim(), ramo });
    });
    res.status(201).json({
      tenant: resumoTenant(tenant.toObject()),
      dono: { id: usuarioDono._id, username: usuarioDono.username, role: usuarioDono.role },
      avisos: montagem.ligadosJunto.map((id) => `${rotuloModulo(id)} foi ligado junto por dependência.`),
    });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ msg: 'Slug ou usuário já existe.' });
    next(e);
  }
});

router.patch('/tenants/:id/modulos', async (req, res, next) => {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) return res.status(404).json({ msg: 'Loja não encontrada.' });
    const montagem = req.body?.modelo
      ? sanitizarModulos(req.body?.modulos || {}, tenant.ramo, req.body.modelo)
      : sanitizarModulos({ ...modulosAtivos(tenant.toObject()), ...(req.body?.modulos || {}) }, tenant.ramo);
    tenant.modulos = montagem.modulos;
    if (req.body?.modelo) tenant.modeloTenant = req.body.modelo;
    if (req.body?.branding) {
      if (req.body.branding.name) tenant.appName = req.body.branding.name;
      if (req.body.branding.logoUrl !== undefined) tenant.logoUrl = req.body.branding.logoUrl;
      if (req.body.branding.themeColor) tenant.corPrimaria = req.body.branding.themeColor;
    }
    await tenant.save();
    res.json({
      ...resumoTenant(tenant.toObject()),
      avisos: montagem.ligadosJunto.map((id) => `${rotuloModulo(id)} foi ligado junto por dependência.`),
    });
  } catch (e) { next(e); }
});

module.exports = router;
