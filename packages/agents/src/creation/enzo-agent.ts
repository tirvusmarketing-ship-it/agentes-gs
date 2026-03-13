import type { CaioRequest } from '@gsgroup/schemas';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class EnzoAgent extends SpecialistAgent<CaioRequest> {
  readonly version = '0.2.0';
  readonly profile = agentRegistry.enzo;
  protected readonly specialty = 'criacao_estrutural_de_loja';

  protected buildSummary(input: CaioRequest) {
    return {
      summary: `Enzo assumiu a criacao estrutural da loja ${input.brandName}, preparou o bootstrap inicial e deixou a base pronta para os especialistas seguintes no modo ${input.mode}.`,
      nextAction: 'Entregar contexto validado da loja Shopify para setup operacional, catalogo, visual e QA sob supervisao do Caio.',
      confidenceScore: input.opportunityHandoff ? 90 : 82,
      strengths: ['Contexto da loja Shopify validado antes da execucao operacional'],
      risks: ['Dependencia de configuracao correta da credencial Shopify do ambiente.'],
      handoffNotes: input.opportunityHandoff
        ? ['Consumiu briefing de oportunidade vindo do Rafael para orientar bootstrap inicial.']
        : ['Bootstrap criado a partir do pedido direto de criacao.']
    };
  }
}
