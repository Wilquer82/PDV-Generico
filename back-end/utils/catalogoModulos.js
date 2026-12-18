'use strict';
/**
 * Catálogo de módulos no servidor — espelho de
 * front-end/src/config/modulosComercio.js (mesmos ids e dependências).
 * O Master (admin_plataforma) monta o tenant; o tenant não altera módulos.
 * Estado inválido (dependência desligada) não salva: validarModulos barra.
 */
const CATALOGO = {
  "nucleo": [
    "loginTenant",
    "produtos",
    "venda",
    "acompanhamentoVendas",
    "clientes",
    "estoqueBasico",
    "dinheiroDoMes",
    "configuracoesTenant"
  ],
  "modulos": [
    {
      "id": "pedidoDireto",
      "label": "Pedido direto com comprovante",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": true
    },
    {
      "id": "comandas",
      "label": "Comandas",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "mesas",
      "label": "Mesas",
      "dependencias": [
        "comandas"
      ],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "reservas",
      "label": "Reservas",
      "dependencias": [
        "mesas"
      ],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "entrega",
      "label": "Entrega própria",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": true
    },
    {
      "id": "delivery",
      "label": "Delivery",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "cardapio",
      "label": "Cardápio digital",
      "dependencias": [],
      "dependenciasAlternativas": [
        [
          "pedidoDireto",
          "comandas",
          "delivery"
        ]
      ],
      "padraoEnxuto": false
    },
    {
      "id": "cozinha",
      "label": "Cozinha",
      "dependencias": [],
      "dependenciasAlternativas": [
        [
          "comandas",
          "delivery"
        ]
      ],
      "padraoEnxuto": false
    },
    {
      "id": "insumos",
      "label": "Estoque de insumos",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "producao",
      "label": "Produção própria",
      "dependencias": [
        "insumos"
      ],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "comprasXml",
      "label": "Compras por XML",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "fiado",
      "label": "Fiado",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": true
    },
    {
      "id": "aguaVasilhame",
      "label": "Água e vasilhame",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": true
    },
    {
      "id": "fiscalNfe",
      "label": "Notas fiscais",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": true
    },
    {
      "id": "auxiliaresCusto",
      "label": "Auxiliares de custo",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "usuarios",
      "label": "Usuários e permissões",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "impressoras",
      "label": "Impressoras",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    },
    {
      "id": "gestaoAvancada",
      "label": "Gestão avançada",
      "dependencias": [],
      "dependenciasAlternativas": [],
      "padraoEnxuto": false
    }
  ],
  "modelos": [
    {
      "id": "comercio_simples",
      "label": "Comércio simples",
      "modulos": [
        "pedidoDireto",
        "fiado"
      ]
    },
    {
      "id": "deposito_agua",
      "label": "Depósito de água",
      "modulos": [
        "pedidoDireto",
        "aguaVasilhame",
        "entrega",
        "fiado",
        "fiscalNfe",
        "comprasXml"
      ]
    },
    {
      "id": "espetaria",
      "label": "Espetaria / lanchonete",
      "modulos": [
        "pedidoDireto",
        "comandas",
        "mesas",
        "insumos",
        "producao",
        "auxiliaresCusto",
        "fiado"
      ]
    },
    {
      "id": "restaurante",
      "label": "Restaurante completo",
      "modulos": [
        "pedidoDireto",
        "comandas",
        "mesas",
        "reservas",
        "delivery",
        "cardapio",
        "cozinha",
        "insumos",
        "producao",
        "comprasXml",
        "fiado",
        "fiscalNfe",
        "auxiliaresCusto",
        "usuarios",
        "impressoras",
        "gestaoAvancada"
      ]
    },
    {
      "id": "mercado",
      "label": "Mercado",
      "modulos": [
        "pedidoDireto",
        "comprasXml",
        "fiscalNfe",
        "fiado",
        "usuarios",
        "impressoras",
        "gestaoAvancada"
      ]
    }
  ]
};

const IDS_MODULOS = CATALOGO.modulos.map((m) => m.id);
const POR_ID = Object.fromEntries(CATALOGO.modulos.map((m) => [m.id, m]));
const MODULOS_PADRAO = Object.fromEntries(CATALOGO.modulos.map((m) => [m.id, m.padraoEnxuto]));

function rotuloModulo(id) { return POR_ID[id]?.label || id; }

function validarModulos(modulos) {
  const m = Object.fromEntries(IDS_MODULOS.map((id) => [id, Boolean(modulos?.[id])]));
  const erros = [];
  for (const modulo of CATALOGO.modulos) {
    if (!m[modulo.id]) continue;
    for (const dep of modulo.dependencias) {
      if (!m[dep]) erros.push(`${modulo.label} precisa de ${rotuloModulo(dep)} ligado.`);
    }
    for (const grupo of modulo.dependenciasAlternativas) {
      if (!grupo.some((dep) => m[dep])) {
        erros.push(`${modulo.label} precisa de um destes ligado: ${grupo.map(rotuloModulo).join(', ')}.`);
      }
    }
  }
  return erros;
}

/** Liga dependências que faltam até o estado ficar válido. */
function resolverDependencias(modulos) {
  const m = Object.fromEntries(IDS_MODULOS.map((id) => [id, Boolean(modulos?.[id])]));
  const ligadosJunto = [];
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const modulo of CATALOGO.modulos) {
      if (!m[modulo.id]) continue;
      const faltando = [
        ...modulo.dependencias.filter((dep) => !m[dep]),
        ...modulo.dependenciasAlternativas
          .filter((grupo) => !grupo.some((dep) => m[dep]))
          .map((grupo) => grupo[0]),
      ];
      for (const dep of faltando) { m[dep] = true; ligadosJunto.push(dep); mudou = true; }
    }
  }
  return { modulos: m, ligadosJunto };
}

function modulosDoModelo(modeloId) {
  const modelo = CATALOGO.modelos.find((m) => m.id === modeloId);
  const base = Object.fromEntries(IDS_MODULOS.map((id) => [id, false]));
  if (modelo) modelo.modulos.forEach((id) => { base[id] = true; });
  return resolverDependencias(base).modulos;
}

module.exports = {
  CATALOGO, IDS_MODULOS, MODULOS_PADRAO, rotuloModulo,
  validarModulos, resolverDependencias, modulosDoModelo,
};
