import type { CaioRequest } from '@gsgroup/schemas';
import { HierarchicalAgent, type AgentExecutionContext, type AgentResult } from '../base-agent';
import type { CaioExecutionOutput } from './types';
import { agentRegistry } from '../registry';

export class CaioAgent extends HierarchicalAgent<CaioRequest, CaioExecutionOutput> {
  readonly version = '0.2.0';
  readonly profile = agentRegistry.caio;

  async execute(
    input: CaioRequest,
    context: AgentExecutionContext,
  ): Promise<AgentResult<CaioExecutionOutput>> {
    const logger = context.logger.child({
      agent: this.name,
      runId: context.runId,
      mode: input.mode
    });

    logger.info('Caio execution started', {
      projectName: input.projectName,
      brandName: input.brandName
    });

    const cloneSourceType =
      input.mode === 'clone_internal_store'
        ? 'internal_store'
        : input.mode === 'external_reference_blueprint'
          ? 'external_reference'
          : input.mode === 'setup_and_clone'
            ? input.sourceStoreId
              ? 'internal_store'
              : 'external_reference'
            : 'none';

    const shouldPrepareProducts =
      input.cloneType === 'visual_and_products' || input.cloneType === 'products_only';
    const shouldGenerateVisualBlueprint =
      input.cloneType === 'public_visual_only' || input.cloneType === 'visual_and_products';
    const consumedOpportunityHandoff = Boolean(input.opportunityHandoff);
    const managerConfidenceScore = consumedOpportunityHandoff ? 90 : 78;

    logger.info('Caio execution completed', {
      cloneSourceType,
      shouldPrepareProducts,
      shouldGenerateVisualBlueprint,
      consumedOpportunityHandoff
    });

    return {
      status: 'completed',
      output: {
        mode: input.mode,
        goal: 'Gerenciar o time de criacao, delegar a execucao para Enzo e especialistas e consolidar a entrega para revisao humana.',
        stepPlan: [
          'validate_input',
          'create_or_prepare_project',
          'create_store_draft',
          'apply_operational_preset',
          'prepare_products_import',
          'generate_visual_blueprint',
          'apply_visual_theme',
          'finalize_ready_for_review'
        ],
        stepAssignments: {
          validate_input: 'enzo',
          create_or_prepare_project: 'enzo',
          create_store_draft: 'enzo',
          apply_operational_preset: 'livia',
          prepare_products_import: 'diego',
          generate_visual_blueprint: 'nina',
          apply_visual_theme: 'nina',
          finalize_ready_for_review: 'bruna'
        },
        managerConfidenceScore,
        qualityGate: {
          humanReviewRequired: true,
          escalationRequired: false
        },
        executionHints: {
          cloneSourceType,
          shouldPrepareProducts,
          shouldGenerateVisualBlueprint,
          consumedOpportunityHandoff
        },
        nextState: 'ready_for_review'
      }
    };
  }
}
