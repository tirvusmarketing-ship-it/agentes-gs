import type {
  ManualSignal,
  OpportunityAdAnalysis,
  OpportunityAdSignal,
  OpportunityMiningRequest,
  OpportunityProductAssessment,
  OpportunityProductCandidate,
  OpportunityTrafficAssessment
} from '@gsgroup/schemas';

const normalizeStoreUrl = (url: string): string => {
  const parsed = new URL(url);
  return parsed.origin;
};

const clampScore = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

const toTrafficBand = (trafficEstimate: number): 'low' | 'medium' | 'high' => {
  if (trafficEstimate >= 95000) {
    return 'high';
  }

  if (trafficEstimate >= 28000) {
    return 'medium';
  }

  return 'low';
};

const pickManualSignals = (
  input: OpportunityMiningRequest,
  signalType: ManualSignal['signalType'],
): ManualSignal[] => (input.manualSignals ?? []).filter((signal) => signal.signalType === signalType);

const averageConfidence = (signals: ManualSignal[]): number | null => {
  const values = signals
    .map((signal) => signal.confidence)
    .filter((confidence): confidence is number => typeof confidence === 'number');

  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const defaultCreativeAngles = (niche: string): string[] => [
  `${niche} com prova visual`,
  `Problema e solucao em ${niche}`,
  `Oferta direta com CTA claro`
];

const buildProductTitle = (input: OpportunityMiningRequest, index: number): string => {
  const observed = input.observedProducts?.[index];
  if (observed) {
    return observed;
  }

  const hinted = input.productHints?.[index];
  if (hinted) {
    return hinted;
  }

  const suffix =
    index === 0 ? 'premium' : index === 1 ? 'kit intensivo' : index === 2 ? 'best seller' : `colecao ${index + 1}`;

  return `${input.niche} ${suffix}`;
};

const buildSignal = (
  headline: string,
  evidenceType: OpportunityAdSignal['evidenceType'],
  intensity: OpportunityAdSignal['intensity'],
  source: string,
  evidenceScore: number,
  creativeNotes: string[],
  geography?: string,
  recurringPattern?: string,
): OpportunityAdSignal => ({
  headline,
  evidenceType,
  intensity,
  source,
  evidenceScore,
  creativeNotes,
  ...(geography ? { geography } : {}),
  ...(recurringPattern ? { recurringPattern } : {})
});

export interface AdSignalProvider {
  collect(input: OpportunityMiningRequest): Promise<OpportunityAdAnalysis>;
}

export interface TrafficSignalProvider {
  collect(input: OpportunityMiningRequest): Promise<OpportunityTrafficAssessment>;
}

export interface ProductSignalProvider {
  collect(input: OpportunityMiningRequest): Promise<OpportunityProductAssessment>;
}

export class SeededAdSignalProvider implements AdSignalProvider {
  async collect(input: OpportunityMiningRequest): Promise<OpportunityAdAnalysis> {
    const manualAdSignals = pickManualSignals(input, 'ad');
    const linksCount = input.adLibraryLinks?.length ?? 0;
    const manualConfidence = averageConfidence(manualAdSignals);
    const provider =
      linksCount > 0 && manualAdSignals.length > 0
        ? 'manual_enriched'
        : manualAdSignals.length > 0
          ? 'manual_enriched'
          : 'seeded_heuristic';

    const creativeAngles = [
      ...defaultCreativeAngles(input.niche),
      ...manualAdSignals.map((signal) => signal.note)
    ].slice(0, 8);

    const recurrencePatterns = [
      'UGC com prova visual e CTA direto',
      'Oferta em kit com ancora de preco',
      ...manualAdSignals.map((signal) => signal.note)
    ].slice(0, 6);

    const regions = Array.from(
      new Set([input.market, linksCount > 0 ? 'Global' : input.market]),
    ).slice(0, 6);

    const observedAdCount = Math.max(3, linksCount * 6 + manualAdSignals.length * 2 + 4);
    const activeAdsEstimate = Math.max(observedAdCount, observedAdCount + linksCount * 2);
    const scaleEvidenceScore = clampScore(62 + linksCount * 11 + manualAdSignals.length * 4);
    const evidenceConfidence = clampScore(
      manualConfidence ?? 58 + linksCount * 12 + manualAdSignals.length * 6,
    );
    const evidenceScore = clampScore((scaleEvidenceScore * 0.6 + evidenceConfidence * 0.4));
    const missingSignals =
      linksCount === 0 && manualAdSignals.length === 0
        ? ['links_da_biblioteca_de_anuncios', 'sinais_manuais_de_anuncios']
        : linksCount === 0
          ? ['links_da_biblioteca_de_anuncios']
          : [];

    const source = input.adLibraryLinks?.[0] ?? normalizeStoreUrl(input.storeUrl);
    const signals: OpportunityAdSignal[] = [
      buildSignal(
        `Criativos de ${input.niche} com prova visual e CTA direto`,
        'creative',
        linksCount > 0 ? 'high' : 'medium',
        source,
        clampScore(evidenceScore + 4),
        ['Antes e depois', creativeAngles[0] ?? 'Prova de uso'],
        input.market,
        recurrencePatterns[0]
      ),
      buildSignal(
        'Padrao recorrente de oferta e ancoragem de valor',
        'offer',
        manualAdSignals.length > 0 ? 'high' : 'medium',
        source,
        clampScore(scaleEvidenceScore),
        ['Bundle de 2 a 3 unidades', 'Oferta com urgencia'],
        input.market,
        recurrencePatterns[1]
      ),
      buildSignal(
        'Sinal de escala pela recorrencia criativa',
        'scale',
        observedAdCount >= 12 ? 'high' : 'medium',
        source,
        clampScore(scaleEvidenceScore),
        creativeAngles.slice(0, 3),
        input.market,
        recurrencePatterns[2]
      )
    ];

    return {
      provider,
      advertisingIntensity: observedAdCount >= 14 ? 'high' : observedAdCount >= 8 ? 'medium' : 'low',
      observedAdCount,
      activeAdsEstimate,
      creativeAngles,
      regions,
      recurrencePatterns,
      creativesObserved: creativeAngles,
      scaleEvidenceScore,
      evidenceScore,
      evidenceConfidence,
      confidenceScore: evidenceConfidence,
      missingSignals,
      signals
    };
  }
}

export class SeededTrafficSignalProvider implements TrafficSignalProvider {
  async collect(input: OpportunityMiningRequest): Promise<OpportunityTrafficAssessment> {
    const manualTrafficSignals = pickManualSignals(input, 'traffic');
    const manualConfidence = averageConfidence(manualTrafficSignals);
    const baseEstimate =
      input.storeUrl.length * 91 +
      input.niche.length * 31 +
      input.market.length * 27 +
      (input.adLibraryLinks?.length ?? 0) * 2400 +
      (input.productHints?.length ?? 0) * 650;

    const monthlyTrafficEstimate = input.estimatedTrafficHint
      ? input.estimatedTrafficHint
      : Math.max(4200, Math.min(240000, baseEstimate * 22 + manualTrafficSignals.length * 4800));
    const trafficBand = toTrafficBand(monthlyTrafficEstimate);
    const evidenceConfidence = clampScore(
      manualConfidence ??
        (input.estimatedTrafficHint
          ? 84
          : 58 + (input.adLibraryLinks?.length ?? 0) * 7 + manualTrafficSignals.length * 6),
    );

    return {
      analyzedStore: normalizeStoreUrl(input.storeUrl),
      monthlyTrafficEstimate,
      trafficBand,
      confidenceScore: evidenceConfidence,
      thresholdPassed: monthlyTrafficEstimate >= 22000,
      sourceType: input.estimatedTrafficHint
        ? 'manual_hint'
        : manualTrafficSignals.length > 0
          ? 'seeded_provider'
          : 'modeled',
      evidenceNotes: [
        input.estimatedTrafficHint
          ? 'Estimativa calibrada com hint manual informado na missao.'
          : 'Estimativa derivada de sinais de intensidade publicitaria e aderencia do nicho.',
        ...manualTrafficSignals.map((signal) => signal.note)
      ].slice(0, 8),
      evidenceConfidence
    };
  }
}

export class SeededProductSignalProvider implements ProductSignalProvider {
  async collect(input: OpportunityMiningRequest): Promise<OpportunityProductAssessment> {
    const manualProductSignals = pickManualSignals(input, 'product');
    const observedProducts = Array.from(
      new Set([...(input.observedProducts ?? []), ...(input.productHints ?? [])]),
    ).slice(0, 12);
    const manualConfidence = averageConfidence(manualProductSignals);

    const rankedProducts: OpportunityProductCandidate[] = Array.from({ length: 4 }, (_value, index) => {
      const title = buildProductTitle(input, index);
      const matchedHints = (input.productHints ?? []).filter((hint) => hint === title);
      const observedMatch = observedProducts.includes(title);
      const evidenceConfidence = clampScore(
        manualConfidence ?? 66 + matchedHints.length * 6 + (observedMatch ? 8 : 0),
      );
      const salesLikelihoodScore = clampScore(72 + (observedMatch ? 10 : 0) + matchedHints.length * 5 - index * 6);
      const score = clampScore((salesLikelihoodScore * 0.65 + evidenceConfidence * 0.35));

      return {
        title,
        score,
        salesLikelihoodScore,
        rationale:
          index === 0
            ? `Produto com melhor aderencia ao nicho ${input.niche} e maior chance de virar hero product.`
            : `Produto complementar com sinais suficientes para ampliar cobertura da vitrine inicial.`,
        commercialSignals: [
          observedMatch ? 'Produto observado manualmente ou em referencia' : 'Produto inferido por hints e nicho',
          index === 0 ? 'Alta chance de produto campeao' : 'Bom papel de suporte comercial'
        ],
        matchedHints,
        evidenceConfidence
      };
    });

    const confidenceScore = clampScore(
      manualConfidence ??
        64 +
          observedProducts.length * 3 +
          (input.productHints?.length ?? 0) * 3 +
          manualProductSignals.length * 4,
    );

    return {
      rankedProducts,
      primaryProduct: rankedProducts[0]?.title ?? input.niche,
      rationale:
        'Priorizacao feita por aderencia ao nicho, sinais observados, compatibilidade com hints e potencial comercial.',
      confidenceScore,
      evidenceConfidence: confidenceScore,
      observedProducts,
      detectedProducts: rankedProducts.map((product) => product.title)
    };
  }
}
