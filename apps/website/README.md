# 官网静态站

这个目录是独立静态官网，不依赖 `gateway` 服务，也不需要额外前端框架。

页面默认支持“无脚本兜底显示”：

- 直接双击 `index.html` 打开时，正文内容也应可见
- 脚本增强平台下载识别、移动导航、命令复制、文档目录定位和一次性轻入场
- 产品素材参考实际 Console 与移动 App 的结构，通过 AI 辅助替换私人内容，统一使用虚构的购物车演示任务；素材不是逐像素原始截图
- 手机首屏直接选择移动界面，桌面展示 Console 与手机叠加；FAQ 和下载二维码采用原生 `details`
- `prefers-reduced-motion: reduce` 下关闭入场、平滑滚动和过渡；没有锁定滚动、后台循环或常驻动画

## 文件说明

- `index.html`：官网首页，负责产品定位与页面分流
- `product.html`：项目介绍页
- `deploy/index.html`：部署总览页
- `deploy/windows.html`：Windows 部署页
- `deploy/macos.html`：macOS 部署页
- `deploy/linux.html`：Linux 部署页
- `styles/*.css`：基础设计令牌、共享组件、首页 `home.css`、产品页与文档页样式
- `app.js`：移动菜单、平台下载识别、命令复制、文档目录定位和轻量渐进增强
- `check-site.mjs`：零依赖静态校验，检查页面结构、本地资源与稳定发布入口
- `assets/qr-*.svg`：Android 与 iOS 稳定下载入口二维码
- `assets/rcodex-logo.png`：新版 rCodex `rC` App 图标位图资源，主要保留给 `apple-touch-icon`
- `assets/rcodex-logo-mark.svg`：新版 rCodex `rC` 图形标，供页面展示与 favicon 使用
- `assets/rcodex-logo-full.svg`：新版 rCodex 完整 `rC + rCodex` 标识，供后续品牌展示位复用
- `assets/console-product-demo*.webp`：Console 演示任务响应式素材
- `assets/mobile-product-demo*.webp`：移动会话演示任务响应式素材
- 素材生成记录：已随研发过程文档归档到本地，静态校验只依赖本目录内素材文件

## 内容来源

部署页面当前主要根据这些现有文档整理：

- `docs/deploy/user-manual.md`
- `docs/deploy/npm-gateway-deployment.md`
- `docs/deploy/windows-desktop-client.md`
- `docs/deploy/macos-desktop-client.md`

## 本地预览

在当前目录执行任意静态文件服务即可，例如：

```bash
python3 -m http.server 4173
```

然后访问：

```text
http://127.0.0.1:4173
```

## 静态校验

```bash
node check-site.mjs
```

官网不加载外部字体、外部脚本、WebGL 或大型前端框架。首屏关键资源上限 `700KiB`、首页全部资源上限 `1.2MiB`，静态校验保守地同时计入 `picture` 的全部候选。Console 大图不超过 `150KiB`，移动大图不超过 `100KiB`。当前首页关键资源约 `216KiB`、全部资源约 `285KiB`，这些是源文件体积上限，不代表线上延迟或真实网络传输量。

页面规模固定为六页，入场元素首次进入后解除观察；没有后台轮询、历史列表扫描或分页接口。图片预留尺寸、使用 WebP 和懒加载；CSS/JS 带更新标记，避免旧缓存导致样式与结构不一致。
