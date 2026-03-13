import {
  AgentRoleType,
  AgentTeam,
  PrismaClient,
  ProjectStatus,
  StoreStatus,
  TemplateType,
  UserRole
} from '@prisma/client';

const prisma = new PrismaClient();

const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

const teamDefinitions = [
  {
    code: 'executive_command',
    displayName: 'Camada executiva',
    department: AgentTeam.EXECUTIVE,
    parentTeamCode: null,
    managerAgentCode: 'jarvis',
    description: 'Nucleo executivo que roteia missoes, acompanha times e consolida a operacao.',
    isOperational: true,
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
    ]
  },
  {
    code: 'creation',
    displayName: 'Time de criacao',
    department: AgentTeam.CREATION,
    parentTeamCode: null,
    managerAgentCode: 'caio',
    description: 'Time responsavel por criacao, setup, catalogo, visual e QA de lojas.',
    isOperational: true,
    capabilities: ['store_creation', 'store_setup', 'catalog_preparation', 'review_readiness'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'opportunities',
    displayName: 'Time de oportunidades',
    department: AgentTeam.OPPORTUNITIES,
    parentTeamCode: null,
    managerAgentCode: 'rafael',
    description: 'Time responsavel por mineracao de oportunidades, sinais de anuncios, trafego e produto.',
    isOperational: true,
    capabilities: ['opportunity_mining', 'ad_signal_analysis', 'traffic_estimation', 'product_scoring'],
    supportedMissionTypes: ['opportunity_mining']
  },
  {
    code: 'paid_media',
    displayName: 'Time de trafego pago',
    department: AgentTeam.PAID_MEDIA,
    parentTeamCode: null,
    managerAgentCode: null,
    description: 'Base preparada para Meta, Google, performance, criativos e orcamento.',
    isOperational: false,
    capabilities: ['ad_performance_analysis', 'budget_optimization', 'creative_analysis'],
    supportedMissionTypes: ['ad_performance_analysis', 'budget_optimization']
  },
  {
    code: 'finance',
    displayName: 'Time financeiro',
    department: AgentTeam.FINANCE,
    parentTeamCode: null,
    managerAgentCode: null,
    description: 'Base preparada para faturamento, dashboards e gargalos financeiros.',
    isOperational: false,
    capabilities: ['financial_review', 'cashflow_reporting', 'financial_bottleneck_analysis'],
    supportedMissionTypes: ['financial_review']
  },
  {
    code: 'post_sales',
    displayName: 'Time de pos-venda',
    department: AgentTeam.POST_SALES,
    parentTeamCode: null,
    managerAgentCode: null,
    description: 'Base preparada para suporte, chargebacks, retencao e reducao de disputa.',
    isOperational: false,
    capabilities: ['post_sales_review', 'support_operations', 'chargeback_reduction'],
    supportedMissionTypes: ['post_sales_review']
  }
];

const agentDefinitions = [
  {
    code: 'jarvis',
    displayName: 'JARVIS',
    role: AgentRoleType.EXECUTIVE,
    team: AgentTeam.EXECUTIVE,
    teamCode: 'executive_command',
    description: 'IA executiva central da operacao.',
    reportsToCode: null,
    capabilities: ['mission_routing', 'status_consolidation', 'manager_escalation'],
    supportedMissionTypes: [
      'store_creation',
      'store_setup',
      'opportunity_mining',
      'ad_performance_analysis',
      'budget_optimization',
      'financial_review',
      'post_sales_review',
      'operation_support'
    ]
  },
  {
    code: 'caio',
    displayName: 'Caio',
    role: AgentRoleType.MANAGER,
    team: AgentTeam.CREATION,
    teamCode: 'creation',
    description: 'Gerente do time de criacao responsavel por planejar, delegar e supervisionar o fluxo de criacao de lojas.',
    reportsToCode: 'jarvis',
    capabilities: ['store_creation_planning', 'creation_team_delegation', 'review_readiness'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'rafael',
    displayName: 'Rafael',
    role: AgentRoleType.MANAGER,
    team: AgentTeam.OPPORTUNITIES,
    teamCode: 'opportunities',
    description: 'Gerente do time de oportunidades responsavel por coordenar analise, trafego e relatorios.',
    reportsToCode: 'jarvis',
    capabilities: ['opportunity_triage', 'opportunity_team_delegation', 'report_consolidation'],
    supportedMissionTypes: ['opportunity_mining']
  },
  {
    code: 'enzo',
    displayName: 'Enzo',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.CREATION,
    teamCode: 'creation',
    description: 'Especialista criador de lojas responsavel pelo bootstrap estrutural e base inicial da execucao.',
    reportsToCode: 'caio',
    capabilities: ['intake_validation', 'project_preparation', 'store_bootstrap', 'store_creation_execution'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'livia',
    displayName: 'Livia',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.CREATION,
    teamCode: 'creation',
    description: 'Especialista de setup operacional.',
    reportsToCode: 'caio',
    capabilities: ['operational_presets', 'store_configuration', 'operational_checklists'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'diego',
    displayName: 'Diego',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.CREATION,
    teamCode: 'creation',
    description: 'Especialista de produtos.',
    reportsToCode: 'caio',
    capabilities: ['product_import_preparation', 'catalog_structuring', 'product_payload_validation'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'nina',
    displayName: 'Nina',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.CREATION,
    teamCode: 'creation',
    description: 'Especialista visual.',
    reportsToCode: 'caio',
    capabilities: ['visual_blueprints', 'reference_layout_analysis', 'brand_visual_consistency'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'bruna',
    displayName: 'Bruna',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.CREATION,
    teamCode: 'creation',
    description: 'Especialista de QA.',
    reportsToCode: 'caio',
    capabilities: ['quality_assurance', 'review_readiness', 'handoff_validation'],
    supportedMissionTypes: ['store_creation', 'store_setup']
  },
  {
    code: 'murilo',
    displayName: 'Murilo',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.OPPORTUNITIES,
    teamCode: 'opportunities',
    description: 'Especialista em biblioteca de anuncios.',
    reportsToCode: 'rafael',
    capabilities: ['ad_library_analysis', 'creative_signal_mapping'],
    supportedMissionTypes: ['opportunity_mining']
  },
  {
    code: 'felipe',
    displayName: 'Felipe',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.OPPORTUNITIES,
    teamCode: 'opportunities',
    description: 'Especialista em trafego de loja.',
    reportsToCode: 'rafael',
    capabilities: ['traffic_signal_analysis', 'channel_health_checks'],
    supportedMissionTypes: ['opportunity_mining']
  },
  {
    code: 'bianca',
    displayName: 'Bianca',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.OPPORTUNITIES,
    teamCode: 'opportunities',
    description: 'Especialista em analise de produto.',
    reportsToCode: 'rafael',
    capabilities: ['product_opportunity_analysis', 'assortment_scoring'],
    supportedMissionTypes: ['opportunity_mining']
  },
  {
    code: 'helena',
    displayName: 'Helena',
    role: AgentRoleType.SPECIALIST,
    team: AgentTeam.OPPORTUNITIES,
    teamCode: 'opportunities',
    description: 'Especialista em relatorio de oportunidade.',
    reportsToCode: 'rafael',
    capabilities: ['report_synthesis', 'opportunity_reporting'],
    supportedMissionTypes: ['opportunity_mining']
  }
];

const main = async (): Promise<void> => {
  const systemUser = await prisma.user.upsert({
    where: { email: 'system@internal.local' },
    update: {},
    create: {
      id: 'system',
      email: 'system@internal.local',
      name: 'System',
      role: UserRole.ADMIN
    }
  });

  const operatorUser = await prisma.user.upsert({
    where: { email: 'operator@internal.local' },
    update: {},
    create: {
      id: 'operator',
      email: 'operator@internal.local',
      name: 'Internal Operator',
      role: UserRole.OPERATOR
    }
  });

  for (const team of teamDefinitions) {
    await prisma.teamDefinition.upsert({
      where: { code: team.code },
      update: {
        displayName: team.displayName,
        department: team.department,
        description: team.description,
        parentTeamCode: team.parentTeamCode,
        managerAgentCode: null,
        capabilities: team.capabilities,
        supportedMissionTypes: team.supportedMissionTypes,
        isOperational: team.isOperational,
        isActive: true
      },
      create: {
        code: team.code,
        displayName: team.displayName,
        department: team.department,
        description: team.description,
        parentTeamCode: team.parentTeamCode,
        capabilities: team.capabilities,
        supportedMissionTypes: team.supportedMissionTypes,
        isOperational: team.isOperational,
        isActive: true
      }
    });
  }

  for (const agent of agentDefinitions) {
    await prisma.agentDefinition.upsert({
      where: { code: agent.code },
      update: {
        displayName: agent.displayName,
        role: agent.role,
        team: agent.team,
        teamCode: agent.teamCode,
        description: agent.description,
        reportsToCode: agent.reportsToCode,
        capabilities: agent.capabilities,
        supportedMissionTypes: agent.supportedMissionTypes,
        isActive: true
      },
      create: {
        code: agent.code,
        displayName: agent.displayName,
        role: agent.role,
        team: agent.team,
        teamCode: agent.teamCode,
        description: agent.description,
        reportsToCode: agent.reportsToCode,
        capabilities: agent.capabilities,
        supportedMissionTypes: agent.supportedMissionTypes,
        isActive: true
      }
    });
  }

  for (const team of teamDefinitions) {
    await prisma.teamDefinition.update({
      where: { code: team.code },
      data: {
        managerAgentCode: team.managerAgentCode
      }
    });
  }

  const baseProject = await prisma.project.upsert({
    where: { slug: 'internal-operations' },
    update: {
      status: ProjectStatus.ACTIVE,
      ownerId: operatorUser.id
    },
    create: {
      name: 'Internal Operations',
      slug: 'internal-operations',
      description: 'Baseline project for internal store templates and reference stores.',
      ownerId: operatorUser.id,
      market: 'global',
      language: 'en'
    }
  });

  const minimalTemplate = await prisma.storeTemplate.upsert({
    where: { slug: 'gs-default-minimal' },
    update: {},
    create: {
      name: 'GS Default Minimal',
      slug: 'gs-default-minimal',
      type: TemplateType.INTERNAL,
      operationalPreset: {
        menuPreset: 'default',
        legalPages: ['terms', 'privacy']
      },
      visualBlueprint: {
        style: 'minimal',
        sections: ['hero', 'products', 'footer']
      },
      createdById: systemUser.id
    }
  });

  await prisma.storeTemplate.upsert({
    where: { slug: 'gs-reference-fashion' },
    update: {},
    create: {
      name: 'GS Reference Fashion',
      slug: 'gs-reference-fashion',
      type: TemplateType.EXTERNAL,
      referenceUrl: 'https://example-fashion-store.test',
      operationalPreset: {
        menuPreset: 'fashion',
        legalPages: ['returns', 'shipping', 'privacy']
      },
      visualBlueprint: {
        style: 'fashion-clean',
        sections: ['hero-slider', 'collections', 'reviews', 'footer']
      },
      createdById: systemUser.id
    }
  });

  await prisma.store.upsert({
    where: {
      projectId_slug: {
        projectId: baseProject.id,
        slug: toSlug('Internal Reference Store')
      }
    },
    update: {},
    create: {
      projectId: baseProject.id,
      templateId: minimalTemplate.id,
      createdById: operatorUser.id,
      name: 'Internal Reference Store',
      brandName: 'GS Internal',
      market: 'us',
      language: 'en',
      currency: 'USD',
      slug: toSlug('Internal Reference Store'),
      domain: 'internal-reference.local',
      status: StoreStatus.READY_FOR_REVIEW
    }
  });
};

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
