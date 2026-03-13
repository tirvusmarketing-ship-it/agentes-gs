import type { AgentReasoningService } from '@gsgroup/ai';
import type {
  OpportunityAdAnalysis,
  OpportunityExecutiveReport,
  OpportunityMiningRequest,
  OpportunityProductAssessment,
  OpportunityTrafficAssessment
} from '@gsgroup/schemas';
import {
  SeededAdSignalProvider,
  SeededProductSignalProvider,
  SeededTrafficSignalProvider,
  type AdSignalProvider,
  type ProductSignalProvider,
  type TrafficSignalProvider
} from '../providers/opportunity-signal-providers';
import type {
  HelenaExecutiveSummaryAIPayload,
  HelenaExecutiveSummaryPromptInput,
} from '../services/agent-prompt-registry';

const HELENA_EXECUTIVE_PROMPT_KEY = 'helena.executive_summary';

export interface OpportunityValidationOutput {
  normalizedStoreUrl: string;
  niche: string;
  market: string;
  sourceSignals: string[];
  confidenceScore: number;
  thresholdPassed: boolean;
}

export interface RafaelAuditLogPayload {
  action: string;
  metadata: Record<string, unknown>;
}

export interface RafaelTools {
  validateTarget(input: OpportunityMiningRequest): Promise<OpportunityValidationOutput>;
  analyzeAdLibrarySignals(input: OpportunityMiningRequest): Promise<OpportunityAdAnalysis>;
  estimateStoreTraffic(input: OpportunityMiningRequest): Promise<OpportunityTrafficAssessment>;
  detectStoreProducts(input: OpportunityMiningRequest): Promise<OpportunityProductAssessment>;
  consolidateExecutiveReport(args: {
    input: OpportunityMiningRequest;
    adAnalysis: OpportunityAdAnalysis;
    traffic: OpportunityTrafficAssessment;
    products: OpportunityProductAssessment;
  }): Promise<OpportunityExecutiveReport>;
  createAuditLog(payload: RafaelAuditLogPayload): Promise<RafaelAuditLogPayload>;
}

const normalizeStoreUrl = (url: string): string => {
  const parsed = new URL(url);
  return parsed.origin;
};

const clampScore = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

const computeEvidenceCoverage = (args: {
  input: OpportunityMiningRequest;
  adAnalysis: OpportunityAdAnalysis;
  traffic: OpportunityTrafficAssessment;
  products: OpportunityProductAssessment;
}): { evidenceCoverage: number; missingSignals: string[] } => {
  const missingSignals = new Set<string>();

  if ((args.input.adLibraryLinks?.length ?? 0) === 0 && args.adAnalysis.missingSignals.length > 0) {
    missingSignals.add('ad_library_links');
  }

  if (!args.input.estimatedTrafficHint && args.traffic.sourceType === 'modeled') {
    missingSignals.add('traffic_hint_externo');
  }

  if ((args.input.observedProducts?.length ?? 0) === 0 && (args.input.productHints?.length ?? 0) === 0) {
    missingSignals.add('observed_products');
  }

  const adCoverage = Math.min(35, 12 + args.adAnalysis.evidenceConfidence * 0.23);
  const trafficCoverage = Math.min(
    30,
    args.input.estimatedTrafficHint ? 30 : 10 + args.traffic.evidenceConfidence * 0.2,
  );
  const productCoverage = Math.min(
    35,
    14 + args.products.evidenceConfidence * 0.21 + args.products.observedProducts.length * 1.1,
  );

  return {
    evidenceCoverage: clampScore(adCoverage + trafficCoverage + productCoverage),
    missingSignals: Array.from(missingSignals)
  };
};

const detectHighRisk = (risks: string[]): boolean =>
  risks.some((risk) =>
    ['compliance', 'regulatorio', 'risco alto', 'sinal insuficiente', 'politica'].some((term) =>
      risk.toLowerCase().includes(term),
    ),
  );

interface ProviderBackedRafaelToolsDependencies {
  adSignalProvider?: AdSignalProvider;
  trafficSignalProvider?: TrafficSignalProvider;
  productSignalProvider?: ProductSignalProvider;
}

export class ProviderBackedRafaelTools implements RafaelTools {
  protected readonly adSignalProvider: AdSignalProvider;
  protected readonly trafficSignalProvider: TrafficSignalProvider;
  protected readonly productSignalProvider: ProductSignalProvider;

  constructor(dependencies: ProviderBackedRafaelToolsDependencies = {}) {
    this.adSignalProvider = dependencies.adSignalProvider ?? new SeededAdSignalProvider();
    this.trafficSignalProvider =
      dependencies.trafficSignalProvider ?? new SeededTrafficSignalProvider();
    this.productSignalProvider =
      dependencies.productSignalProvider ?? new SeededProductSignalProvider();
  }

  async validateTarget(input: OpportunityMiningRequest): Promise<OpportunityValidationOutput> {
    const normalizedStoreUrl = normalizeStoreUrl(input.storeUrl);
    const sourceSignals = [
      (input.adLibraryLinks?.length ?? 0) > 0 ? 'ad_library_links' : 'no_ad_library_links',
      (input.observedProducts?.length ?? 0) > 0 ? 'observed_products' : 'no_observed_products',
      input.estimatedTrafficHint ? 'estimated_traffic_hint' : 'no_traffic_hint',
      (input.manualSignals?.length ?? 0) > 0 ? 'manual_signals' : 'no_manual_signals'
    ];

    const confidenceScore = clampScore(
      input.confidenceOverride ??
        56 +
          (input.adLibraryLinks?.length ?? 0) * 7 +
          (input.observedProducts?.length ?? 0) * 3 +
          (input.productHints?.length ?? 0) * 2 +
          (input.manualSignals?.length ?? 0) * 2 +
          (input.estimatedTrafficHint ? 12 : 0),
    );

    return {
      normalizedStoreUrl,
      niche: input.niche,
      market: input.market,
      sourceSignals,
      confidenceScore,
      thresholdPassed: confidenceScore >= 65
    };
  }

  async analyzeAdLibrarySignals(input: OpportunityMiningRequest): Promise<OpportunityAdAnalysis> {
    return this.adSignalProvider.collect(input);
  }

  async estimateStoreTraffic(input: OpportunityMiningRequest): Promise<OpportunityTrafficAssessment> {
    return this.trafficSignalProvider.collect(input);
  }

  async detectStoreProducts(input: OpportunityMiningRequest): Promise<OpportunityProductAssessment> {
    return this.productSignalProvider.collect(input);
  }

  async consolidateExecutiveReport(args: {
    input: OpportunityMiningRequest;
    adAnalysis: OpportunityAdAnalysis;
    traffic: OpportunityTrafficAssessment;
    products: OpportunityProductAssessment;
  }): Promise<OpportunityExecutiveReport> {
    const leadProduct = args.products.rankedProducts[0] ?? {
      title: args.products.primaryProduct,
      score: args.products.confidenceScore,
      salesLikelihoodScore: args.products.confidenceScore,
      rationale: args.products.rationale,
      commercialSignals: ['Sinal inferido pelo produto principal.'],
      matchedHints: [],
      evidenceConfidence: args.products.evidenceConfidence
    };

    const { evidenceCoverage, missingSignals } = computeEvidenceCoverage(args);

    const opportunityScore = clampScore(
      args.adAnalysis.scaleEvidenceScore * 0.24 +
        args.adAnalysis.evidenceConfidence * 0.16 +
        args.traffic.confidenceScore * 0.2 +
        args.products.confidenceScore * 0.14 +
        leadProduct.salesLikelihoodScore * 0.16 +
        evidenceCoverage * 0.1,
    );

    const confidenceScore = clampScore(
      args.input.confidenceOverride ??
        (args.adAnalysis.evidenceConfidence * 0.34 +
          args.traffic.evidenceConfidence * 0.24 +
          args.products.evidenceConfidence * 0.28 +
          evidenceCoverage * 0.14),
    );

    const recommendation =
      opportunityScore >= 82 && confidenceScore >= 80 && evidenceCoverage >= 74
        ? 'approve_for_creation'
        : opportunityScore >= 66 && confidenceScore >= 64
          ? 'review_manually'
          : 'reject';

    const strengths = [
      `${args.adAnalysis.activeAdsEstimate} anuncios ativos estimados com intensidade ${args.adAnalysis.advertisingIntensity}.`,
      `Trafego estimado em ${args.traffic.monthlyTrafficEstimate.toLocaleString('pt-BR')} visitas/mensais via ${args.traffic.sourceType}.`,
      `Produto principal identificado: ${args.products.primaryProduct} com chance comercial ${leadProduct.salesLikelihoodScore}/100.`
    ];

    const risks = [
      missingSignals.length > 0
        ? `Sinais ausentes: ${missingSignals.join(', ')}.`
        : 'Cobertura de sinais suficiente para decisao operacional.',
      args.traffic.thresholdPassed
        ? 'Trafego ainda e uma inferencia; deve ser tratado com disciplina de risco.'
        : 'Threshold de trafego nao foi plenamente atendido.'
    ];

    const highRisk = detectHighRisk(risks);

    return {
      analyzedStore: args.traffic.analyzedStore,
      niche: args.input.niche,
      market: args.input.market,
      trafficEstimate: args.traffic.monthlyTrafficEstimate,
      trafficBand: args.traffic.trafficBand,
      adSignals: args.adAnalysis.signals,
      detectedProducts: args.products.detectedProducts,
      primaryProduct: args.products.primaryProduct,
      opportunityScore,
      recommendation,
      strengths,
      risks,
      nextAction:
        recommendation === 'approve_for_creation'
          ? 'Abrir handoff para o time de criacao com briefing operacional orientado pela oportunidade.'
          : recommendation === 'review_manually'
            ? 'Solicitar revisao humana para complementar sinais antes de abrir criacao.'
            : 'Bloquear handoff automatico e registrar a oportunidade como referencia analitica.',
      executiveSummary: `Loja analisada em ${args.input.market} com score ${opportunityScore}/100, confianca ${confidenceScore}/100 e coverage ${evidenceCoverage}/100. Produto principal: ${args.products.primaryProduct}.`,
      handoffSummary: `Criar loja orientada por ${args.products.primaryProduct}, usando ${args.input.storeUrl} como referencia publica, priorizando angulos ${args.adAnalysis.creativeAngles.slice(0, 2).join(' e ')} e trafego ${args.traffic.trafficBand}.`,
      evidenceCoverage,
      missingSignals,
      confidenceScore,
      escalationRequired: highRisk || confidenceScore < 62,
      humanReviewRequired: recommendation !== 'approve_for_creation' || evidenceCoverage < 70
    };
  }

  async createAuditLog(payload: RafaelAuditLogPayload): Promise<RafaelAuditLogPayload> {
    return payload;
  }
}

interface AIBackedRafaelToolsDependencies extends ProviderBackedRafaelToolsDependencies {
  reasoningService?: AgentReasoningService;
}

export class AIBackedRafaelTools extends ProviderBackedRafaelTools {
  private readonly reasoningService: AgentReasoningService | undefined;

  constructor(dependencies: AIBackedRafaelToolsDependencies = {}) {
    super(dependencies);
    this.reasoningService = dependencies.reasoningService;
  }

  async consolidateExecutiveReport(args: {
    input: OpportunityMiningRequest;
    adAnalysis: OpportunityAdAnalysis;
    traffic: OpportunityTrafficAssessment;
    products: OpportunityProductAssessment;
  }): Promise<OpportunityExecutiveReport> {
    const baselineReport = await super.consolidateExecutiveReport(args);
    if (!this.reasoningService?.isEnabled(HELENA_EXECUTIVE_PROMPT_KEY)) {
      return baselineReport;
    }

    const reasoningAttempt = await this.reasoningService.tryRunPrompt<
      HelenaExecutiveSummaryPromptInput,
      HelenaExecutiveSummaryAIPayload
    >({
      promptKey: HELENA_EXECUTIVE_PROMPT_KEY,
      input: {
        input: args.input,
        adAnalysis: args.adAnalysis,
        traffic: args.traffic,
        products: args.products,
        baselineReport
      }
    });
    const aiRecord = this.reasoningService.buildRecord(
      HELENA_EXECUTIVE_PROMPT_KEY,
      reasoningAttempt,
      {
        fallbackUsed: reasoningAttempt.status !== 'completed'
      },
    );

    if (reasoningAttempt.status !== 'completed') {
      return {
        ...baselineReport,
        ai: {
          helena: aiRecord
        }
      } as OpportunityExecutiveReport & {
        ai: Record<string, unknown>;
      };
    }

    return {
      ...baselineReport,
      executiveSummary: reasoningAttempt.output.executiveSummary,
      handoffSummary: reasoningAttempt.output.handoffSummary,
      nextAction: reasoningAttempt.output.nextAction,
      strengths: reasoningAttempt.output.strengths,
      risks: reasoningAttempt.output.risks,
      rationaleSummary: reasoningAttempt.output.rationaleSummary,
      qualityScore: reasoningAttempt.output.qualityScore,
      ai: {
        helena: aiRecord
      }
    } as OpportunityExecutiveReport & {
      rationaleSummary: string;
      qualityScore: number;
      ai: Record<string, unknown>;
    };
  }
}

export class SeededRafaelTools extends ProviderBackedRafaelTools {}

export class MockRafaelTools extends SeededRafaelTools {}
