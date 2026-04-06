/**
 * 检索缓存层
 * 
 * 提供向量和索引的缓存功能，加速重复查询
 * 基于设计文档第 5.3 节实现
 */

import type { RelationIndex } from './relation-index.js';

/**
 * 检索缓存类
 */
export class RetrievalCache {
  /** 向量缓存：id -> vector */
  private vectorCache: Map<string, number[]>;
  
  /** 索引缓存 */
  private indexCache: RelationIndex | null;
  
  /** 缓存统计 */
  private stats: {
    vectorHits: number;
    vectorMisses: number;
    indexHits: number;
    indexMisses: number;
  };
  
  constructor() {
    this.vectorCache = new Map();
    this.indexCache = null;
    this.stats = {
      vectorHits: 0,
      vectorMisses: 0,
      indexHits: 0,
      indexMisses: 0,
    };
  }
  
  /**
   * 获取缓存的向量
   * 
   * @param id 节点 ID
   * @returns 向量或 null
   */
  getVector(id: string): number[] | null {
    const vector = this.vectorCache.get(id);
    if (vector !== undefined) {
      this.stats.vectorHits++;
      return vector;
    }
    
    this.stats.vectorMisses++;
    return null;
  }
  
  /**
   * 设置向量缓存
   * 
   * @param id 节点 ID
   * @param vector 向量
   */
  setVector(id: string, vector: number[]): void {
    this.vectorCache.set(id, vector);
  }
  
  /**
   * 批量设置向量缓存
   * 
   * @param vectors 向量映射
   */
  setVectors(vectors: Map<string, number[]>): void {
    for (const [id, vector] of vectors) {
      this.vectorCache.set(id, vector);
    }
  }
  
  /**
   * 获取缓存的索引
   * 
   * @returns 关系索引或 null
   */
  getIndex(): RelationIndex | null {
    if (this.indexCache !== null) {
      this.stats.indexHits++;
      return this.indexCache;
    }
    
    this.stats.indexMisses++;
    return null;
  }
  
  /**
   * 设置索引缓存
   * 
   * @param index 关系索引
   */
  setIndex(index: RelationIndex): void {
    this.indexCache = index;
  }
  
  /**
   * 清除所有缓存
   */
  clear(): void {
    this.vectorCache.clear();
    this.indexCache = null;
    this.stats = {
      vectorHits: 0,
      vectorMisses: 0,
      indexHits: 0,
      indexMisses: 0,
    };
  }
  
  /**
   * 清除向量缓存
   */
  clearVectors(): void {
    this.vectorCache.clear();
    this.stats.vectorHits = 0;
    this.stats.vectorMisses = 0;
  }
  
  /**
   * 清除索引缓存
   */
  clearIndex(): void {
    this.indexCache = null;
    this.stats.indexHits = 0;
    this.stats.indexMisses = 0;
  }
  
  /**
   * 获取缓存统计
   * 
   * @returns 缓存命中率统计
   */
  getStats(): {
    vectorHitRate: number;
    indexHitRate: number;
    vectorCacheSize: number;
    indexCached: boolean;
  } {
    const totalVectorRequests = this.stats.vectorHits + this.stats.vectorMisses;
    const totalIndexRequests = this.stats.indexHits + this.stats.indexMisses;
    
    return {
      vectorHitRate: totalVectorRequests > 0 
        ? this.stats.vectorHits / totalVectorRequests 
        : 0,
      indexHitRate: totalIndexRequests > 0 
        ? this.stats.indexHits / totalIndexRequests 
        : 0,
      vectorCacheSize: this.vectorCache.size,
      indexCached: this.indexCache !== null,
    };
  }
  
  /**
   * 预热点缓存
   * 
   * @param ids 需要预热的 ID 列表
   * @param embedFn 向量化函数
   */
  async warmup(
    ids: string[], 
    embedFn: (text: string) => Promise<number[]>
  ): Promise<void> {
    // 简单的预热策略：为每个 ID 生成占位向量
    // 实际使用时应该从存储中加载真实向量
    for (const id of ids) {
      if (!this.vectorCache.has(id)) {
        // 使用 ID 作为文本生成占位向量
        const vector = await embedFn(id);
        this.vectorCache.set(id, vector);
      }
    }
  }
  
  /**
   * 移除缓存项
   * 
   * @param id 节点 ID
   */
  remove(id: string): void {
    this.vectorCache.delete(id);
  }
  
  /**
   * 检查缓存是否包含某个向量
   * 
   * @param id 节点 ID
   * @returns 是否存在
   */
  hasVector(id: string): boolean {
    return this.vectorCache.has(id);
  }
  
  /**
   * 获取缓存的向量 IDs
   * 
   * @returns ID 列表
   */
  getCachedVectorIds(): string[] {
    return Array.from(this.vectorCache.keys());
  }
}
