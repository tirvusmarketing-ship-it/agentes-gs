import type { CaioRequest, CreationSpecialistCode } from '@gsgroup/schemas';
import type { Agent } from '../base-agent';
import type { SpecialistExecutionOutput } from '../specialist-agent';
import { BrunaAgent } from './bruna-agent';
import { DiegoAgent } from './diego-agent';
import { EnzoAgent } from './enzo-agent';
import { LiviaAgent } from './livia-agent';
import { NinaAgent } from './nina-agent';

export type CreationSpecialistAgent = Agent<CaioRequest, SpecialistExecutionOutput>;

export const createCreationSpecialistRegistry = (): Record<
  CreationSpecialistCode,
  CreationSpecialistAgent
> => ({
  enzo: new EnzoAgent(),
  livia: new LiviaAgent(),
  diego: new DiegoAgent(),
  nina: new NinaAgent(),
  bruna: new BrunaAgent()
});
