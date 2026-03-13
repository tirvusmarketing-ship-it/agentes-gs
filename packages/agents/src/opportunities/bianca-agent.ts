import type { OpportunitySpecialistInput } from './murilo-agent';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class BiancaAgent extends SpecialistAgent<OpportunitySpecialistInput> {
  readonly version = '0.1.0';
  readonly profile = agentRegistry.bianca;
  protected readonly specialty = 'analise_de_produto';

  protected buildSummary(input: OpportunitySpecialistInput) {
    const hints = input.productHints?.length ?? 0;
    const observed = input.observedProducts?.length ?? 0;
    return {
      summary: `Bianca analisou os produtos provaveis de ${input.storeUrl}, cruzando ${hints} hint(s) com ${observed} produto(s) observado(s) no nicho ${input.niche}.`,
      nextAction: 'Gerar shortlist de produtos e produto campeao para consolidacao final.',
      confidenceScore: Math.min(94, 74 + hints * 4 + observed * 3),
      strengths: [
        'Priorizacao de produto campeao com sinais comerciais',
        'Compatibilizacao entre hints manuais e produtos observados'
      ],
      risks: ['Detectar produto apenas por sinais externos pode omitir bundles e variantes relevantes.'],
      handoffNotes: ['Levar primaryProduct e ranking para orientar setup inicial e vitrine da loja.']
    };
  }
}
