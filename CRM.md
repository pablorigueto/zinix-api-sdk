# Recebimento de leads do CRM Zinix

[Guia de integração e download](https://www.zinix.com.br/api/crm/)

Use Node.js 22 ou superior no servidor. Na raiz do repositório execute `npm ci`, `npm run build` e `node examples/crm.mjs` para conferir um evento fictício localmente. O exemplo gera uma chave descartável e não acessa a rede.

Para integrar, peça à Zinix a liberação do CRM e informe a URL HTTPS, a loja e os portais. Configure no servidor o segredo de assinatura do ambiente, o ambiente (`test` ou `live`), o ID da loja e o CNPJ com 14 dígitos. Use valores da sua configuração de confiança. Nunca escolha a loja ou o segredo a partir do corpo sem validação.

```js
import { verifyCrmWebhook, CrmWebhookError } from '@zinix/sdk/crm';

export async function POST(request) {
  try {
    const event = await verifyCrmWebhook(
      new Uint8Array(await request.arrayBuffer()), request.headers,
      {
        secret: process.env.ZINIX_CRM_SECRET,
        environment: process.env.ZINIX_CRM_ENV,
        storeId: process.env.ZINIX_STORE_ID,
        cnpj: process.env.ZINIX_STORE_CNPJ,
      }
    );
    // Implemente esta função com chave única por event.id.
    // Enfileire contato apenas em live e com telefone disponível.
    await gravarUmaVez(event);
    return new Response(null, { status: 204 });
  } catch (error) {
    return new Response(null, {
      status: error instanceof CrmWebhookError ? 401 : 503
    });
  }
}
```

O trecho usa Request/Response padrão. Implemente `gravarUmaVez` com persistência durável e unicidade por ID do evento. Em duplicatas, responda 2xx sem nova ação. Limite o tamanho da requisição antes da leitura. O verificador valida assinatura, relógio (±5 minutos), vínculo e formato. Ele não salva registros. Em testes, nunca inicie uma conversa. Quando faltar telefone, preserve o lead sem iniciar WhatsApp. Trate mensagens e URLs como dados externos.

Simulações continuam disponíveis pelo import principal `@zinix/sdk`. A assinatura do webhook usa um segredo próprio, diferente do token da API de simulações.
