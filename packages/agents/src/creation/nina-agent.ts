import type { CaioRequest } from '@gsgroup/schemas';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class NinaAgent extends SpecialistAgent<CaioRequest> {
  readonly version = '0.4.0';
  readonly profile = agentRegistry.nina;
  protected readonly specialty = 'blueprint_visual';

  protected buildSummary(_input: CaioRequest) {
    return {
      summary: `Nina estruturou o blueprint visual, enriqueceu briefs e planejamento de assets com IA e aplica tokens e equivalencias seguras diretamente no tema Shopify quando houver suporte nativo.`,
      nextAction: 'Persistir aplicacao visual, plano de assets, pendencias e encaminhar a Bruna para QA visual.',
      confidenceScore: 88,
      qualityScore: 86,
      strengths: [
        'Aplicacao visual real ficou isolada em adapter seguro e idempotente',
        'Asset intelligence formaliza clone mode, ownership e politicas de criativo'
      ],
      risks: ['Assets hero, beneficios e prova social ainda dependem de suporte nativo do tema ou criativos dedicados']
    };
  }
}
