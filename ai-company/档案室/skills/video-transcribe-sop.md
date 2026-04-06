# 视频转录与知识库入库系统 - 技术落地方案

## 📋 项目概述

**目标**: 自动化将 B 站/YouTube 视频转录为文字，并归档到 Obsidian 知识库

**输入**: UP 主频道 URL  
**输出**: Obsidian 中的结构化笔记（含双链、YAML 属性、Dataview 支持）

---

## 🏗️ 系统架构

```
┌─────────────────────────────────────────────────────────────┐
│                      控制层 (Controller)                     │
│  - 任务调度                                                  │
│  - 并发控制                                                  │
│  - 错误处理与重试                                            │
└─────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌───────────────┐   ┌─────────────────┐   ┌───────────────┐
│  元数据抓取    │   │   字幕/转录层    │   │  文本处理层   │
│  (Metadata)   │   │  (Transcribe)   │   │  (Process)    │
│  - yt-dlp     │   │  - B 站字幕 API   │   │  - 清洗       │
│  - 视频列表    │   │  - ASR 备用      │   │  - 标准化     │
│  - 任务清单    │   │  - 质量检查      │   │  - 分段       │
└───────────────┘   └─────────────────┘   └───────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │   Obsidian 层    │
                    │  (Knowledge)    │
                    │  - 笔记创建      │
                    │  - 双链生成      │
                    │  - YAML 属性     │
                    └─────────────────┘
```

---

## 📁 目录结构

```
video-transcribe/
├── config/
│   ├── config.yaml          # 主配置文件
│   └── prompts/             # LLM 提示词模板
│       ├── clean_prompt.txt
│       └── keyword_prompt.txt
├── src/
│   ├── __init__.py
│   ├── main.py              # 入口
│   ├── metadata/
│   │   ├── __init__.py
│   │   └── fetcher.py       # 元数据抓取
│   ├── transcribe/
│   │   ├── __init__.py
│   │   ├── bilibili.py      # B 站字幕
│   │   └── asr.py           # 本地 ASR
│   ├── process/
│   │   ├── __init__.py
│   │   ├── cleaner.py       # 文本清洗
│   │   └── segment.py       # 智能分段
│   ├── obsidian/
│   │   ├── __init__.py
│   │   ├── note.py          # 笔记创建
│   │   └── link.py          # 双链生成
│   └── utils/
│       ├── __init__.py
│       ├── db.py            # SQLite 缓存
│       └── logger.py        # 日志
├── data/
│   ├── cache.db             # 已处理视频缓存
│   ├── task.md              # 任务清单
│   └── error.log            # 错误日志
├── output/                  # Obsidian 仓库路径（配置）
├── requirements.txt
└── README.md
```

---

## 🔧 技术栈

| 模块 | 技术选型 | 说明 |
|------|----------|------|
| 元数据抓取 | yt-dlp | Python 库或 CLI |
| B 站字幕 | bilibili-api-python | 非官方 API |
| 本地 ASR | faster-whisper | 本地运行，支持中文 |
| 文本处理 | Python + LLM | 清洗、分段、关键词提取 |
| 知识库 | Obsidian + Dataview | Markdown + YAML |
| 缓存 | SQLite | 避免重复处理 |
| 并发 | asyncio + aiohttp | 异步并发控制 |

---

## 📝 核心模块详细设计

### 1. 元数据抓取模块 (`metadata/fetcher.py`)

```python
import yt_dlp
import json
from datetime import datetime

class MetadataFetcher:
    def __init__(self, config):
        self.config = config
        self.cache_db = SQLiteCache(config['cache_path'])
    
    def fetch_channel_videos(self, channel_url: str) -> list[dict]:
        """提取频道所有视频 ID 和元数据"""
        ydl_opts = {
            'extract_flat': True,
            'quiet': True,
            'no_warnings': True,
        }
        
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(channel_url, download=False)
            videos = []
            
            for entry in info.get('entries', []):
                video = {
                    'bvid': entry.get('id'),
                    'title': entry.get('title'),
                    'upload_date': entry.get('upload_date'),
                    'duration': entry.get('duration'),
                    'url': entry.get('url'),
                }
                
                # 检查是否已处理
                if not self.cache_db.is_processed(video['bvid']):
                    videos.append(video)
            
            return videos
    
    def fetch_video_details(self, bvid_list: list[str]) -> list[dict]:
        """批量获取视频详细信息"""
        details = []
        for bvid in bvid_list:
            ydl_opts = {
                'dump_json': True,
                'no_download': True,
                'quiet': True,
            }
            # 调用 yt-dlp 获取详情
            # ...
        return details
    
    def generate_task_list(self, videos: list[dict]) -> str:
        """生成 task.md 清单"""
        lines = ["# 视频处理任务清单\n"]
        lines.append(f"生成时间：{datetime.now().isoformat()}\n\n")
        lines.append("| BVID | 标题 | 上传日期 | 时长 | 状态 |\n")
        lines.append("|------|------|----------|------|------|\n")
        
        for v in videos:
            lines.append(f"| {v['bvid']} | {v['title']} | {v['upload_date']} | {v['duration']}s | ⏳ |\n")
        
        return ''.join(lines)
```

---

### 2. 字幕抓取模块 (`transcribe/bilibili.py`)

```python
import requests
from typing import Optional

class BilibiliSubtitle:
    def __init__(self, config):
        self.session = requests.Session()
        self.cookies = config.get('bilibili_cookies')  # 可选，用于限流时
    
    def fetch_subtitle(self, bvid: str) -> Optional[dict]:
        """
        抓取 B 站字幕
        返回：{
            'success': bool,
            'subtitles': [{'from': 0.0, 'to': 5.0, 'content': '...'}],
            'source': 'ai' | 'manual' | None
        }
        """
        # 1. 获取视频播放页
        # 2. 提取 subtitle_url
        # 3. 下载字幕 JSON
        # 4. 解析为时间戳 + 文本
        
        pass
    
    def has_ai_subtitle(self, bvid: str) -> bool:
        """检查是否有 AI 生成字幕"""
        # 通过 API 检查字幕来源
        pass
```

**B 站字幕 API 参考**:
```
https://api.bilibili.com/x/player/wbi/v2?bvid={bvid}
返回字幕列表，包含 subtitle_url
```

---

### 3. 本地 ASR 模块 (`transcribe/asr.py`)

```python
from faster_whisper import WhisperModel

class LocalASR:
    def __init__(self, config):
        self.model = WhisperModel(
            config['model_size'],  # "medium" 或 "large-v3"
            device="cuda",
            compute_type="float16"
        )
    
    def transcribe(self, video_path: str) -> dict:
        """
        本地转录视频
        返回：{
            'success': bool,
            'segments': [{'start': 0.0, 'end': 5.0, 'text': '...'}],
            'language': 'zh'
        }
        """
        segments, info = self.model.transcribe(
            video_path,
            language="zh",
            word_timestamps=False
        )
        
        return {
            'success': True,
            'segments': [
                {'start': s.start, 'end': s.end, 'text': s.text}
                for s in segments
            ],
            'language': info.language
        }
```

---

### 4. 文本清洗模块 (`process/cleaner.py`)

```python
import re
from llm_client import LLMClient  # 你的 LLM 封装

class TextCleaner:
    def __init__(self, config, llm_client: LLMClient):
        self.llm = llm_client
        self.config = config
    
    def clean(self, raw_text: str, context: dict = None) -> str:
        """
        清洗口语化文本
        - 去除重复、口误
        - 修正断句
        - 标准化术语
        """
        # 规则清洗
        text = self._rule_based_clean(raw_text)
        
        # LLM 优化
        if self.config.get('use_llm_clean'):
            text = self._llm_enhanced_clean(text, context)
        
        return text
    
    def _rule_based_clean(self, text: str) -> str:
        # 去除语气词
        text = re.sub(r'[呃嗯啊这个那个]+', '', text)
        # 去除重复
        text = re.sub(r'(.{2,})\1+', r'\1', text)
        # 标准化标点
        text = re.sub(r'[,.]{2,}', '.', text)
        return text
    
    def _llm_enhanced_clean(self, text: str, context: dict) -> str:
        prompt = self._load_prompt('clean_prompt.txt')
        response = self.llm.generate(prompt, variables={'text': text, 'topic': context.get('title')})
        return response
```

**clean_prompt.txt 示例**:
```
你是一个专业的文字编辑，负责将视频转录文本整理成可读的文章。

要求：
1. 去除口语化的重复、口误、语气词
2. 修正断句，使段落流畅
3. 保持原意，不要添加或删减关键信息
4. 专业术语保持原样

原始文本：
{{text}}

视频主题：
{{topic}}

请输出整理后的文本：
```

---

### 5. Obsidian 笔记生成模块 (`obsidian/note.py`)

```python
import os
from datetime import datetime
from pathlib import Path

class ObsidianNote:
    def __init__(self, config):
        self.vault_path = Path(config['obsidian_vault_path'])
        self.template = self._load_template(config['note_template'])
    
    def create_note(self, video_info: dict, content: str, keywords: list[str]) -> str:
        """
        创建 Obsidian 笔记
        返回：笔记文件路径
        """
        # 生成文件名
        filename = self._sanitize_filename(video_info['title'])
        filepath = self.vault_path / "Videos" / f"{filename}.md"
        
        # 生成 YAML Frontmatter
        frontmatter = self._generate_frontmatter(video_info, keywords)
        
        # 生成内容
        body = self._format_content(content, video_info)
        
        # 写入文件
        filepath.parent.mkdir(parents=True, exist_ok=True)
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(frontmatter + '\n' + body)
        
        return str(filepath)
    
    def _generate_frontmatter(self, video_info: dict, keywords: list[str]) -> str:
        return f"""---
type: video-note
source: bilibili
bvid: {video_info['bvid']}
title: {video_info['title']}
url: https://www.bilibili.com/video/{video_info['bvid']}
upload_date: {video_info['upload_date']}
duration: {video_info.get('duration', 0)}
tags: [{', '.join(keywords)}]
created: {datetime.now().isoformat()}
---
"""
    
    def _format_content(self, content: str, video_info: dict) -> str:
        # 按段落分段，添加时间戳（如果有）
        # 生成关键词双链 [[keyword]]
        return content
    
    def _sanitize_filename(self, title: str) -> str:
        # 移除非法字符
        return re.sub(r'[<>:"/\\|?*]', '', title)[:50]
```

---

### 6. 双链生成模块 (`obsidian/link.py`)

```python
import re

class LinkGenerator:
    def __init__(self, config, llm_client: LLMClient):
        self.llm = llm_client
        self.existing_notes = self._scan_vault(config['obsidian_vault_path'])
    
    def extract_keywords(self, text: str, context: dict) -> list[str]:
        """用 LLM 提取关键词"""
        prompt = self._load_prompt('keyword_prompt.txt')
        response = self.llm.generate(prompt, variables={'text': text[:2000], 'topic': context['title']})
        # 解析返回的关键词列表
        return response
    
    def create_backlinks(self, content: str, keywords: list[str]) -> str:
        """
        将关键词转换为双链
        - 如果知识库中已有该主题的笔记，链接过去
        - 否则创建占位链接
        """
        for keyword in keywords:
            # 查找现有笔记
            existing = self._find_existing_note(keyword)
            if existing:
                content = content.replace(keyword, f'[[{existing}]]')
            else:
                content = content.replace(keyword, f'[[{keyword}]]')
        return content
    
    def _scan_vault(self, vault_path: str) -> dict[str, str]:
        """扫描现有笔记，建立关键词 -> 文件名映射"""
        mapping = {}
        for md_file in Path(vault_path).rglob('*.md'):
            # 从文件名和标签提取关键词
            # ...
        return mapping
```

---

## ⚙️ 配置文件示例 (`config/config.yaml`)

```yaml
# 基础配置
obsidian_vault_path: "D:/workspace/obsidian-vault"
output_folder: "Videos"
cache_db_path: "data/cache.db"

# B 站配置
bilibili:
  cookies_path: "cookies/bilibili_cookies.txt"  # 可选，用于绕过限流
  subtitle_priority: true  # 优先使用 B 站字幕

# ASR 配置
asr:
  model_size: "medium"  # tiny, base, small, medium, large-v3
  device: "cuda"  # cpu 或 cuda
  language: "zh"

# 处理配置
processing:
  max_concurrent: 5  # 最大并发数
  retry_attempts: 3
  timeout_seconds: 300

# LLM 配置（用于清洗和关键词提取）
llm:
  provider: "dashscope"  # 或其他
  model: "qwen-plus"
  api_key_env: "DASHSCOPE_API_KEY"

# 日志
logging:
  level: "INFO"
  file: "data/processor.log"
```

---

## 🚀 使用流程

### 步骤 1: 初始化
```bash
cd video-transcribe
pip install -r requirements.txt
python -m src.main --init  # 创建数据库和目录结构
```

### 步骤 2: 发送任务（通过 OpenClaw 或 CLI）
```bash
# CLI 方式
python -m src.main --channel "https://space.bilibili.com/123456"

# 或通过 OpenClaw 消息触发
# (在 OpenClaw 中配置 webhook 或消息监听)
```

### 步骤 3: 查看进度
```bash
# 查看 task.md
cat data/task.md

# 查看日志
tail -f data/processor.log
```

### 步骤 4: 在 Obsidian 中查看
打开 Obsidian，导航到 `Videos/` 文件夹，使用 Dataview 查询：

```dataview
TABLE upload_date, duration, tags
FROM "Videos"
WHERE type = "video-note"
SORT upload_date DESC
```

---

## 🔄 增量更新机制

```python
class IncrementalProcessor:
    def __init__(self, cache_db: SQLiteCache):
        self.db = cache_db
    
    def get_last_processed_date(self, channel_id: str) -> str:
        """获取频道最后处理的视频日期"""
        record = self.db.query(
            "SELECT MAX(upload_date) as last_date FROM videos WHERE channel_id = ?",
            (channel_id,)
        )
        return record['last_date'] or '1970-01-01'
    
    def fetch_new_videos_only(self, channel_url: str) -> list[dict]:
        """只抓取新视频"""
        all_videos = self.metadata_fetcher.fetch_channel_videos(channel_url)
        last_date = self.get_last_processed_date(self._extract_channel_id(channel_url))
        
        new_videos = [
            v for v in all_videos 
            if v['upload_date'] > last_date
        ]
        return new_videos
```

---

## 🛡️ 错误处理与重试

```python
import asyncio
from functools import wraps

def retry(max_attempts=3, delay=1.0):
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            for attempt in range(max_attempts):
                try:
                    return await func(*args, **kwargs)
                except Exception as e:
                    if attempt == max_attempts - 1:
                        raise
                    logger.warning(f"Attempt {attempt+1} failed: {e}")
                    await asyncio.sleep(delay * (attempt + 1))
        return wrapper
    return decorator

class ErrorHandler:
    def __init__(self, error_log_path: str):
        self.error_log = Path(error_log_path)
    
    def log_error(self, bvid: str, error: Exception, stage: str):
        """记录失败的视频"""
        with open(self.error_log, 'a', encoding='utf-8') as f:
            f.write(f"{datetime.now().isoformat()} | {bvid} | {stage} | {str(error)}\n")
    
    def get_failed_videos(self) -> list[dict]:
        """获取所有失败记录，用于手动重试"""
        # 解析 error.log
        pass
```

---

## 📦 requirements.txt

```txt
# 核心依赖
yt-dlp>=2024.0.0
bilibili-api-python>=16.0.0
faster-whisper>=1.0.0

# 异步处理
aiohttp>=3.9.0
asyncio>=3.4.3

# 数据处理
pyyaml>=6.0
sqlite3  # Python 内置

# LLM 调用
dashscope>=1.14.0  # 阿里云百炼
# 或 openai>=1.0.0

# 工具
rich>=13.0.0  # 美化终端输出
tqdm>=4.66.0  # 进度条
```

---

## 🧪 测试计划

| 测试项 | 方法 | 预期结果 |
|--------|------|----------|
| 频道元数据抓取 | 使用已知频道 URL | 正确返回视频列表 |
| B 站字幕抓取 | 有字幕视频 vs 无字幕视频 | 有字幕返回内容，无字幕返回 None |
| ASR 转录 | 本地测试视频 | 转录准确率 > 85% |
| 文本清洗 | 人工检查清洗前后 | 可读性明显提升 |
| Obsidian 笔记创建 | 检查输出文件 | YAML 正确，双链生效 |
| 增量更新 | 重复运行同一频道 | 不重复处理旧视频 |
| 并发压力 | 50 视频并发处理 | 无崩溃，内存稳定 |

---

## 📈 性能优化建议

1. **并发控制**: 使用信号量限制同时处理的视频数（建议 3-5 个）
2. **CDN 加速**: B 站字幕下载可能慢，考虑使用代理
3. **GPU 加速**: ASR 使用 CUDA，速度提升 10x+
4. **批量操作**: Obsidian 文件写入可以批量，减少 IO
5. **缓存策略**: 字幕文本缓存，避免重复 LLM 调用

---

## 🔐 安全与合规

- **Cookies 管理**: B 站 cookies 不要提交到 Git，使用 `.gitignore`
- **API 限流**: 添加请求间隔，避免被封 IP
- **版权注意**: 仅个人学习使用，不要公开传播转录内容

---

## 📞 与 OpenClaw 集成

在 OpenClaw 中配置命令触发：

```yaml
# OpenClaw 配置
commands:
  transcribe-video:
    description: "转录 B 站视频到 Obsidian"
    command: "python D:/workspace/video-transcribe/src/main.py --channel {{url}}"
    trigger: "当收到 B 站视频链接时"
```

或直接发消息给 OpenClaw：
```
处理这个频道：https://space.bilibili.com/xxxxx
```

---

## ✅ 开发 Checklist

- [ ] 搭建项目骨架
- [ ] 实现元数据抓取
- [ ] 实现 B 站字幕 API
- [ ] 集成 faster-whisper
- [ ] 文本清洗 LLM 提示词调优
- [ ] Obsidian 笔记模板设计
- [ ] 双链逻辑实现
- [ ] SQLite 缓存层
- [ ] 错误处理与日志
- [ ] 并发控制
- [ ] 测试与调优
- [ ] OpenClaw 集成

---

**版本**: v1.0  
**最后更新**: 2026-04-06  
**作者**: OpenClaw Assistant
