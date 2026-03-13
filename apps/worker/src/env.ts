import { parseEnv, validateSupabaseSessionPoolerDatabaseUrl } from '@gsgroup/core';
import { z } from 'zod';

export const workerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required for workflow persistence'),
  REDIS_URL: z
    .string()
    .url('REDIS_URL deve ser uma URL valida (ex: redis://localhost:6379)')
    .optional(),
  REDIS_HOST: z.string().min(1, 'REDIS_HOST nao pode ser vazio').optional(),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(5),
  SHOPIFY_SHOP: z.string().optional(),
  SHOPIFY_CLIENT_ID: z.string().optional(),
  SHOPIFY_CLIENT_SECRET: z.string().optional(),
  SHOPIFY_ADMIN_API_VERSION: z.string().default('2025-10'),
  AI_PROVIDER: z.enum(['openai']).optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  AI_DEFAULT_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
  AI_DEFAULT_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  AI_MODEL_JARVIS: z.string().default('gpt-5-mini'),
  AI_MODEL_RAFAEL: z.string().default('gpt-5-mini'),
  AI_MODEL_HELENA: z.string().default('gpt-5-mini'),
  AI_MODEL_NINA: z.string().default('gpt-5-mini'),
  SENTRY_DSN: z.string().optional(),
  SENTRY_ENVIRONMENT: z.string().default('local')
}).superRefine((value, context) => {
  for (const issue of validateSupabaseSessionPoolerDatabaseUrl(value.DATABASE_URL)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DATABASE_URL'],
      message: issue
    });
  }

  if (!value.REDIS_URL && !value.REDIS_HOST) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['REDIS_HOST'],
      message: 'Informe REDIS_URL ou REDIS_HOST para conectar o Redis da fila.'
    });
  }

  const hasAnyShopifyCredential = Boolean(
    value.SHOPIFY_SHOP || value.SHOPIFY_CLIENT_ID || value.SHOPIFY_CLIENT_SECRET,
  );

  if (hasAnyShopifyCredential) {
    if (!value.SHOPIFY_SHOP) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SHOPIFY_SHOP'],
        message: 'SHOPIFY_SHOP e obrigatorio quando a execucao Shopify estiver habilitada.'
      });
    }

    if (!value.SHOPIFY_CLIENT_ID) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SHOPIFY_CLIENT_ID'],
        message: 'SHOPIFY_CLIENT_ID e obrigatorio quando a execucao Shopify estiver habilitada.'
      });
    }

    if (!value.SHOPIFY_CLIENT_SECRET) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SHOPIFY_CLIENT_SECRET'],
        message: 'SHOPIFY_CLIENT_SECRET e obrigatorio quando a execucao Shopify estiver habilitada.'
      });
    }
  }

  const hasAnyAiConfig = Boolean(value.AI_PROVIDER || value.OPENAI_API_KEY);

  if (hasAnyAiConfig) {
    if (value.AI_PROVIDER !== 'openai' && value.OPENAI_API_KEY) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AI_PROVIDER'],
        message: 'AI_PROVIDER deve ser openai quando OPENAI_API_KEY estiver configurada.'
      });
    }

    if ((value.AI_PROVIDER === 'openai' || value.OPENAI_API_KEY) && !value.OPENAI_API_KEY) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OPENAI_API_KEY'],
        message: 'OPENAI_API_KEY e obrigatoria quando AI_PROVIDER=openai.'
      });
    }
  }
});

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export const loadWorkerEnv = (): WorkerEnv => {
  return parseEnv(workerEnvSchema);
};
