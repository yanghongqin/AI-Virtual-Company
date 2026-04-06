/**
 * API 模块导出
 */

// 控制器
export { ArchivesController, listArchives, getArchiveById } from './controllers/archives-controller';
export { SettingsController, getSettings, updateSettings, testSettings } from './controllers/settings-controller';

// 服务层
export { ArchiveService, archiveService } from './services/archive-service';
export { SettingsService, settingsService } from './services/settings-service';

// DTO
export type { ArchiveSummary, ArchiveDetail, Event } from './dto/archive.dto';
export type { AppSettings, SettingsTestResult } from './dto/settings.dto';

// Mapper
export { toArchiveSummary, toArchiveDetail } from './mappers/archive-mapper';
