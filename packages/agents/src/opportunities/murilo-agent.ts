import type { OpportunityMiningRequest } from '@gsgroup/schemas';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export type OpportunitySpecialistInput = OpportunityMiningRequest;

export class MuriloAgent extends SpecialistAgent<OpportunitySpecialistInput> {
  readonly version = '0.1.0';
  readonly profile = agentRegistry.murilo;
  protected readonly specialty = 'biblioteca_de_anuncios';

  protected buildSummary(input: OpportunitySpecialistInput) {
    const adLinksCount = input.adLibraryLinks?.length ?? 0;
    const manualSignalsCount =
      input.manualSignals?.filter((signal) => signal.signalType === 'ad').length ?? 0;

    return {
      summary: `Murilo analisou sinais da biblioteca de anuncios para ${input.storeUrl}, com ${adLinksCount} link(s) de biblioteca e ${manualSignalsCount} sinal(is) manual(is) de anuncio.`,
      nextAction: 'Entregar sinais de criativos, geografias e padroes recorrentes para Rafael e Helena.',
      confidenceScore: Math.min(92, 72 + adLinksCount * 6 + manualSignalsCount * 4),
      strengths: [
        'Sinais comparativos de criativos observados',
        'Leitura inicial de intensidade publicitaria',
        'Mapeamento de recorrencia e geografias com evidencias estruturadas'
      ],
      risks: [
        'A biblioteca de anuncios fornece evidencia parcial, nao volume real de compra.',
        adLinksCount === 0 ? 'Nenhum link explicito de ad library foi informado.' : 'A leitura depende da qualidade dos links observados.'
      ],
      handoffNotes: ['Priorizar angulos criativos com repeticao e prova visual forte.']
    };
  }
}
