import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { verifyCrmWebhook, CrmWebhookError } from '@zinix/sdk/crm';
const fixture = {"id":"evt_demo_0001","type":"lead.created","version":"1.0","environment":"test","timestamp":"2026-12-16T13:00:00Z","data":{"store":{"id":"loja_demo","cnpj":"00000000000000","name":"Loja Exemplo"},"lead":{"id":"lead_demo_1","source":"olx","external_id":"anuncio_demo_1","source_created_at":null,"name":"Contato de teste","phone":"+5510900000001","email":"teste@example.invalid","message":"Teste de integração. Não iniciar contato.","vehicle":{"title":"Corolla XEi","price_cents":12590000,"url":"https://example.invalid/anuncios/corolla"}}}};
const key = randomBytes(32);
const expected = {secret:'whsec_'+key.toString('base64'),storeId:'loja_demo',cnpj:'00000000000000',environment:'test'};
function sign(body=fixture,offset=0,id=fixture.id) {
  const raw = Buffer.from(JSON.stringify(body)+'\n');
  const ts = String(Math.floor(Date.now()/1000)+offset);
  const signature = createHmac('sha256',key).update(id+'.'+ts+'.').update(raw).digest('base64');
  return [raw,new Headers({'webhook-id':id,'webhook-timestamp':ts,'webhook-signature':'v1,'+signature})];
}
test('signed CRM event with exact UTF-8 bytes and nullable fields',async()=>{
  for(const source of ['olx','napista','mobiauto']){
    const b=structuredClone(fixture);
    b.data.lead.source=source;
    if(source!=='olx'){ b.data.lead.phone=null; b.data.lead.vehicle.url=null; }
    assert.deepEqual(await verifyCrmWebhook(...sign(b), expected),b);
  }
});
test('do not accept a different environment, shop, recipient or secret',async()=>{
  for(const edit of [{environment:'live'},{storeId:'other'},{cnpj:'11111111111111'},{secret:'whsec_'+randomBytes(32).toString('base64')}]){
    await assert.rejects(verifyCrmWebhook(...sign(), {...expected,...edit}),CrmWebhookError);
  }
});
test('reject missing headers, re-encoding, expired or future signatures and inconsistent event ID',async()=>{
  const [raw,h]=sign();
  for (const [data,headers] of [[raw,new Headers()],[raw.subarray(0,-1),h],sign(fixture,-301),sign(fixture,350),sign(fixture,0,'evt_other')]){
    await assert.rejects(verifyCrmWebhook(data,headers,expected),CrmWebhookError);
  }
});
