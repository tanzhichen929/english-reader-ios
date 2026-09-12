# 英语朗读 iOS（未签名 IPA 构建源码）

本地 WebView 界面 + Expo/React Native 原生 WebSocket 直连微软 Edge Neural TTS。无需电脑代理、付费 TTS Key 或在线网页服务器。固定 en-GB-SoniaNeural 英式英语。

- 生成列表后自动加载当前语速全部 MP3，内存缓存，三个并发请求。
- 语速为 0.8× / 1.0× / 1.2×。
- 点击条目播放，快速点击只播放最后一项。
- App 进入后台清空音频；再次进入前台会重新预加载。强制终止进程也会释放内存。
- 输入和语速通过原生 AsyncStorage 保留；清空内容会清除文本和缓存。
- 所有界面 JS/CSS 内置在 App 中；只有获取语音需要联网。

## 身份

新 Bundle ID：`com.personal.englishreader`。版本 `1.0.0`，构建号 `1`。均在 app.json 中修改，不沿用其他 App 身份。

## GitHub 私有仓库

建议在 tanzhichen929 账号下新建私有仓库 `english-reader-ios`。将本目录内容解压后上传到仓库根目录，尤其包含 `.github/workflows/ios-unsigned.yml`。**不要只把 ZIP 上传到仓库：Actions 不会自动解压源码。** 不需要把 node_modules、ios、android 或本地缓存上传。

进入 Actions → Build unsigned iOS IPA → Run workflow。

流程：锁定依赖安装 → 打包本地网页 → 类型检查与测试 → Expo iOS prebuild → Xcode Release iPhoneOS 构建，关闭签名 → 验证 App 身份及内置 JS → Payload 打包 → SHA-256。

下载 `EnglishReader-unsigned-运行号` artifact，解压得到 IPA、SHA-256 文件及 build-info.json。核对版本和 Bundle ID 后，使用你自己的签名工具签名安装。无 Apple 开发者凭证参与构建。未签名 IPA 无法直接安装。

GitHub macOS 构建使用账号自身的 Actions 配额。

## 本地开发 / 检查

Node.js 22、pnpm 11.19.0：

```sh
pnpm install --frozen-lockfile
pnpm run build:web
pnpm run typecheck
pnpm test
pnpm exec tsx scripts/test-live.ts
```

最后一条会请求真实微软语音，前面的单元测试不联网。iOS 编译需要 macOS / Xcode；Windows 不会产出可用的 iPhoneOS App。当前电脑依赖和下载缓存位于 D:\Codex。

## 实现位置

- web/：当前已确认的网页界面；native-bridge.js 处理 WebView 与原生通信。
- scripts/build-web.mjs：把网页打包为内置 HTML，使用 hash 路由和原生文本保存。
- src/edge.ts：微软在线语音协议，不引用 Node.js 服务端模块。
- src/nativeSpeech.ts：Expo Crypto + React Native 原生 WebSocket。
- App.tsx：WebView、原生请求桥接、生命周期清理、文本保存。
- scripts/package-ipa.py：校验 iPhoneOS、Bundle ID、版本、未签名及内置 JS 后打包 IPA。

微软 Edge 语音接口不是有 SLA 的 Azure 付费接口，可能变化。已在 Windows 对相同协议执行联网测试；React Native/iOS 原生网络、WebView 音频及签名安装仍必须以 GitHub macOS 构建结果和 iPhone 真机测试为准。没有宣称已生成或实测 IPA。

## 本次已完成验证

- TypeScript 类型检查通过。
- 9 项测试通过，覆盖逐行内容、缓存、并发、取消和协议输入处理。
- 微软直连协议实际返回 9,216 字节 MP3。
- Expo iOS 导出成功：601 模块、1.85 MB Hermes JavaScript 包，输出在 D 盘。
- 尚未执行 macOS/Xcode 编译，尚未生成 IPA，尚未进行 iPhone 真机测试。

D 盘可运行工作副本：D:\Codex\english-reader-ios。Windows 上建议直接从该目录开发，避免 Metro 跨盘目录联接限制。
