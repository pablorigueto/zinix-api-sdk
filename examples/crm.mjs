// node examples/crm.mjs — offline, no network or actual credentials
import { randomBytes, createHmac } from 'node:crypto';
import { verifyCrmWebhook } from '@zinix/sdk/crm';

const event = {
  "id": "evt_demo_0001",
  "type": "lead.created",
  "version": "1.0",
  "environment": "test",
  "timestamp": "2026-12-16T13:00:00Z",
  "data": {
    "store": {
      "id": "loja_demo",
      "cnpj": "00000000000000",
      "name": "Loja Exemplo"
    },
    "lead": {
      "id": "lead_demo_1",
      "source": "olx",
      "external_id": "anuncio_demo_1",
      "source_created_at": null,
      "name": "Contato de teste",
      "phone": "+5510900000001",
      "email": "teste@example.invalid",
      "message": "Teste de integração. Não iniciar contato.",
      "vehicle": {
        "title": "Corolla XEi",
        "price_cents": 12590000,
        "url": "https://example.invalid/anuncios/corolla"
      }
    }
  }
};
const key = randomBytes(32);
const raw = Buffer.from(JSON.stringify(event));
const timestamp = String(Math.floor(Date.now()/1000));
const mac = createHmac('sha256',key).update(event.id + '.' + timestamp + '.').update(raw).digest('base64');
const headers = new Headers({'webhook-id': event.id, 'webhook-timestamp':timestamp, 'webhook-signature':'v1,'+mac});
const verified = await verifyCrmWebhook(raw,headers,{
  secret:'whsec_' + key.toString('base64'), environment:'test',storeId:'loja_demo',cnpj:'00000000000000',
});
console.log(verified.type, verified.environment, verified.data.lead.source);
