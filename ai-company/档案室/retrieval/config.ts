/**
 * 检索配置管理
 * 
 * 基于设计文档第 1.4 节和 6 节的配置参数
 */

export interface BundleSearchConfig {
  /** 返回结果数 */
  topK: number;
  /** 向量搜索候选池大小 */
  wideSearchTopK: number;
  /** 每跳成本 */
  hopCost: number;
  /** 边未命中成本 */
  edgeMissCost: number;
  /** 直接命中 Episode 惩罚 */
  directEpisodePenalty: number;
  /** 每 Episode 最大 Facet 数 */
  maxFacetsPerEpisode: number;
  /** 每 Facet 最大 Point 数 */
  maxPointsPerFacet: number;
}

/** 默认配置（平衡模式） */
export const DEFAULT_CONFIG: BundleSearchConfig = {
  topK: 10,
  wideSearchTopK: 100,
  hopCost: 0.3,
  edgeMissCost: 0.5,
  directEpisodePenalty: 0.2,
  maxFacetsPerEpisode: 3,
  maxPointsPerFacet: 2,
};

/** 预设配置 */
export const retrievalPresets = {
  /** 快速模式：牺牲召回率换取速度 */
  fast: {
    topK: 5,
    wideSearchTopK: 50,
    hopCost: 0.3,
    edgeMissCost: 0.5,
    directEpisodePenalty: 0.2,
    maxFacetsPerEpisode: 2,
    maxPointsPerFacet: 1,
  },
  
  /** 精确模式：牺牲速度换取准确率 */
  accurate: {
    topK: 20,
    wideSearchTopK: 200,
    hopCost: 0.3,
    edgeMissCost: 0.5,
    directEpisodePenalty: 0.2,
    maxFacetsPerEpisode: 5,
    maxPointsPerFacet: 3,
  },
  
  /** 平衡模式（默认） */
  balanced: DEFAULT_CONFIG,
};

/**
 * 获取配置
 * @param overrides 覆盖参数
 * @returns 合并后的配置
 */
export function getConfig(overrides?: Partial<BundleSearchConfig>): BundleSearchConfig {
  if (!overrides) {
    return { ...DEFAULT_CONFIG };
  }
  
  return {
    ...DEFAULT_CONFIG,
    ...overrides,
  };
}

/**
 * 获取预设配置
 * @param preset 预设名称
 * @returns 预设配置
 */
export function getPreset(preset: 'fast' | 'accurate' | 'balanced'): BundleSearchConfig {
  return { ...retrievalPresets[preset] };
}
