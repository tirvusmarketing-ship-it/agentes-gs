import type { CaioRequest } from '@gsgroup/schemas';

export interface CaioTools {
  applyOperationPresets(input: CaioRequest): Promise<{ presetSource: string; profile: string }>;
  clonePublicVisualLayer(input: CaioRequest): Promise<{ pages: number; menus: number }>;
  syncProducts(input: CaioRequest): Promise<{ importedProducts: number }>;
}

export class MockCaioTools implements CaioTools {
  async applyOperationPresets(
    input: CaioRequest,
  ): Promise<{ presetSource: string; profile: string }> {
    return {
      presetSource: input.mode === 'create_from_scratch' ? 'internal_default' : 'mode_specific',
      profile: `${input.market}_${input.language}`.toLowerCase()
    };
  }

  async clonePublicVisualLayer(input: CaioRequest): Promise<{ pages: number; menus: number }> {
    if (input.cloneType === 'products_only') {
      return { pages: 0, menus: 0 };
    }

    if (input.mode === 'create_from_scratch') {
      return { pages: 3, menus: 2 };
    }

    return { pages: 6, menus: 3 };
  }

  async syncProducts(input: CaioRequest): Promise<{ importedProducts: number }> {
    if (input.cloneType === 'public_visual_only') {
      return { importedProducts: 0 };
    }

    return { importedProducts: 25 };
  }
}
