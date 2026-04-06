/**
 * 档案数据传输对象
 */

export interface Event {
  timestamp: number;
  type: string;
  description: string;
  data?: Record<string, any>;
}

export interface ArchiveSummary {
  id: string;
  taskId: string;
  title: string;
  taskType: string;
  archivedAt: number;
  summary: string;
  resultPreview: string;
  participants: string[];
  status: string;
}

export interface ArchiveDetail extends ArchiveSummary {
  originalTask: string;
  executionSummary: string;
  finalResult: string;
  keyEvents: Event[];
  archiveFilePath: string;
}
