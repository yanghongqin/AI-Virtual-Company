# OpenClaw AI 虚拟公司版

基于 [OpenClaw](https://github.com/openclaw/openclaw) 二次开发的 AI 虚拟公司定制版。

## 🎯 这是什么？

**"Sean 是老板，LLM 是员工"** 的多智能体协作系统。

让多个 AI 角色协同工作，帮你完成复杂任务。

## 🐹 核心角色

| 角色 | 职责 | 模型 |
|------|------|------|
| 花枝鼠 | CEO 秘书，任务调度 | GLM-5 |
| 执法部 | 追责、降权 | GLM-5 |
| 财务部 | 成本控制 | Qwen |
| 程序员 | 代码实现 | Qwen-Coder |
| 分析师 | 数据分析 | MiniMax |
| 研究员 | 信息搜集 | Kimi |
| 测试员 | 测试验证 | Qwen |

## 🚀 快速开始

### 1. Clone 仓库

```bash
git clone https://github.com/younghq-ops/openclaw.git
cd openclaw
```

### 2. 安装依赖

```bash
npm install
# 或
pnpm install
```

### 3. 配置模型

编辑 `ai-company/openclaw.json`，配置你的模型 API。

### 4. 启动

```bash
npm run gateway
```

## 📁 目录结构

```
openclaw/
├── ai-company/           # AI 虚拟公司定制
│   ├── AGENTS.md         # 角色定义
│   ├── ARCHITECTURE.md   # 系统架构
│   ├── company.yaml      # 公司配置
│   ├── openclaw.json     # OpenClaw 配置
│   ├── memory/           # 记忆目录
│   ├── 执法部/           # 执法部角色
│   └── 档案室/           # 数据存储
├── src/                  # OpenClaw 源码
├── extensions/           # 扩展
└── skills/               # 技能
```

## 🔧 功能特性

- ✅ 多智能体协作
- ✅ 任务自动调度
- ✅ 成本控制
- ✅ 追责机制
- ✅ 飞书集成

## 📖 原版文档

查看 [OpenClaw 官方文档](https://docs.openclaw.ai) 了解更多。

## 📜 License

MIT License

---

**Fork from [OpenClaw](https://github.com/openclaw/openclaw)**