import type { OpportunitiesSpecialistCode } from '@gsgroup/schemas';
import type { Agent } from '../base-agent';
import type { SpecialistExecutionOutput } from '../specialist-agent';
import { BiancaAgent } from './bianca-agent';
import { FelipeAgent } from './felipe-agent';
import { HelenaAgent } from './helena-agent';
import { MuriloAgent, type OpportunitySpecialistInput } from './murilo-agent';

export type OpportunitiesSpecialistAgent = Agent<
  OpportunitySpecialistInput,
  SpecialistExecutionOutput
>;

export const createOpportunitiesSpecialistRegistry = (): Record<
  OpportunitiesSpecialistCode,
  OpportunitiesSpecialistAgent
> => ({
  murilo: new MuriloAgent(),
  felipe: new FelipeAgent(),
  bianca: new BiancaAgent(),
  helena: new HelenaAgent()
});
