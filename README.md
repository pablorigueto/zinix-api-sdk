# Zinix SDK — TypeScript

## CRM e webhooks de leads

O módulo `@zinix/sdk/crm` verifica eventos assinados de OLX, Na Pista e Mobiauto no servidor. Veja o [guia de recebimento](./CRM.md) e o [exemplo local](./examples/crm.mjs). O import principal continua disponível para simulações.

Cliente server-side para a API pública de simulações da Zinix. TypeScript e
JavaScript ESM, Node.js 22+, sem dependências de runtime.

Inclui catálogo, lojas/CNPJs, bancos, criação e consulta de simulações, polling,
saldo e consumo. Funciona no backend do Next.js ou em um backend Node separado
para aplicações React/Vite. **Não importe o cliente em componentes de navegador.**

SDK open source sob MIT. O acesso ao serviço Zinix continua dependendo de
credencial e plano contratado; a licença não torna a API gratuita ou pública.

## Instalação pelo código-fonte

Repositório: [pablorigueto/zinix-api-sdk](https://github.com/pablorigueto/zinix-api-sdk).
O nome do pacote é `@zinix/sdk`; esta versão ainda não foi publicada no npm.

```sh
git clone https://github.com/pablorigueto/zinix-api-sdk.git
cd zinix-api-sdk
npm ci
npm test
npm pack

# No backend consumidor, usando o arquivo gerado:
npm install ../zinix-api-sdk/zinix-sdk-0.4.0.tgz
```

## Cliente

```ts
import { Zinix } from '@zinix/sdk';

const zinix = new Zinix({ apiKey: process.env.ZINIX_API_KEY! });
const { data: lojas } = await zinix.legalEntities.list();
const { data: saldo } = await zinix.billing.get();
```

O endereço padrão é `https://saas.zinix.com.br/v1`. Não há chave de homologação.
`baseUrl` pode apontar para um servidor local de testes, usando HTTP apenas em
loopback. Não há fallback para credenciais, Store ID ou dados de clientes.

Cada método retorna `{ data, meta }`. Listas e consultas que a API envolve em
`{ data }` são desembrulhadas uma vez. `meta` contém status HTTP, `requestId`,
`retryAfterMs`, ETag e limites de requisições, quando enviados pela API.

## Mais de um CNPJ na mesma integração

### Cadastro de CNPJs e credenciais bancárias

Guia específico com corpos, campos e ativação em
https://zinix.com.br/api/cadastros/

As credenciais completas atuais recebem `onboarding:read` e `onboarding:write`.
O token usado na simulação também serve para o cadastro. A lista de CNPJs e as
restrições de IP da chave são aplicadas a cada operação.

```ts
const { data: empresa } = await zinix.legalEntities.create({
  cnpj: '11222333000181', legal_name: 'Empresa de exemplo',
  trade_name: 'Loja de exemplo', email: 'contato@example.invalid',
  address: { street: 'Rua de exemplo', city: 'São Paulo', state: 'SP', manager: 'Responsável de exemplo' },
});
const { data: campos } = await zinix.banks.configurationSchema('bradesco');
const { data: banco } = await zinix.legalEntities.saveBank(empresa.id, 'bradesco', {
  requested: true, configuration: { retorno_percentual: '2.5' },
  secrets: { login: 'LOGIN_DO_BANCO', senha: 'SENHA_DO_BANCO' },
});
const { data: cadastro } = await zinix.legalEntities.get(empresa.id);
await zinix.legalEntities.update(empresa.id, { phone: '11900000000' });
```

Dados ilustrativos. Os campos com `sensitive: true` do esquema são enviados em
`secrets`. Os demais ficam em `configuration`. Valores omitidos ou strings
vazias de credencial preservam o dado salvo. Para apagar um campo, envie
`clear_secret_fields: ['senha']`. `clear_configuration_fields` remove campos
comerciais/cadastrais específicos.

O cadastro fica na mesma fila de ativação do portal. A equipe completa o vínculo
bancário da loja. Acompanhe `activation` e `banks` em `legalEntities.get(id)`.
`saveBank()` é uma solicitação de configuração e validação. O retorno inicial
é `pending` com `enabled_for_simulation: false`. Um novo envio de credenciais
idênticas preserva a validação de um banco ativo. Alterações efetivas de
credencial reabrem a validação. Edições somente de retorno comercial preservam
a validação.

Repetir o POST de um CNPJ próprio com os mesmos campos retorna o mesmo UUID e
HTTP 200. Um novo cadastro retorna HTTP 201. Dados diferentes para um CNPJ já
cadastrado retornam 409 e devem ser atualizados por `update()`. A identidade
CNPJ é fixa. Para inativar uma empresa adicional, envie `{ status: 'inactive' }`.
O CNPJ principal pode ser escolhido com `{ is_primary: true }` antes da
inativação do anterior.

Chaves com uma lista explícita de UUIDs podem editar os CNPJs permitidos. A
criação de novos CNPJs e a troca do principal usam uma chave de conta sem essa
restrição. O cadastro de CNPJs limita-se a 100 por conta. Os dados da RR
compartilhada são administrados pela conta proprietária.

GET exige `onboarding:read`, o esquema de campos usa `catalog:read`, e as escritas
usam `onboarding:write`. POST/PATCH/PUT compartilham o limite de escritas da chave.
Respeite `Retry-After` e `X-RateLimit-*`. As operações de cadastro consomem zero
créditos de simulação. O SDK realiza uma tentativa por chamada.

### Todos os bancos disponíveis e conexão por CNPJ

```ts
const { data: catalogo } = await zinix.banks.list();
const { data: bancosDaLoja } = await zinix.banks.list({ legal_entity_id: cnpjId });
const habilitados = bancosDaLoja.filter(b => b.enabled_for_simulation);
const disponiveisParaSolicitar = bancosDaLoja.filter(b => !b.configured || b.status === 'disabled');
```

`GET /v1/banks` retorna os 16 bancos do catálogo oficial com `code` e `name`.
Com `?legal_entity_id=UUID`, cada item também contém `configured`, `status` e
`enabled_for_simulation`. `not_configured` identifica um banco disponível que
ainda pode ser solicitado pela loja. `pending` e `validating` indicam habilitação
em andamento. `error` indica uma configuração com pendência. `disabled` indica
uma conexão desativada. Os campos descrevem a configuração cadastrada do CNPJ.

Exige `catalog:read`, usa o limite de leituras e consome zero créditos de
simulação. A ativação segue o cadastro de CNPJs e Bancos e a habilitação pela
equipe Zinix. Para diagnóstico salvo de credenciais, use `bankStatus()`.

### Histórico e situação dos bancos

```ts
const { data: bancos } = await zinix.legalEntities.bankStatus(lojas[0].id);
const { data: pagina } = await zinix.simulations.list({
  legal_entity_id: lojas[0].id,
  from: '2026-11-01', to: '2026-11-30', limit: 50,
});
// pagina.data contém UUID, CNPJ, status, datas e status_url.
// Enquanto has_more for true, repita os mesmos filtros com o próximo cursor.
if (pagina.pagination.has_more) {
  await zinix.simulations.list({
    legal_entity_id: lojas[0].id, from: '2026-11-01', to: '2026-11-30',
    limit: 50, cursor: pagina.pagination.next_cursor!,
  });
}
```

`GET /v1/simulations` exige `simulations:read`. Lista o histórico da conta no
ambiente da chave, incluindo operações de outras chaves da mesma conta e
respeitando a lista de CNPJs permitidos. Aceita `status`, datas inclusivas em
America/Sao_Paulo e `limit` de 1 a 100, com padrão 20. Ordem de criação decrescente.
Resultados e condições são obtidos com `simulations.get(uuid)`. Registros
expirados continuam listáveis com os metadados preservados.

`GET /v1/legal-entities/{id}/banks/status` exige `catalog:read` e inclui bancos
pendentes ou desabilitados. `health` indica `unknown`, `available`,
`credential_error`, `unavailable` ou `error`. Usa a configuração e a última
observação persistida nas simulações desta conta, deste CNPJ e do contexto
bancário atual. `last_observed_at` informa a idade do diagnóstico. Sem observação
retida, retorna `unknown`. Uma recusa de crédito pode coexistir com `available`.
O endpoint lê dados salvos e não executa uma nova validação nos bancos.
O uso compartilhado da RR respeita a autorização e o histórico de cada conta.
Ambas as consultas usam o limite de leituras e consomem zero créditos de simulação.

### Escolha do CNPJ

`legalEntities.list()` retorna todos os CNPJs ativos permitidos para a chave em
`resultado.data`, inclusive os adicionais. Não filtre por `is_primary` nem use
sempre `lojas[0]`: `is_primary` é uma indicação cadastral, não uma restrição para
simular. O CNPJ aparece mascarado; vincule cada loja ao seu UUID `id`, não tente
comparar `cnpj_masked` com um CNPJ completo ou com o código interno da loja.

```ts
const { data: lojas } = await zinix.legalEntities.list();
// Exiba todas as lojas autorizadas ao usuário e guarde o id escolhido.
// A autorização do usuário à loja deve ser validada pelo seu backend.
const loja = lojas.find(item => item.id === idEscolhidoAutorizado);
if (!loja) throw new Error('Loja indisponível. Atualize a lista de CNPJs.');
const { data: bancos } = await zinix.legalEntities.banks(loja.id);
const { data: marcas } = await zinix.vehicles.brands({ legal_entity_id: loja.id, type: 'car' });
const { data: simulacao } = await zinix.simulations.create(
  { ...payloadValidado, legal_entity_id: loja.id },
  { idempotencyKey: chavePersistidaDestaOperacao },
);
```

Ao trocar de loja, consulte os bancos e o catálogo com o UUID escolhido e envie
esse mesmo UUID no POST. Cada nova operação tem sua própria chave de idempotência;
uma repetição da mesma operação reutiliza a chave e o mesmo corpo.

No exemplo `examples/server/handlers.ts`, `Policies.authorize` deve retornar
`legalEntityIds` com os UUIDs que o usuário pode operar, obtidos de dados confiáveis
no servidor. O handler preserva `payload.legal_entity_id` quando autorizado e
responde 403 caso contrário. `legalEntityId` continua aceito para sessões de uma
única loja, mas não substitui silenciosamente outro CNPJ enviado pelo usuário.
Versões anteriores desse exemplo faziam essa substituição: se você copiou o
handler para sua aplicação, atualize esse trecho também; reinstalar o pacote não
altera arquivos já copiados no seu projeto.

## Métodos

| Método | Operação |
| --- | --- |
| `legalEntities.list()` | CNPJs ativos da credencial |
| `legalEntities.banks(legalEntityId)` | Bancos habilitados da loja |
| `vehicles.brands({ legal_entity_id, type })` | Marcas |
| `vehicles.models({ legal_entity_id, type, brand_code })` | Modelos |
| `vehicles.versions({ legal_entity_id, type, brand_code, model_code, manufacture_year, model_year })` | Versões |
| `simulations.create(payload, { idempotencyKey })` | Uma submissão assíncrona |
| `simulations.get(uuid)` | Estado e resultado persistidos |
| `simulations.wait(uuid, options?)` | Polling GET a cada 20 segundos |
| `usage.get({ from?, to? })` | Consumo e CPFs únicos |
| `billing.get()` | Cota, extras e saldo atual |

`type` é `car` ou `motorcycle`. Datas usam `YYYY-MM-DD`. Valores monetários usam
centavos inteiros. Use códigos e nomes retornados pelo catálogo, não invente IDs.
Todos os métodos HTTP aceitam `{ signal, timeoutMs }` como último argumento.

### Onde obter `vehicle.version_code`

Use `vehicles.versions({ legal_entity_id, type, brand_code, model_code,
manufacture_year, model_year })`, correspondente a `GET /v1/vehicles/versions`.
Cada item retornado contém **`code` e `name`**, não `version_code`:

```ts
const { data: versoes } = await zinix.vehicles.versions(filtros);
// Apresente as opções e aguarde a escolha explícita do usuário.
const escolhida = versoes.find(v => v.code === codigoEscolhidoPeloUsuario);
if (!escolhida) throw new Error('Escolha uma versão do catálogo consultado.');
const camposDaVersao = {
  version_code: escolhida.code,
  version_name: escolhida.name,
}; // Inclua estes campos em payload.vehicle, junto aos demais obrigatórios.
```

Preserve o `code` sem conversão. Não substitua pelo código do modelo, ID do
estoque ou código FIPE/Molicar obtido fora do catálogo da operação.

## Criar, persistir o UUID e acompanhar

```ts
import { randomUUID } from 'node:crypto';
import { Zinix, ZinixPollTimeoutError, type SimulationRequest } from '@zinix/sdk';

const zinix = new Zinix({ apiKey: process.env.ZINIX_API_KEY! });

// Monte com dados autorizados do formulário e códigos reais do catálogo.
async function simular(payload: SimulationRequest) {
  const idempotencyKey = randomUUID();
  // Grave a chave junto à operação em seu banco ANTES da chamada.
  const { data: aceita } = await zinix.simulations.create(payload, { idempotencyKey });
  // Grave aceita.id e aceita.request_id ANTES de iniciar o acompanhamento.
  try {
    return await zinix.simulations.wait(aceita.id);
  } catch (error) {
    if (error instanceof ZinixPollTimeoutError) {
      // Retome depois com simulations.get(error.simulationId).
      // O timeout local não cancela a operação bancária nem implica recusa.
      return { id: error.simulationId, pending: true };
    }
    throw error;
  }
}
```

O payload completo está em [examples/payload.ts](examples/payload.ts), com dados
**fictícios/inválidos para produção**, e é tipado por `SimulationRequest`.
O backend da API é a autoridade para validações de CPF, idade, veículo e plano.

### Idempotência e falhas de rede

O SDK exige a chave de idempotência; não gera uma nova silenciosamente e não
repete POSTs. Em timeout ou perda da resposta, o servidor pode já ter aceitado a
operação. Para recuperá-la, envie **o mesmo payload e a mesma chave**. Nunca gere
outra chave para tentar resolver uma falha de acompanhamento. Chave reutilizada
com outro payload gera HTTP 409. Replay pode retornar status já concluído.

### Polling e consulta posterior

`wait()` espera 20 segundos antes do primeiro GET, respeita o maior intervalo
entre 20s, `Retry-After` e `retry_after_ms`, e encerra em até 3 minutos por padrão.
Aceita `timeoutMs` menor, `intervalMs` maior, `signal` e `onUpdate`.
Somente GET com HTTP 429 é repetido automaticamente dentro dessa janela; outros
erros são entregues ao chamador. O SDK não segue `status_url` externo nem redirects.

`completed`, `partial`, `failed` e `expired` encerram o polling e são devolvidos
normalmente: resultado bancário não é exceção HTTP. Uma consulta posterior com
`get(uuid)` lê o mesmo resultado enquanto disponível, sem criar nova simulação.

`partial` é um resultado final estável, com ofertas válidas e falhas técnicas ou
pendências encerradas por prazo. O arquivamento no painel preserva esse resultado.
O processamento geral pode continuar em `processing` enquanto bancos individuais
já aparecem como `completed` ou `rejected`.

A janela interna padrão é de 180 segundos desde a criação, com uma última leitura
ao encerrar o prazo. O agendamento do worker e a duração dessa leitura podem
postergar a disponibilização do estado final. Se `wait()` lançar
`ZinixPollTimeoutError`, persista `simulationId` e retome `get(uuid)` em segundo
plano a cada 20 segundos. O limite de espera do SDK mantém a operação no servidor.

**Em sites/serverless, não mantenha uma requisição do visitante aberta por três
minutos:** faça um POST curto, persista a associação usuário→UUID e use GETs curtos
no backend. `wait()` é indicado para jobs/processos que suportem essa duração.

### Interpretar ofertas

`status: completed` na simulação significa processamento encerrado, **não**
aprovação de todos os bancos. Leia `results[].status`, `conditions`, `issues`
e `error`. Bancos podem ter ofertas para alguns prazos e falhas para outros.

- Preserve `condition_id` e `down_payment_cents` de cada oferta.
- Nunca agrupe apenas por número de parcelas: uma oferta pode exigir outra entrada.
- `monthly_rate_estimated` indica taxa calculada, não informada pelo banco.
- `monthly_rate` é **percentual ao mês (% a.m.)**: `1.79` significa **1,79% a.m.**,
  não uma fração decimal. Para cálculos no formato decimal, use
  `condition.monthly_rate / 100` (`0.0179`). Não é taxa anual nem CET; a unidade
  permanece a mesma quando `monthly_rate_estimated` é `true`.
- Não invente parcelas nem anuncie aprovação quando `conditions` estiver vazio.
- `partial` pode conter ofertas válidas; mostre também as pendências/falhas.

O código `customer_phone_incomplete` em `results[].issues` identifica um celular
incompleto no cadastro do comprador. O C6 exige DDD e número de celular de nove
dígitos. Confira `applicant.phone` com o comprador e envie uma nova simulação
com outra `Idempotency-Key` após a correção. A condição fica como `failed` e as
ofertas válidas dos demais bancos continuam disponíveis. Quando todos os bancos
falham, `error.code: bank_results_failed` orienta a leitura de `results[].issues`.

### CET, retorno e proteção financeira (opcional, SDK 0.2.0)

O formato padrão de `get(uuid)` e `wait(uuid)` permanece inalterado. Para receber
os campos adicionais em cada `results[].conditions[].financial_details`:

```ts
const { data: resultado } = await zinix.simulations.get(uuid, {
  include: 'financial_details',
});
// Em um job, a mesma opção acompanha todas as consultas do polling:
const final = await zinix.simulations.wait(uuid, { include: 'financial_details' });
```

Isso corresponde a `GET /simulations/{uuid}?include=financial_details`. Não cria
uma simulação nem consome outro crédito. Os limites normais de GET continuam valendo.

Os juros anuais (`interest_annually`), CET mensal/anual (`cet_monthly`,
`cet_annually`) e percentual de retorno (`credit_condition_return_percentage`)
são números em percentual: `2.23` significa `2,23%`. O identificador
`credit_condition_return` é uma string de referência/nível do banco (por exemplo,
`"R3"` ou `"3"`), não um percentual presumido.
`include_financial_protection_insurance` informa somente se há proteção financeira
incluída; não informa o prêmio nem discrimina tarifas ou outros produtos.

Campos não informados, inválidos ou não capturados em resultados anteriores à
implantação ficam `null`, sem estimar CET ou transformar ausência em zero/false.
`0` e `false` explícitos são valores válidos. Não reenvie uma análise só para obter
esses campos históricos. A resposta ampliada tem ETag próprio; não reutilize o
cache da consulta padrão para ela.

### Créditos

Use `billing_charge` da criação para identificar o débito daquela operação e
`billing.get()` para o saldo atual. Não some recargas novamente ao saldo retornado.
A regra é CPF único por competência, não uma cobrança por GET/polling. HTTP 402
deve ser tratado mesmo depois de uma consulta de saldo positiva, pois há concorrência.

## Erros

```ts
import { ZinixApiError } from '@zinix/sdk';

try {
  await zinix.billing.get();
} catch (error) {
  if (error instanceof ZinixApiError) {
    // Mensagem e referência para suporte; nunca registre chave ou payload pessoal.
    console.error(error.status, error.code, error.message, error.requestId);
  } else {
    throw error;
  }
}
```

Também são exportados `ZinixValidationError`, `ZinixNetworkError`,
`ZinixTimeoutError`, `ZinixAbortError`, `ZinixProtocolError` e
`ZinixPollTimeoutError`. O SDK não registra logs e não inclui respostas HTML,
headers de autorização ou causas de transporte nos erros.

## Next.js e React/Vite

Veja [examples/README.md](examples/README.md). O SDK é independente do framework;
aplicações estáticas React/Vite precisam de um backend para guardar a credencial.

- Next.js: use o SDK em Route Handlers ou serviços exclusivamente server-side.
- React/Vite: o navegador chama seu backend, e esse backend utiliza o SDK.
- Nunca use `NEXT_PUBLIC_ZINIX_API_KEY` ou `VITE_ZINIX_API_KEY`.
- Antes de publicar um formulário público: validação, antiabuso, limites, consentimento
  e autorização por operação. O UUID sozinho não comprova que o visitante é dono dela.

## Desenvolvimento e publicação

```sh
npm ci
npm run check
npm test
npm pack --dry-run
```

Testes são offline, com provedor HTTP simulado, sem leads reais ou débitos. CI
preparada para Node 22 e 24. O pacote contém `dist`, `src` (para depuração), README e licença.
Não inclua banco de dados, `.env`, tokens, cadastros ou código privado do SaaS.
O contrato público foi conferido com o Swagger e o controlador `/v1` existentes.
As particularidades do backend (replay terminal, campos opcionais) estão tipadas.

Contribuições podem ser enviadas por pull request neste repositório.
O escopo npm `@zinix` precisa estar sob seu controle antes de `npm publish`.

Referências: [API Zinix](https://zinix.com.br/api/),
[fetch no Node.js](https://nodejs.org/api/globals.html#fetch),
[Route Handlers Next.js](https://nextjs.org/docs/app/getting-started/route-handlers).

### Preferências comerciais por banco e loja

Use o UUID da loja e o código do banco. Consulte as opções disponíveis com
`zinix.banks.configurationSchema('safra')`. As preferências passam a valer nas
próximas simulações daquele banco.

```ts
await zinix.legalEntities.saveBank(legalEntityId, 'safra', {
  configuration: {
    retorno_nivel: 'R5',
    quota_preference: 'min',
    include_financial_protection_insurance: true,
    include_asset_insurance: false,
    include_capitalization_bond: false,
  },
});
```

Os campos de produtos aceitam booleanos. A preferência de parcela aceita
`min` ou `max`. Em uma integração já ativa, gravar somente preferências
comerciais preserva as credenciais. Para voltar a usar o padrão da loja,
envie `clear_configuration_fields: ['include_asset_insurance']`, por exemplo.
