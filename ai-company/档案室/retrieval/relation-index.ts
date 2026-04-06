/**
 * 关系索引
 * 
 * 基于设计文档第 3.2 节和第 3.4 节实现
 * 构建 Episode-Facet-Point-Entity 的邻接表索引
 */

/**
 * 边类型定义
 */
export interface Edge {
  id: string;
  sourceId: string;
  targetId: string;
  relationship: string;
  weight?: number;
}

/**
 * 档案节点类型
 */
export type NodeType = 'episode' | 'facet' | 'point' | 'entity';

/**
 * 档案节点
 */
export interface ArchiveNode {
  id: string;
  type: NodeType;
  content: string;
  metadata: Record<string, any>;
  createdAt: string;
}

/**
 * 档案存储接口
 * 
 * 提供对档案室数据的访问
 */
export interface ArchiveStore {
  /** 获取所有节点 */
  getAllNodes(): ArchiveNode[];
  
  /** 获取所有边 */
  getAllEdges(): Edge[];
  
  /** 根据 ID 获取节点 */
  getNodeById(id: string): ArchiveNode | null;
  
  /** 根据 ID 获取边 */
  getEdgeById(id: string): Edge | null;
}

/**
 * 关系索引类
 * 
 * 构建和维护 Episode-Facet-Point-Entity 的邻接表
 */
export class RelationIndex {
  // 邻接表
  private episodeToFacets: Map<string, Set<string>>;
  private facetToPoints: Map<string, Set<string>>;
  private entityToEpisodes: Map<string, Set<string>>;
  private edgesBySource: Map<string, Set<string>>;
  private edgesByTarget: Map<string, Set<string>>;
  
  // 反向索引
  private facetToEpisodes: Map<string, Set<string>>;
  private pointToFacts: Map<string, Set<string>>;
  private episodeToEntities: Map<string, Set<string>>;
  
  // 边查找表
  private edgeMap: Map<string, Edge>;
  
  // 节点类型索引
  private nodesByType: Map<NodeType, Set<string>>;
  
  constructor() {
    this.episodeToFacets = new Map();
    this.facetToPoints = new Map();
    this.entityToEpisodes = new Map();
    this.edgesBySource = new Map();
    this.edgesByTarget = new Map();
    
    this.facetToEpisodes = new Map();
    this.pointToFacts = new Map();
    this.episodeToEntities = new Map();
    
    this.edgeMap = new Map();
    this.nodesByType = new Map();
    
    // 初始化节点类型集合
    this.nodesByType.set('episode', new Set());
    this.nodesByType.set('facet', new Set());
    this.nodesByType.set('point', new Set());
    this.nodesByType.set('entity', new Set());
  }
  
  /**
   * 从档案存储构建索引
   * 
   * @param store 档案存储
   */
  buildFromArchive(store: ArchiveStore): void {
    // 清空现有索引
    this.clear();
    
    // 获取所有节点和边
    const nodes = store.getAllNodes();
    const edges = store.getAllEdges();
    
    // 构建节点索引
    for (const node of nodes) {
      const typeSet = this.nodesByType.get(node.type);
      if (typeSet) {
        typeSet.add(node.id);
      }
    }
    
    // 构建边索引
    for (const edge of edges) {
      // 添加到边查找表
      this.edgeMap.set(edge.id, edge);
      
      // 添加到源->边索引
      if (!this.edgesBySource.has(edge.sourceId)) {
        this.edgesBySource.set(edge.sourceId, new Set());
      }
      this.edgesBySource.get(edge.sourceId)!.add(edge.id);
      
      // 添加到目标->边索引
      if (!this.edgesByTarget.has(edge.targetId)) {
        this.edgesByTarget.set(edge.targetId, new Set());
      }
      this.edgesByTarget.get(edge.targetId)!.add(edge.id);
      
      // 根据关系类型构建邻接表
      this.buildAdjacency(edge);
    }
  }
  
  /**
   * 根据边类型构建邻接关系
   */
  private buildAdjacency(edge: Edge): void {
    const { sourceId, targetId, relationship } = edge;
    
    switch (relationship) {
      case 'has_facet':
        // Episode -> Facet
        if (!this.episodeToFacets.has(sourceId)) {
          this.episodeToFacets.set(sourceId, new Set());
        }
        this.episodeToFacets.get(sourceId)!.add(targetId);
        
        // 反向：Facet -> Episode
        if (!this.facetToEpisodes.has(targetId)) {
          this.facetToEpisodes.set(targetId, new Set());
        }
        this.facetToEpisodes.get(targetId)!.add(sourceId);
        break;
        
      case 'has_point':
        // Facet -> Point
        if (!this.facetToPoints.has(sourceId)) {
          this.facetToPoints.set(sourceId, new Set());
        }
        this.facetToPoints.get(sourceId)!.add(targetId);
        
        // 反向：Point -> Facet
        if (!this.pointToFacts.has(targetId)) {
          this.pointToFacts.set(targetId, new Set());
        }
        this.pointToFacts.get(targetId)!.add(sourceId);
        break;
        
      case 'involves_entity':
        // Episode -> Entity
        if (!this.episodeToEntities.has(sourceId)) {
          this.episodeToEntities.set(sourceId, new Set());
        }
        this.episodeToEntities.get(sourceId)!.add(targetId);
        
        // Entity -> Episode
        if (!this.entityToEpisodes.has(targetId)) {
          this.entityToEpisodes.set(targetId, new Set());
        }
        this.entityToEpisodes.get(targetId)!.add(sourceId);
        break;
    }
  }
  
  /**
   * 获取 Episode 关联的所有 Facets
   * 
   * @param episodeId Episode ID
   * @returns Facet ID 列表
   */
  getFacets(episodeId: string): string[] {
    const facets = this.episodeToFacets.get(episodeId);
    return facets ? Array.from(facets) : [];
  }
  
  /**
   * 获取 Facet 关联的所有 Points
   * 
   * @param facetId Facet ID
   * @returns Point ID 列表
   */
  getPoints(facetId: string): string[] {
    const points = this.facetToPoints.get(facetId);
    return points ? Array.from(points) : [];
  }
  
  /**
   * 根据 Entity 获取关联的所有 Episodes
   * 
   * @param entityId Entity ID
   * @returns Episode ID 列表
   */
  getEpisodesByEntity(entityId: string): string[] {
    const episodes = this.entityToEpisodes.get(entityId);
    return episodes ? Array.from(episodes) : [];
  }
  
  /**
   * 获取节点的出边
   * 
   * @param nodeId 节点 ID
   * @returns 出边列表
   */
  getOutEdges(nodeId: string): Edge[] {
    const edgeIds = this.edgesBySource.get(nodeId);
    if (!edgeIds) {
      return [];
    }
    
    const edges: Edge[] = [];
    for (const edgeId of edgeIds) {
      const edge = this.edgeMap.get(edgeId);
      if (edge) {
        edges.push(edge);
      }
    }
    return edges;
  }
  
  /**
   * 获取节点的入边
   * 
   * @param nodeId 节点 ID
   * @returns 入边列表
   */
  getInEdges(nodeId: string): Edge[] {
    const edgeIds = this.edgesByTarget.get(nodeId);
    if (!edgeIds) {
      return [];
    }
    
    const edges: Edge[] = [];
    for (const edgeId of edgeIds) {
      const edge = this.edgeMap.get(edgeId);
      if (edge) {
        edges.push(edge);
      }
    }
    return edges;
  }
  
  /**
   * 获取 Facet 关联的 Episodes
   * 
   * @param facetId Facet ID
   * @returns Episode ID 列表
   */
  getEpisodesByFacet(facetId: string): string[] {
    const episodes = this.facetToEpisodes.get(facetId);
    return episodes ? Array.from(episodes) : [];
  }
  
  /**
   * 获取 Point 关联的 Facets
   * 
   * @param pointId Point ID
   * @returns Facet ID 列表
   */
  getFacetsByPoint(pointId: string): string[] {
    const facets = this.pointToFacts.get(pointId);
    return facets ? Array.from(facets) : [];
  }
  
  /**
   * 获取 Episode 关联的 Entities
   * 
   * @param episodeId Episode ID
   * @returns Entity ID 列表
   */
  getEntitiesByEpisode(episodeId: string): string[] {
    const entities = this.episodeToEntities.get(episodeId);
    return entities ? Array.from(entities) : [];
  }
  
  /**
   * 获取所有 Episode IDs
   * 
   * @returns Episode ID 列表
   */
  getAllEpisodes(): string[] {
    const episodes = this.nodesByType.get('episode');
    return episodes ? Array.from(episodes) : [];
  }
  
  /**
   * 获取所有 Facet IDs
   * 
   * @returns Facet ID 列表
   */
  getAllFacets(): string[] {
    const facets = this.nodesByType.get('facet');
    return facets ? Array.from(facets) : [];
  }
  
  /**
   * 获取所有 Point IDs
   * 
   * @returns Point ID 列表
   */
  getAllPoints(): string[] {
    const points = this.nodesByType.get('point');
    return points ? Array.from(points) : [];
  }
  
  /**
   * 获取所有 Entity IDs
   * 
   * @returns Entity ID 列表
   */
  getAllEntities(): string[] {
    const entities = this.nodesByType.get('entity');
    return entities ? Array.from(entities) : [];
  }
  
  /**
   * 检查节点是否存在
   * 
   * @param nodeId 节点 ID
   * @returns 是否存在
   */
  hasNode(nodeId: string): boolean {
    for (const typeSet of this.nodesByType.values()) {
      if (typeSet.has(nodeId)) {
        return true;
      }
    }
    return false;
  }
  
  /**
   * 获取节点类型
   * 
   * @param nodeId 节点 ID
   * @returns 节点类型或 null
   */
  getNodeType(nodeId: string): NodeType | null {
    for (const [type, typeSet] of this.nodesByType.entries()) {
      if (typeSet.has(nodeId)) {
        return type;
      }
    }
    return null;
  }
  
  /**
   * 清空索引
   */
  clear(): void {
    this.episodeToFacets.clear();
    this.facetToPoints.clear();
    this.entityToEpisodes.clear();
    this.edgesBySource.clear();
    this.edgesByTarget.clear();
    
    this.facetToEpisodes.clear();
    this.pointToFacts.clear();
    this.episodeToEntities.clear();
    
    this.edgeMap.clear();
    
    for (const typeSet of this.nodesByType.values()) {
      typeSet.clear();
    }
  }
  
  /**
   * 获取索引统计信息
   * 
   * @returns 统计信息
   */
  getStats(): {
    episodeCount: number;
    facetCount: number;
    pointCount: number;
    entityCount: number;
    edgeCount: number;
  } {
    return {
      episodeCount: this.nodesByType.get('episode')?.size || 0,
      facetCount: this.nodesByType.get('facet')?.size || 0,
      pointCount: this.nodesByType.get('point')?.size || 0,
      entityCount: this.nodesByType.get('entity')?.size || 0,
      edgeCount: this.edgeMap.size,
    };
  }
}
