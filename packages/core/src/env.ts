import { z } from 'zod';

export type EnvShape = z.ZodRawShape;

const formatEnvError = (error: z.ZodError): string => {
  const missingKeys = new Set<string>();
  const details: string[] = [];

  for (const issue of error.issues) {
    const key = issue.path.join('.');
    if (issue.code === 'invalid_type' && issue.received === 'undefined' && key) {
      missingKeys.add(key);
    }
    details.push(`${key || 'root'}: ${issue.message}`);
  }

  const sections: string[] = ['Invalid environment configuration.'];

  if (missingKeys.size > 0) {
    sections.push(`Missing required variables: ${Array.from(missingKeys).join(', ')}`);
  }

  sections.push('Validation details:');
  for (const line of details) {
    sections.push(`- ${line}`);
  }

  return sections.join('\n');
};

export const parseEnv = <TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  input: NodeJS.ProcessEnv = process.env,
): z.infer<TSchema> => {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new Error(formatEnvError(parsed.error));
  }

  return parsed.data;
};

export const parseEnvShape = <T extends EnvShape>(
  shape: T,
  input: NodeJS.ProcessEnv = process.env,
): z.infer<z.ZodObject<T>> => {
  return parseEnv(z.object(shape), input);
};
