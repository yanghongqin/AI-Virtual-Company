# AI 虚拟公司桌面客户端技术方案调研报告

> 调研时间：2026-04-04  
> 调研人员：研究员（kimi-k2.5）  
> 项目：AI-Virtual-Company_v2（OpenClaw 定制版）

---

## 1. 执行摘要

本项目是 OpenClaw 的 AI 虚拟公司定制版，核心功能包括档案室检索、Agent 评分、执法部联动和飞书集成。当前已具备 macOS 原生应用（Swift）、iOS 应用和 Android 应用，但缺少 Windows/Linux 桌面客户端。

**推荐方案**：使用 **Tauri v2** 构建跨平台桌面客户端，复用现有 Web 技术栈（TypeScript/Node.js），同时保留本地 LLM 调用和数据库能力。

---

## 2. 技术栈对比分析

### 2.1 主流方案对比表

| 方案 | 优点 | 缺点 | 适用场景 | 推荐指数 |
|------|------|------|---------|---------|
| **Tauri v2** | • 体积极小（~10MB）<br>• 内存占用低（Rust 后端）<br>• 安全沙箱设计<br>• 支持移动端（iOS/Android）<br>• 可用现有 TS/JS 代码 | • Rust 学习曲线<br>• 生态较 Electron 小<br>• 插件生态仍在成长 | 轻量级跨平台应用 | ⭐⭐⭐⭐⭐ |
| **Electron** | • 生态最成熟<br>• 大量现成资源<br>• 完全兼容现有 Web 技术<br>• 调试工具完善 | • 体积大（150MB+）<br>• 内存占用高<br>• 启动慢<br>• 安全更新依赖 Chromium | 需要丰富 UI 的大型应用 | ⭐⭐⭐⭐ |
| **Flutter Desktop** | • 跨平台（含移动端）<br>• UI 性能优秀<br>• 热重载开发体验好 | • Dart 语言学习成本<br>• 桌面生态不如移动端<br>• 需重写大量逻辑 | 需要移动端同步的应用 | ⭐⭐⭐ |
| **NW.js** | • 类似 Electron 但更轻量<br>• 启动较快 | • 社区较小<br>• 文档不完善<br>• 更新频率低 | 轻量级应用 | ⭐⭐⭐ |
| **原生开发**<br>(WinUI3/macOS/Linux) | • 性能最佳<br>• 原生体验<br>• 系统级功能完整 | • 开发成本高<br>• 不跨平台<br>• 需多团队维护 | 高性能需求应用 | ⭐⭐ |

### 2.2 针对本项目的专项评估

#### 项目需求分析

| 需求维度 | 本项目情况 | 技术影响 |
|---------|-----------|---------|
| **离线运行** | ✅ 需要（本地 LLM + 本地数据库） | 需要本地运行时支持 |
| **系统级集成** | ✅ 需要（托盘、通知、文件系统） | 需要原生 API 访问能力 |
| **UI 复杂度** | 中等（聊天界面 + 设置面板 + Canvas） | Web 技术完全胜任 |
| **移动端同步** | 可选（已有原生 iOS/Android） | 非必须，但 Tauri 支持 |
| **团队技术栈** | TypeScript + Node.js | 优先选择 Web 技术方案 |
| **安装包大小** | 希望小巧便携 | 排除 Electron |

#### 各方案适配度评分

| 方案 | 离线支持 | 系统集成 | UI 开发 | 技术栈匹配 | 包大小 | 综合评分 |
|------|---------|---------|--------|-----------|--------|---------|
| **Tauri v2** | 9/10 | 8/10 | 9/10 | 10/10 | 10/10 | **9.2/10** |
| **Electron** | 9/10 | 9/10 | 10/10 | 10/10 | 4/10 | **8.4/10** |
| **Flutter** | 8/10 | 7/10 | 9/10 | 4/10 | 8/10 | **7.2/10** |
| **NW.js** | 8/10 | 7/10 | 8/10 | 9/10 | 6/10 | **7.6/10** |
| **原生开发** | 10/10 | 10/10 | 7/10 | 3/10 | 9/10 | **7.8/10** |

---

## 3. 推荐方案：Tauri v2

### 3.1 推荐理由

1. **技术栈完美匹配**
   - 前端使用现有 TypeScript/React/Vue 代码
   - 后端通过 Rust 调用 Node.js 运行时（或内嵌）
   - 可直接复用 OpenClaw 的核心逻辑

2. **体积优势明显**
   - 相比 Electron 减少 90%+ 体积
   - 适合分发和自动更新

3. **安全架构**
   - 默认沙箱隔离
   - 显式权限声明（capabilities）
   - 符合企业安全要求

4. **移动端扩展性**
   - Tauri v2 支持 iOS/Android
   - 未来可统一移动端和桌面端代码

5. **已有成功先例**
   - Cursor、GitButler、Spacedrive 等使用 Tauri
   - 社区活跃度持续增长

### 3.2 Tauri v2 新特性（与本项目相关）

| 特性 | 说明 | 本项目应用 |
|------|------|-----------|
| **多窗口管理** | 更好的窗口控制 API | 多 Agent 独立窗口 |
| **移动平台支持** | iOS/Android 构建 | 未来移动端统一方案 |
| **改进的 IPC** | 更快的进程通信 | 前后端高效通信 |
| **插件系统** | 更简洁的插件开发 | 飞书/系统通知集成 |
| **Sidecar 支持** | 打包外部二进制 | 内嵌 Node.js/LLM 运行时 |

---

## 4. 架构设计方案

### 4.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                      桌面客户端 (Tauri)                       │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                 前端层 (WebView)                     │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌────────────────┐ │   │
│  │  │  聊天界面   │ │  档案室检索 │ │   Canvas 渲染  │ │   │
│  │  │  (React)    │ │  (TS)       │ │   (WebGL)      │ │   │
│  │  └─────────────┘ └─────────────┘ └────────────────┘ │   │
│  └─────────────────────────────────────────────────────┘   │
│                          │                                  │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              Tauri Core (Rust)                      │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌────────────────┐ │   │
│  │  │   IPC 层    │ │  系统 API   │ │   插件系统     │ │   │
│  │  │             │ │  (托盘/通知)│ │                │ │   │
│  │  └─────────────┘ └─────────────┘ └────────────────┘ │   │
│  └─────────────────────────────────────────────────────┘   │
│                          │                                  │
└──────────────────────────┼──────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│                    Sidecar 进程                              │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              Node.js 运行时 (Sidecar)               │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌────────────────┐ │   │
│  │  │ OpenClaw    │ │  本地 LLM   │ │   本地数据库   │ │   │
│  │  │ 核心逻辑    │ │  (llama.cpp)│ │ (SQLite/Vec)   │ │   │
│  │  └─────────────┘ └─────────────┘ └────────────────┘ │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 模块详细设计

#### 前端层

| 模块 | 技术选型 | 说明 |
|------|---------|------|
| UI 框架 | React 18 + TypeScript | 复用现有代码 |
| 状态管理 | Zustand / Jotai | 轻量级状态管理 |
| 样式方案 | Tailwind CSS | 快速开发 |
| Canvas 渲染 | HTML5 Canvas / WebGL | 复用现有 A2UI |
| 图标 | Lucide React | 轻量图标库 |

#### Tauri Core 层

| 模块 | 功能 | Tauri API |
|------|------|-----------|
| 窗口管理 | 多窗口、窗口状态保存 | `tauri::window` |
| 系统托盘 | 托盘图标、右键菜单 | `tray-icon` plugin |
| 系统通知 | 原生通知推送 | `notification` plugin |
| 文件系统 | 配置文件、日志存储 | `fs` plugin |
| 全局快捷键 | 快速唤醒 | `global-shortcut` plugin |
| 自动更新 | OTA 更新 | `updater` plugin |
| 深度链接 | 飞书 OAuth 回调 | `deep-link` plugin |

#### Sidecar 层

| 组件 | 说明 | 打包方式 |
|------|------|---------|
| Node.js Runtime | 运行 OpenClaw 核心 | 内嵌 node 二进制 |
| LLM Runtime | llama.cpp / node-llama-cpp | 作为资源文件 |
| 本地数据库 | SQLite + sqlite-vec | 数据目录 |
| 配置文件 | YAML/JSON 配置 | 应用目录 |

### 4.3 通信方案

#### IPC 通信（前端 ↔ Rust）

```typescript
// 前端调用 Rust 命令
import { invoke } from '@tauri-apps/api/core';

// 调用系统通知
await invoke('show_notification', {
  title: 'AI 虚拟公司',
  body: '任务已完成'
});

// 调用文件系统
await invoke('read_config');
```

```rust
// Rust 端实现
#[tauri::command]
fn show_notification(title: String, body: String) {
    // 调用系统通知 API
}
```

#### Sidecar 通信（Rust ↔ Node.js）

| 方案 | 适用场景 | 实现方式 |
|------|---------|---------|
| **HTTP/WebSocket** | 高频双向通信 | Node.js 启动本地服务，Rust 通过 HTTP 调用 |
| **Stdio** | 简单命令交互 | 启动 Node.js 进程，通过 stdin/stdout 通信 |
| **Unix Socket** | 本地高性能通信 | Unix domain socket / Windows named pipe |

**推荐方案**：HTTP + WebSocket
- Node.js Sidecar 启动本地 HTTP 服务（如 localhost:18789）
- WebSocket 用于实时推送（Agent 状态更新）
- 与现有 OpenClaw Gateway 架构保持一致

---

## 5. 实施路线图

### 阶段一：基础框架（2-3 周）

| 任务 | 工作量 | 产出 |
|------|--------|------|
| 初始化 Tauri v2 项目 | 1d | 可运行的空壳应用 |
| 配置 Sidecar Node.js | 3d | Node.js 打包进应用 |
| 基础 IPC 通信 | 2d | 前后端通信 Demo |
| 窗口管理 | 2d | 多窗口支持 |
| 系统托盘 | 2d | 托盘图标和菜单 |
| 自动更新 | 3d | OTA 更新机制 |

### 阶段二：核心功能集成（3-4 周）

| 任务 | 工作量 | 产出 |
|------|--------|------|
| OpenClaw Gateway 集成 | 5d | 本地 Gateway 启动 |
| 聊天界面迁移 | 5d | 复用现有 UI 组件 |
| 档案室检索界面 | 3d | Bundle Search UI |
| Canvas 渲染集成 | 5d | A2UI 嵌入 |
| 本地 LLM 调用 | 3d | 离线推理支持 |
| 本地数据库 | 3d | SQLite/Vec 集成 |

### 阶段三：系统级功能（2 周）

| 任务 | 工作量 | 产出 |
|------|--------|------|
| 系统通知 | 2d | 原生通知 |
| 全局快捷键 | 2d | 快速唤醒 |
| 文件系统访问 | 2d | 配置/日志管理 |
| 深度链接 | 3d | 飞书 OAuth |
| 开机自启 | 2d | 系统启动项 |

### 阶段四：优化与发布（2 周）

| 任务 | 工作量 | 产出 |
|------|--------|------|
| 性能优化 | 3d | 启动速度 < 3s |
| 打包测试 | 3d | Win/Mac/Linux 安装包 |
| 签名与公证 | 2d | 可信应用分发 |
| 文档编写 | 2d | 用户/开发文档 |

### 总时间估算

- **MVP 版本**：6-8 周
- **完整版本**：10-12 周
- **团队配置**：2 名前端 + 1 名 Rust 开发（或学习中的前端）

---

## 6. 风险评估与应对

### 6.1 技术风险

| 风险 | 概率 | 影响 | 应对措施 |
|------|------|------|---------|
| Tauri v2 稳定性问题 | 中 | 高 | 跟踪官方 issue，准备降级到 v1 方案 |
| Rust 学习曲线 | 高 | 中 | 使用 Tauri 的 JS API 封装，减少直接写 Rust |
| Node.js Sidecar 打包复杂 | 中 | 中 | 参考 Tauri 官方 sidecar 示例，使用 nexe/pkg 打包 |
| 本地 LLM 性能问题 | 中 | 高 | 提供云端 LLM 回退方案 |
| Canvas/WebGL 兼容性 | 低 | 中 | 充分测试，准备降级到 2D Canvas |

### 6.2 项目风险

| 风险 | 概率 | 影响 | 应对措施 |
|------|------|------|---------|
| 开发周期延长 | 中 | 中 | 分阶段交付，优先核心功能 |
| 与现有 macOS 应用冲突 | 低 | 高 | 明确产品定位（Tauri 版面向 Win/Linux） |
| 用户接受度 | 中 | 中 | 保留 Web 版本作为备选 |

### 6.3 备选方案

如果 Tauri v2 遇到不可克服的问题，备选方案：

1. **降级到 Tauri v1**：稳定性更高，但缺少移动端支持
2. **使用 Electron**：团队熟悉，生态成熟，接受体积代价
3. **继续使用现有方案**：完善 Web 版本 + 现有原生 macOS 应用

---

## 7. 与现有架构的整合

### 7.1 与 OpenClaw Gateway 的关系

```
┌─────────────────────────────────────────────────────────────┐
│                    现有架构（服务器/云端）                    │
│  ┌─────────────┐    ┌─────────────┐    ┌────────────────┐  │
│  │   Gateway   │───▶│   Agents    │───▶│  LLM APIs      │  │
│  │   (Node.js) │    │             │    │  (OpenAI/etc)  │  │
│  └─────────────┘    └─────────────┘    └────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼ 可选：云端部署
┌─────────────────────────────────────────────────────────────┐
│                  桌面客户端架构（本地优先）                   │
│  ┌─────────────┐    ┌─────────────┐    ┌────────────────┐  │
│  │   Tauri     │───▶│  Embedded   │───▶│  Local LLM     │  │
│  │   (UI)      │    │  Gateway    │    │  (llama.cpp)   │  │
│  └─────────────┘    │  (Node.js)  │    └────────────────┘  │
│                     └─────────────┘                         │
└─────────────────────────────────────────────────────────────┘
```

### 7.2 代码复用策略

| 现有模块 | 复用方式 | 工作量 |
|---------|---------|--------|
| Gateway 核心逻辑 | 作为 Sidecar 打包 | 中（需适配本地环境） |
| UI 组件 (React) | 直接迁移到 Tauri | 低 |
| A2UI Canvas | 嵌入 WebView | 低 |
| 飞书集成 | 复用现有 extension | 中 |
| Agent 系统 | 复用现有实现 | 低 |

### 7.3 与现有 macOS 应用的关系

**建议定位**：
- **macOS 原生应用**：继续使用 Swift 开发，追求最佳体验
- **Tauri 桌面客户端**：主要面向 Windows 和 Linux 用户
- **功能对等**：两套客户端功能保持一致

---

## 8. 技术细节补充

### 8.1 Tauri 配置示例

```json
// tauri.conf.json
{
  "productName": "AI-Virtual-Company",
  "version": "2.0.0",
  "identifier": "com.sean.ai-virtual-company",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:3000"
  },
  "app": {
    "windows": [
      {
        "title": "AI 虚拟公司",
        "width": 1200,
        "height": 800,
        "minWidth": 800,
        "minHeight": 600
      }
    ],
    "security": {
      "csp": "default-src 'self'; connect-src 'self' http://localhost:18789"
    }
  },
  "bundle": {
    "active": true,
    "targets": ["msi", "dmg", "appimage", "deb"],
    "icon": ["icons/32x32.png", "icons/128x128.png", "icons/icon.icns"]
  }
}
```

### 8.2 Sidecar 配置

```json
// 在 tauri.conf.json 中配置 sidecar
{
  "bundle": {
    "externalBin": ["binaries/node-gateway"]
  }
}
```

```rust
// Rust 中启动 sidecar
use tauri::Manager;

fn setup_sidecar(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let sidecar = app.shell().sidecar("node-gateway")?;
    let (mut rx, mut child) = sidecar
        .args(["--port", "18789"])
        .spawn()
        .expect("Failed to spawn sidecar");
    
    // 监听 sidecar 输出
    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            println!("Sidecar: {:?}", event);
        }
    });
    
    Ok(())
}
```

### 8.3 打包 Node.js 应用

使用 `pkg` 或 `nexe` 将 Node.js 应用打包为单个可执行文件：

```bash
# 使用 pkg
npm install -g pkg
pkg src/gateway/index.js --output binaries/node-gateway \
  --targets node18-win-x64,node18-macos-x64,node18-linux-x64
```

---

## 9. 结论与建议

### 9.1 核心结论

1. **推荐 Tauri v2** 作为桌面客户端技术方案
   - 完美匹配现有 TypeScript/Node.js 技术栈
   - 体积小巧，适合分发
   - 支持 Windows/Linux/macOS（可与现有 Swift 应用并存）

2. **架构设计要点**
   - 前端复用现有 React/TypeScript 代码
   - 后端通过 Sidecar 内嵌 Node.js 运行时
   - IPC 通信采用 HTTP + WebSocket

3. **实施周期**
   - MVP：6-8 周
   - 完整版：10-12 周

### 9.2 下一步行动

1. **技术验证**（1 周）
   - [ ] 创建 Tauri v2 原型项目
   - [ ] 验证 Sidecar Node.js 打包
   - [ ] 测试 IPC 通信性能

2. **架构设计评审**（3 天）
   - [ ] 与团队评审架构方案
   - [ ] 确定代码复用策略
   - [ ] 制定详细开发计划

3. **开发启动**
   - [ ] 搭建开发环境
   - [ ] 初始化 Tauri 项目
   - [ ] 按阶段实施路线图

### 9.3 资源需求

| 资源 | 数量 | 说明 |
|------|------|------|
| 前端开发 | 2 人 | React/TypeScript 经验 |
| Rust 开发 | 1 人 | 或愿意学习 Rust 的前端 |
| 测试 | 1 人 | 跨平台测试 |
| 设计 | 0.5 人 | UI/UX 调整 |

---

## 附录

### A. 参考资源

- [Tauri 官方文档](https://tauri.app/)
- [Tauri v2 迁移指南](https://tauri.app/start/migrate/)
- [Tauri Sidecar 示例](https://github.com/tauri-apps/tauri/tree/dev/examples/sidecar)
- [Awesome Tauri](https://github.com/tauri-apps/awesome-tauri)

### B. 竞品参考

| 产品 | 技术栈 | 特点 |
|------|--------|------|
| Cursor | Electron | AI 编辑器，功能丰富 |
| GitButler | Tauri | Git 客户端，体积小巧 |
| Spacedrive | Tauri | 文件管理器，跨平台 |
| LobeChat | Tauri | AI 聊天客户端 |

### C. 相关 Issue/PR

- [OpenClaw Desktop 讨论](https://github.com/openclaw/openclaw/discussions)
- [Tauri v2 发布说明](https://tauri.app/blog/)

---

*报告生成时间：2026-04-04*  
*报告版本：v1.0*