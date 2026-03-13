import type { OpportunitySpecialistInput } from './murilo-agent';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class HelenaAgent extends SpecialistAgent<OpportunitySpecialistInput> {
  readonly version = '0.2.0';
  readonly profile = agentRegistry.helena;
  protected readonly specialty = 'relatorio_de_oportunidade';

  protected buildSummary(input: OpportunitySpecialistInput) {
    const analystNotes = input.analystNotes?.trim();
    return {
      summary: `Helena consolidou o relatorio executivo da oportunidade para ${input.storeUrl}${analystNotes ? ' incorporando notas do analista' : ''}, com sintese pronta para IA reforcar executiveSummary e handoffSummary no ponto de consolidacao.`,
      nextAction: 'Entregar o sumario executivo e o handoff para Rafael finalizar a recomendacao.',
      confidenceScore: analystNotes ? 88 : 83,
      strengths: ['Consolidacao executiva pronta para decisao', 'Relatorio preparado para handoff operacional'],
      risks: ['A sintese depende da qualidade dos sinais vindos dos outros especialistas.'],
      handoffNotes: ['Transformar o relatorio em briefing operacional claro para o time do Caio.']
    };
  }
}
