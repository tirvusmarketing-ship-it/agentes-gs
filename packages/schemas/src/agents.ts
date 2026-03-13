import { z } from 'zod';

export const agentCodeSchema = z.enum([
  'jarvis',
  'caio',
  'rafael',
  'enzo',
  'livia',
  'diego',
  'nina',
  'bruna',
  'murilo',
  'felipe',
  'bianca',
  'helena'
]);

export const agentRoleSchema = z.enum(['executive', 'manager', 'specialist']);

export const agentDepartmentSchema = z.enum([
  'executive',
  'creation',
  'opportunities',
  'paid_media',
  'finance',
  'post_sales'
]);

export const teamCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9_:-]+$/);

export const creationSpecialistCodeSchema = z.enum([
  'enzo',
  'livia',
  'diego',
  'nina',
  'bruna'
]);

export const opportunitiesSpecialistCodeSchema = z.enum([
  'murilo',
  'felipe',
  'bianca',
  'helena'
]);

export type AgentCode = z.infer<typeof agentCodeSchema>;
export type AgentRole = z.infer<typeof agentRoleSchema>;
export type AgentDepartment = z.infer<typeof agentDepartmentSchema>;
export type TeamCode = z.infer<typeof teamCodeSchema>;
export type CreationSpecialistCode = z.infer<typeof creationSpecialistCodeSchema>;
export type OpportunitiesSpecialistCode = z.infer<typeof opportunitiesSpecialistCodeSchema>;
