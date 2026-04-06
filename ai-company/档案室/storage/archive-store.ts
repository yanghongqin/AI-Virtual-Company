/**
 * 档案室存储适配器
 * 负责管理 Episode/Facet/Entity/Edge 的持久化存储
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArchiveNode, ArchiveEdge } from '../src/types/retrieval.js';

// 类型别名，方便使用
export type Episode = ArchiveNode;
export type Facet = ArchiveNode;
export type Entity = ArchiveNode;
export type Edge = ArchiveEdge;

const __filename = fileURLToPath(import.meta.url);
const DATA_ROOT = path.join(path.dirname(__filename), '..');

export class ArchiveStore {
  // Episode 操作
  async saveEpisode(episode: Episode): Promise<void> {
    const filePath = path.join(DATA_ROOT, 'episodes', `${episode.id}.json`);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, JSON.stringify(episode, null, 2), 'utf-8');
  }

  async getEpisode(id: string): Promise<Episode | null> {
    const filePath = path.join(DATA_ROOT, 'episodes', `${id}.json`);
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');
      return JSON.parse(content);
    } catch {
      return null;
    }
  }

  async listEpisodes(filter?: { status?: string }): Promise<Episode[]> {
    const dirPath = path.join(DATA_ROOT, 'episodes');
    try {
      await fs.promises.access(dirPath);
    } catch {
      return [];
    }

    const files = await fs.promises.readdir(dirPath);
    const episodes: Episode[] = [];

    for (const file of files) {
      if (file.endsWith('.json')) {
        const filePath = path.join(dirPath, file);
        const content = await fs.promises.readFile(filePath, 'utf-8');
        const episode: Episode = JSON.parse(content);
        if (!filter?.status || episode.status === filter.status) {
          episodes.push(episode);
        }
      }
    }

    return episodes;
  }

  // Facet 操作
  async saveFacet(facet: Facet): Promise<void> {
    const filePath = path.join(DATA_ROOT, 'facets', `${facet.id}.json`);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, JSON.stringify(facet, null, 2), 'utf-8');
  }

  async getFacet(id: string): Promise<Facet | null> {
    const filePath = path.join(DATA_ROOT, 'facets', `${id}.json`);
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');
      return JSON.parse(content);
    } catch {
      return null;
    }
  }

  // Entity 操作
  async saveEntity(entity: Entity): Promise<void> {
    const filePath = path.join(DATA_ROOT, 'entities', `${entity.id}.json`);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, JSON.stringify(entity, null, 2), 'utf-8');
  }

  async getEntity(id: string): Promise<Entity | null> {
    const filePath = path.join(DATA_ROOT, 'entities', `${id}.json`);
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');
      return JSON.parse(content);
    } catch {
      return null;
    }
  }

  async findEntityByCanonicalName(name: string): Promise<Entity | null> {
    const dirPath = path.join(DATA_ROOT, 'entities');
    try {
      await fs.promises.access(dirPath);
    } catch {
      return null;
    }

    const files = await fs.promises.readdir(dirPath);
    for (const file of files) {
      if (file.endsWith('.json')) {
        const filePath = path.join(dirPath, file);
        const content = await fs.promises.readFile(filePath, 'utf-8');
        const entity: Entity = JSON.parse(content);
        if (entity.canonical_name === name) {
          return entity;
        }
      }
    }

    return null;
  }

  // Edge 操作
  async saveEdge(edge: Edge): Promise<void> {
    const fileName = `${edge.source_id}_${edge.target_id}_${edge.relationship}.json`;
    const filePath = path.join(DATA_ROOT, 'edges', fileName);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, JSON.stringify(edge, null, 2), 'utf-8');
  }

  async listEdgesBySource(sourceId: string): Promise<Edge[]> {
    const dirPath = path.join(DATA_ROOT, 'edges');
    try {
      await fs.promises.access(dirPath);
    } catch {
      return [];
    }

    const files = await fs.promises.readdir(dirPath);
    const edges: Edge[] = [];

    for (const file of files) {
      if (file.startsWith(`${sourceId}_`) && file.endsWith('.json')) {
        const filePath = path.join(dirPath, file);
        const content = await fs.promises.readFile(filePath, 'utf-8');
        edges.push(JSON.parse(content));
      }
    }

    return edges;
  }

  async listEdgesByTarget(targetId: string): Promise<Edge[]> {
    const dirPath = path.join(DATA_ROOT, 'edges');
    try {
      await fs.promises.access(dirPath);
    } catch {
      return [];
    }

    const files = await fs.promises.readdir(dirPath);
    const edges: Edge[] = [];

    for (const file of files) {
      const parts = file.replace('.json', '').split('_');
      if (parts.length >= 2 && parts[1] === targetId) {
        const filePath = path.join(dirPath, file);
        const content = await fs.promises.readFile(filePath, 'utf-8');
        edges.push(JSON.parse(content));
      }
    }

    return edges;
  }
}

export default ArchiveStore;