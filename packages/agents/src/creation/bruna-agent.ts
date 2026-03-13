import type { CaioRequest } from '@gsgroup/schemas';
import { SpecialistAgent } from '../specialist-agent';
import { agentRegistry } from '../registry';

export class BrunaAgent extends SpecialistAgent<CaioRequest> {
  readonly version = '0.3.0';
  readonly profile = agentRegistry.bruna;
  protected readonly specialty = 'qa_e_prontidao';

  protected buildSummary(input: CaioRequest) {
    return {
      summary: `Bruna executou QA operacional e visual da missao ${input.projectName}, avaliando estrutura real, consumo do visualBlueprint e coerencia da aplicacao no tema Shopify.`,
      nextAction: 'Marcar entrega com gate final de waiting_review, visual_pending ou correction_required.',
      confidenceScore: 90,
      qualityScore: 91,
      strengths: ['Checklist final agora reflete artefatos estruturais e a camada visual aplicada no tema'],
      risks: ['Pendencias de asset, gaps do tema ou erros tecnicos de mutation ainda podem exigir ajuste antes da aprovacao.'],
      handoffNotes: ['Levar quality score, gate final, visual quality score e pending visual actions para dashboard e revisao.']
    };
  }
}
