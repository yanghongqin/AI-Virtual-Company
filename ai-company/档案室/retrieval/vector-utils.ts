/**
 * 向量工具类
 * 
 * 提供简化的向量搜索功能，无需外部向量库
 * 基于设计文档第 3.5 节实现
 */

/**
 * 向量搜索结果
 */
export interface VectorSearchResult {
  id: string;
  score: number;
}

/**
 * 候选向量
 */
export interface CandidateVector {
  id: string;
  vector: number[];
}

/**
 * 向量工具类
 */
export class VectorUtils {
  /**
   * 文本向量化
   * 
   * 实际实现应调用 LLM embedding API 或本地模型
   * 这里提供简化版本，使用占位符实现
   * 
   * @param text 输入文本
   * @returns 向量数组
   */
  static async embed(text: string): Promise<number[]> {
    // TODO: 实际实现应调用 embedding API
    // 例如：OpenAI embeddings, Qwen embeddings, 或本地模型
    
    // 简化版本：使用文本的 hash 生成伪向量
    // 这仅用于演示，实际使用时需要替换为真实的 embedding
    const vectorSize = 1536; // 常见的 embedding 维度
    const vector: number[] = new Array(vectorSize).fill(0);
    
    // 使用简单的文本 hash 生成向量
    // 注意：这不是真实的语义向量，仅用于测试
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
      vector[i % vectorSize] += (hash % 1000) / 1000 - 0.5;
    }
    
    // 归一化向量
    const norm = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    if (norm > 0) {
      for (let i = 0; i < vectorSize; i++) {
        vector[i] /= norm;
      }
    }
    
    return vector;
  }
  
  /**
   * 计算余弦相似度
   * 
   * @param a 向量 a
   * @param b 向量 b
   * @returns 余弦相似度（-1 到 1，越大越相似）
   */
  static cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error(`Vector dimension mismatch: ${a.length} vs ${b.length}`);
    }
    
    if (a.length === 0) {
      return 0;
    }
    
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    
    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    if (denominator === 0) {
      return 0;
    }
    
    return dotProduct / denominator;
  }
  
  /**
   * 计算余弦距离
   * 
   * @param a 向量 a
   * @param b 向量 b
   * @returns 余弦距离（0 到 2，越小越相似）
   */
  static cosineDistance(a: number[], b: number[]): number {
    return 1 - this.cosineSimilarity(a, b);
  }
  
  /**
   * 批量向量搜索
   * 
   * @param query 查询向量
   * @param candidates 候选向量列表
   * @param topK 返回前 K 个结果
   * @returns 排序后的搜索结果
   */
  static async search(
    query: number[],
    candidates: CandidateVector[],
    topK: number
  ): Promise<VectorSearchResult[]> {
    if (candidates.length === 0) {
      return [];
    }
    
    // 计算所有候选向量的相似度
    const results: VectorSearchResult[] = candidates.map(candidate => ({
      id: candidate.id,
      score: this.cosineSimilarity(query, candidate.vector),
    }));
    
    // 按相似度降序排序
    results.sort((a, b) => b.score - a.score);
    
    // 返回 topK
    return results.slice(0, topK);
  }
  
  /**
   * 批量计算相似度
   * 
   * @param query 查询向量
   * @param vectors 候选向量数组
   * @returns 相似度数组
   */
  static batchSimilarity(query: number[], vectors: number[][]): number[] {
    return vectors.map(vector => this.cosineSimilarity(query, vector));
  }
  
  /**
   * 归一化向量
   * 
   * @param vector 输入向量
   * @returns 归一化后的向量
   */
  static normalize(vector: number[]): number[] {
    const norm = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0));
    if (norm === 0) {
      return [...vector];
    }
    
    return vector.map(val => val / norm);
  }
}
