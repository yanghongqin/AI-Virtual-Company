# AI Virtual Company

🤖 **Autonomous AI Agent Framework for Building Self-Operating Virtual Companies**

一个基于 OpenClaw 的自主 AI 代理框架，用于构建自运营的虚拟公司系统。

---

## ✨ 特性

- 🧠 **多代理协作** - 支持多个 AI 代理协同工作
- 🔌 **OpenClaw 集成** - 无缝对接 OpenClaw 生态系统
- 📦 **模块化架构** - 灵活的插件化设计
- 🚀 **一键部署** - Docker + 脚本化部署支持
- 🔒 **安全优先** - 内置密钥检测和权限管理

---

## 🏗️ 架构概览

```
AI-Virtual-Company/
├── ai-company/              # 核心引擎
│   ├── src/                 # 源代码
│   ├── docs/                # 架构文档
│   └── tests/               # 测试用例
├── scripts/                 # 部署和运维脚本
├── docs/                    # 项目文档
└── packages/                # 共享包
```

### 核心组件

| 组件 | 说明 |
|------|------|
| **Orchestrator** | 代理编排和任务调度 |
| **Gateway** | API 网关和通信层 |
| **Tools** | 工具集和执行引擎 |
| **Storage** | 状态存储和检索 |
| **Skills** | 可扩展的技能系统 |

---

## 🚀 快速开始

### 前置要求

- Node.js 22+
- pnpm 8+
- Docker (可选，用于容器化部署)

### 安装

```bash
# 克隆项目
git clone https://github.com/yanghongqin/AI-Virtual-Company.git
cd AI-Virtual-Company

# 安装依赖
pnpm install

# 配置环境变量
cp .env.example .env
# 编辑 .env 填入你的 API 密钥

# 启动引擎
./scripts/engine-start.sh
```

### Docker 部署

```bash
docker-compose up -d
```

---

## 📖 文档

- [架构设计](./ai-company/docs/)
- [API 参考](./docs/)
- [部署指南](./scripts/README.md)

---

## 🛠️ 开发

```bash
# 运行测试
pnpm test

# 代码检查
pnpm lint

# 构建
pnpm build
```

---

## 🔐 安全

本项目使用 [detect-secrets](https://github.com/Yelp/detect-secrets) 进行密钥扫描：

```bash
# 更新密钥基线
detect-secrets scan --update .secrets.baseline
```

---

## 📄 许可证

MIT License - 详见 [LICENSE](./LICENSE)

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

---

## 📬 联系方式

- GitHub: [@yanghongqin](https://github.com/yanghongqin)
- 项目主页: https://github.com/yanghongqin/AI-Virtual-Company

---

<div align="center">

**Built with ❤️ using OpenClaw**

</div>
