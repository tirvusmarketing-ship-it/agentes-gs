import type { AgentCode, AgentDepartment, TeamCode } from '@gsgroup/schemas';

export interface TeamProfile {
  code: TeamCode;
  displayName: string;
  department: AgentDepartment;
  description: string;
  managerAgentCode?: AgentCode;
  parentTeamCode?: TeamCode;
  capabilities: string[];
  supportedMissionTypes: string[];
  isOperational: boolean;
}

const defineTeam = (profile: TeamProfile): TeamProfile => profile;

export const teamRegistry = {
  executive_command: defineTeam({
    code: 'executive_command',
    displayName: 'Camada executiva',
    department: 'executive',
    description: 'Nucleo executivo que roteia missoes, acompanha times e consolida a operacao.',
    managerAgentCode: 'jarvis',
    capabilities: ['mission_routing', 'status_consolidation', 'organizational_supervision'],
    supportedMissionTypes: [
      'store_creation',
      'store_setup',
      'opportunity_mining',
      'ad_performance_analysis',
      'budget_optimization',
      'financial_review',
      'post_sales_review',
      'operation_support'
    ],
    isOperational: true
  }),
  creation: defineTeam({
    code: 'creation',
    displayName: 'Time de criacao',
    department: 'creation',
    description: 'Time responsavel por criacao, setup, catalogo, visual e QA de lojas.',
    managerAgentCode: 'caio',
    capabilities: ['store_creation', 'store_setup', 'catalog_preparation', 'review_readiness'],
    supportedMissionTypes: ['store_creation', 'store_setup'],
    isOperational: true
  }),
  opportunities: defineTeam({
    code: 'opportunities',
    displayName: 'Time de oportunidades',
    department: 'opportunities',
    description: 'Time responsavel por mineracao de oportunidades, sinais de anuncios, trafego e produto.',
    managerAgentCode: 'rafael',
    capabilities: ['opportunity_mining', 'ad_signal_analysis', 'traffic_estimation', 'product_scoring'],
    supportedMissionTypes: ['opportunity_mining'],
    isOperational: true
  }),
  paid_media: defineTeam({
    code: 'paid_media',
    displayName: 'Time de trafego pago',
    department: 'paid_media',
    description: 'Base preparada para Meta, Google, performance, criativos e orcamento.',
    capabilities: ['ad_performance_analysis', 'budget_optimization', 'creative_analysis'],
    supportedMissionTypes: ['ad_performance_analysis', 'budget_optimization'],
    isOperational: false
  }),
  finance: defineTeam({
    code: 'finance',
    displayName: 'Time financeiro',
    department: 'finance',
    description: 'Base preparada para faturamento, dashboards e gargalos financeiros.',
    capabilities: ['financial_review', 'cashflow_reporting', 'financial_bottleneck_analysis'],
    supportedMissionTypes: ['financial_review'],
    isOperational: false
  }),
  post_sales: defineTeam({
    code: 'post_sales',
    displayName: 'Time de pos-venda',
    department: 'post_sales',
    description: 'Base preparada para suporte, chargebacks, retencao e reducao de disputa.',
    capabilities: ['post_sales_review', 'support_operations', 'chargeback_reduction'],
    supportedMissionTypes: ['post_sales_review'],
    isOperational: false
  })
} as const satisfies Record<string, TeamProfile>;

export const teamRegistryList = Object.values(teamRegistry);

export const getTeamProfile = (code: TeamCode): TeamProfile | undefined =>
  teamRegistryList.find((team) => team.code === code);
