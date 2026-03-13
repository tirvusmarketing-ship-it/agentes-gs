import type { CaioRequest } from '@gsgroup/schemas';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class DiegoAgent extends SpecialistAgent<CaioRequest> {
  readonly version = '0.2.0';
  readonly profile = agentRegistry.diego;
  protected readonly specialty = 'catalogo_e_produtos';

  protected buildSummary(input: CaioRequest) {
    return {
      summary: `Diego estruturou o catalogo inicial e sincronizou produtos reais na Shopify para cloneType ${input.cloneType}.`,
      nextAction: 'Entregar catalogo sincronizado para blueprint visual e QA operacional.',
      confidenceScore: input.opportunityHandoff ? 91 : 81,
      qualityScore: 85,
      strengths: ['Produto principal e catalogo inicial deixam de existir so no banco interno'],
      risks: ['Produtos com shape de variantes fora do padrao seguro ainda podem exigir acao manual.']
    };
  }
}
