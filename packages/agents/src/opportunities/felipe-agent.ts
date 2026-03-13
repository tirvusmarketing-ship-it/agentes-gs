import type { OpportunitySpecialistInput } from './murilo-agent';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class FelipeAgent extends SpecialistAgent<OpportunitySpecialistInput> {
  readonly version = '0.1.0';
  readonly profile = agentRegistry.felipe;
  protected readonly specialty = 'trafego_de_loja';

  protected buildSummary(input: OpportunitySpecialistInput) {
    const usedHint = typeof input.estimatedTrafficHint === 'number';
    return {
      summary: `Felipe estimou o trafego potencial da loja ${input.storeUrl} para o mercado ${input.market}${usedHint ? ' com apoio de hint manual de trafego' : ' usando inferencia modelada'}.`,
      nextAction: 'Cruzar volume estimado de visitas com sinais de produto e anuncios.',
      confidenceScore: usedHint ? 82 : 71,
      strengths: ['Estimativa comparativa de banda de trafego', 'Separacao entre trafego modelado e hint manual'],
      risks: [
        usedHint ? 'Hint manual precisa ser validado no contexto da oportunidade.' : 'A fonte ainda e modelada, sem analytics proprietario.'
      ],
      handoffNotes: ['Usar a banda de trafego como filtro de priorizacao, nao como verdade absoluta.']
    };
  }
}
