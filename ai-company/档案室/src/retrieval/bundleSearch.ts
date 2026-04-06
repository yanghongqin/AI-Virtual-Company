/**
 * BundleSearch 核心实现
 * 基于 m_flow 算法的简化版 Episode 检索
 */

import type {
  ArchiveNode,
  ArchiveEdge,
  RelationshipIndex,
  EpisodeBundle,
  RetrievalConfig,
  MemoryFragment,
  BundlePathType
} from '../types/retrieval.js';

// ============================================
// 关系索引构建
// ============================================

/**
 * 从内存片段构建关系索引
 */
export function buildRelationshipIndex(
  memoryFragment: MemoryFragment
): RelationshipIndex {
  const index: RelationshipIndex = {
    episode_ids: new Set(),
    facet_ids: new Set(),
    point_ids: new Set(),
    entity_ids: new Set(),
    
    facets_by_episode: new Map(),
    points_by_facet: new Map(),
    entities_by_episode: new Map(),
    entities_by_facet: new Map(),
    
    ep_facet_edge: new Map(),
    facet_point_edge: new Map(),
    ep_entity_edge: new Map(),
    facet_entity_edge: new Map()
  };

  const { nodes, edges } = memoryFragment;

  for (const edge of edges) {
    const rel = edge.relationship;
    const source = nodes.get(edge.source_id);
    const target = nodes.get(edge.target_id);

    if (!source || !target) continue;

    const t1 = source.type;
    const t2 = target.type;
    const id1 = edge.source_id;
    const id2 = edge.target_id;

    // Episode has_facet Facet
    if (rel === 'has_facet') {
      if (t1 === 'episode' && t2 === 'facet') {
        index.episode_ids.add(id1);
        index.facet_ids.add(id2);
        addToSetMap(index.facets_by_episode, id1, id2);
        index.ep_facet_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'episode' && t1 === 'facet') {
        index.episode_ids.add(id2);
        index.facet_ids.add(id1);
        addToSetMap(index.facets_by_episode, id2, id1);
        index.ep_facet_edge.set(`${id2}|${id1}`, edge);
      }
    }

    // Facet has_point Point
    else if (rel === 'has_point') {
      if (t1 === 'facet' && t2 === 'point') {
        index.facet_ids.add(id1);
        index.point_ids.add(id2);
        addToSetMap(index.points_by_facet, id1, id2);
        index.facet_point_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'facet' && t1 === 'point') {
        index.facet_ids.add(id2);
        index.point_ids.add(id1);
        addToSetMap(index.points_by_facet, id2, id1);
        index.facet_point_edge.set(`${id2}|${id1}`, edge);
      }
    }

    // involves_entity 关系
    else if (rel === 'involves_entity') {
      // Episode involves Entity
      if (t1 === 'episode' && t2 === 'entity') {
        index.episode_ids.add(id1);
        index.entity_ids.add(id2);
        addToSetMap(index.entities_by_episode, id1, id2);
        index.ep_entity_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'episode' && t1 === 'entity') {
        index.episode_ids.add(id2);
        index.entity_ids.add(id1);
        addToSetMap(index.entities_by_episode, id2, id1);
        index.ep_entity_edge.set(`${id2}|${id1}`, edge);
      }
      // Facet involves Entity
      else if (t1 === 'facet' && t2 === 'entity') {
        index.facet_ids.add(id1);
        index.entity_ids.add(id2);
        addToSetMap(index.entities_by_facet, id1, id2);
        index.facet_entity_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'facet' && t1 === 'entity') {
        index.facet_ids.add(id2);
        index.entity_ids.add(id1);
        addToSetMap(index.entities_by_facet, id2, id1);
        index.facet_entity_edge.set(`${id2}|${id1}`, edge);
      }
    }
  }

  return index;
}

// ============================================
// Bundle 评分核心算法
// ============================================

/**
 * 计算 Episode Bundle 成本
 * 核心思想：为每个 Episode 找到成本最低的检索路径
 */
export function computeEpisodeBundles(
  index: RelationshipIndex,
  nodeDistances: Map<string, number>,
  edgeHitMap: Map<string, number>,
  config: RetrievalConfig
): EpisodeBundle[] {
  const INF = Infinity;
  const bundles: EpisodeBundle[] = [];

  // 辅助函数：获取节点直接成本
  const directCost = (nid: string): number => {
    return nodeDistances.get(nid) ?? INF;
  };

  // 辅助函数：获取边成本
  const getEdgeCost = (edge: ArchiveEdge): number => {
    const key = edge.edge_text || edge.relationship;
    return edgeHitMap.get(key) ?? config.edge_miss_cost;
  };

  // 预计算各节点直接成本
  const pointDirect = new Map<string, number>();
  for (const pid of index.point_ids) {
    pointDirect.set(pid, directCost(pid));
  }

  const facetDirect = new Map<string, number>();
  for (const fid of index.facet_ids) {
    facetDirect.set(fid, directCost(fid));
  }

  const entityDirect = new Map<string, number>();
  for (const eid of index.entity_ids) {
    entityDirect.set(eid, directCost(eid));
  }

  // Step 1: 计算 Facet 成本（考虑多路径传播）
  const facetCost = new Map<string, number>();
  const facetBestFrom = new Map<string, { kind: string; id: string; cost: number }>();

  for (const fid of index.facet_ids) {
    let best = facetDirect.get(fid) ?? INF;
    facetBestFrom.set(fid, { kind: 'direct', id: fid, cost: best });

    // 路径 1: 通过 Point → Facet
    const points = index.points_by_facet.get(fid) ?? new Set();
    for (const pid of points) {
      const pd = pointDirect.get(pid) ?? INF;
      if (pd === INF) continue;

      const edge = index.facet_point_edge.get(`${fid}|${pid}`);
      if (!edge) continue;

      const cost = pd + getEdgeCost(edge) + config.hop_cost;
      if (cost < best) {
        best = cost;
        facetBestFrom.set(fid, { kind: 'point', id: pid, cost });
      }
    }

    // 路径 2: 通过 Entity → Facet
    const entities = index.entities_by_facet.get(fid) ?? new Set();
    for (const eid of entities) {
      const ed = entityDirect.get(eid) ?? INF;
      if (ed === INF) continue;

      const edge = index.facet_entity_edge.get(`${fid}|${eid}`);
      if (!edge) continue;

      const cost = ed + getEdgeCost(edge) + config.hop_cost;
      if (cost < best) {
        best = cost;
        facetBestFrom.set(fid, { kind: 'facet_entity', id: eid, cost });
      }
    }

    facetCost.set(fid, best);
  }

  // Step 2: 计算 Episode Bundle 成本
  for (const ep of index.episode_ids) {
    const rawDirect = nodeDistances.get(ep) ?? INF;
    let best = rawDirect !== INF ? rawDirect + config.direct_episode_penalty : INF;
    let bestPath: BundlePathType = 'direct_episode';
    let bestSupport = ep;
    let bestFacetId: string | undefined;
    let bestPointId: string | undefined;
    let bestEntityId: string | undefined;

    // 路径 1: 通过 Facet → Episode
    const facets = index.facets_by_episode.get(ep) ?? new Set();
    for (const fid of facets) {
      const fc = facetCost.get(fid) ?? INF;
      if (fc === INF) continue;

      const edge = index.ep_facet_edge.get(`${ep}|${fid}`);
      if (!edge) continue;

      // Facet 直接命中的折扣
      const facetDirectScore = facetDirect.get(fid) ?? INF;
      let effectiveEdgeCost = getEdgeCost(edge);
      let effectiveHopCost = config.hop_cost;

      if (facetDirectScore < 0.1) {
        effectiveEdgeCost = 0.1;
        effectiveHopCost = 0.05;
      } else if (facetDirectScore < 0.2) {
        effectiveEdgeCost *= 0.3;
        effectiveHopCost *= 0.3;
      }

      const cost = fc + effectiveEdgeCost + effectiveHopCost;
      if (cost < best) {
        best = cost;
        const from = facetBestFrom.get(fid)!;

        if (from.kind === 'point') {
          bestPath = 'point';
          bestSupport = from.id;
          bestPointId = from.id;
          bestEntityId = undefined;
        } else if (from.kind === 'facet_entity') {
          bestPath = 'facet_entity';
          bestSupport = from.id;
          bestPointId = undefined;
          bestEntityId = from.id;
        } else {
          bestPath = 'facet';
          bestSupport = fid;
          bestPointId = undefined;
          bestEntityId = undefined;
        }
        bestFacetId = fid;
      }
    }

    // 路径 2: 通过 Entity → Episode
    const entities = index.entities_by_episode.get(ep) ?? new Set();
    for (const eid of entities) {
      const ed = entityDirect.get(eid) ?? INF;
      if (ed === INF) continue;

      const edge = index.ep_entity_edge.get(`${ep}|${eid}`);
      if (!edge) continue;

      const cost = ed + getEdgeCost(edge) + config.hop_cost;
      if (cost < best) {
        best = cost;
        bestPath = 'entity';
        bestSupport = eid;
        bestFacetId = undefined;
        bestPointId = undefined;
        bestEntityId = eid;
      }
    }

    if (best !== INF) {
      bundles.push({
        episode_id: ep,
        score: best,
        best_path: bestPath,
        best_support_id: bestSupport,
        best_facet_id: bestFacetId,
        best_point_id: bestPointId,
        best_entity_id: bestEntityId
      });
    }
  }

  // 按成本排序（越小越好）
  bundles.sort((a, b) => a.score - b.score);

  return bundles;
}

// ============================================
// 辅助函数
// ============================================

/**
 * 添加到 Map<string, Set<string>>
 */
function addToSetMap(
  map: Map<string, Set<string>>,
  key: string,
  value: string
): void {
  if (!map.has(key)) {
    map.set(key, new Set());
  }
  map.get(key)!.add(value);
}

// ============================================
// 导出（用于测试）
// ============================================

export { addToSetMap };
