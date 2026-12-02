# Demo no Render sem banco persistente

O `render.yaml` configura dois serviços: frontend estático em `https://restaurante-pdv.onrender.com` e API em `https://restaurante-pdv-api.onrender.com`.

## Banco e dados

O Blueprint não configura `MONGO_URI` e não usa MongoDB externo. Com `PDV_DEMO_MODE`, `PDV_DEMO_PUBLIC` e `PDV_DEMO_EPHEMERAL_DB` explicitamente habilitados em produção, o backend inicia um MongoDB em memória. Os dados são temporários e desaparecem quando o serviço reinicia ou faz novo deploy. Use somente para demonstração com dados fictícios; não use para operação comercial.

O Render gera `ADMIN_PASSWORD` e `JWT_SECRET`. Não copie os valores gerados para o repositório. O frontend usa `VITE_DEMO_MODE=true` e aponta para a API do Blueprint.

## Publicação

1. Revise e publique a branch desejada.
2. No Render, use **New → Blueprint** e selecione o repositório e o `render.yaml`.
3. Confirme que os serviços `restaurante-pdv` e `restaurante-pdv-api` não substituem serviços de produção ou com dados reais.
4. Após o deploy, valide `/health`, abra `/entregas` e confira no navegador que as chamadas seguem para `restaurante-pdv-api.onrender.com/api`.

O banco em memória consome recursos do próprio serviço e não preserva cadastros entre reinicializações. Para persistência, use um ambiente separado com MongoDB dedicado e desative as flags demo públicas.
