# beta.7 第一批 · 列表与正文读取实验（2026-12-26）

## 范围与证据等级

已核对 P910 同步的 3471359 帖（截至 12 月 25 日）。12 月 3 日 87 楼在家庭联通默认设置下经常刷新失败，Re:Source 正常。12 月 19 日 107 楼感到同环境读帖落后另外两款鸿蒙客户端，认可 NG 风格。没有可靠的逐楼安装版本、网络追踪或对照机，不能归因到某次发布。未提交原帖、账号或会话。

审查基于远端 5663366。旧 AppTest 1000005 以 beta.4 标签 ba8cf6b 作为源码代理，第二次准备的 AppTest 1000009 基于 beta.6.1 a102603c。后者已有宽屏布局和正文换行改进。两版读取器均等页面结束，均未限制隐藏 Web 的网络图片。beta.6.1、远端和本地 8a4bda7 的两个页面源码相同。未运行旧签名包，未假定用户已升级。本地未推送的渠道实验与记录独立保留，未带入本次远端差异。

## 请求到可见内容

- 首页 HomePage 选择版块、筛选和页码，forumWebController 加载带 oh_load 的 forumdisplay.php，CacheMode.Online 防止旧列表复用。详情 ThreadDetailPage.loadPage 通过 threadWebController 取 viewthread.php，保留 Web 默认缓存策略。控制器挂载与主动加载路径均复用现有状态机。会话和验证在 Web 环境，主文档没有改走匿名 HTTP。黑名单快照、发帖及写操作有各自的控制器。
- 两页只在当前请求的 onPageEnd 调用 runJavaScript。主框架失败和 30 秒看门狗仍生效。列表扫描链接、作者、分类和图标，详情按楼层根节点解析引用、文本、图片属性、附件、投票。字符串经 JSON 和页面身份、序号、登录及挑战检查，追加或替换行版本，交给 ArkUI List 和原有阅读定位逻辑。图片地址来自 DOM 属性，未依赖像素尺寸。原生头像、表情、预览、点击加载和原图入口未变。需要鉴权的独立图片路径 FourD4yAuthenticatedImageLoader 禁用 HTTP 缓存，连接/读取超时 20/30 秒，不推定与 Web 共享缓存。
- SDK web.d.ts 中 onlineImageAccess 默认 true。仅两个读取 Web 绑定 needsWebVerification，正常提取时不再预取网络图片，进入交互验证后允许网络图片。未改变登录、编辑、上传等其他 Web。ArkWeb 动态恢复、挑战页已失败图片能否重取、站点依赖图片 onload 的脚本均待验收。不能由本地实验推断线上超时根因。
- 交叉参考 [HiPDA·NG cb8a48e](https://github.com/GreenSkinMonster/hipda/tree/cb8a48e/hipda/src/main/java/net/jejer/hipda)，本地核对 ThreadListJob、ThreadDetailJob、OkHttpHelper、ThreadDetailCache 和 ThreadDetailFragment。Android NG 使用 OkHttp、Jsoup、按页缓存与 RecyclerView，正文请求 FORCE_NETWORK，部分辅助请求 PREFER_CACHE。解析 HTML 无须等待浏览器图片。借鉴其分离思路，保留本项目会话、实时刷新和验证逻辑。未取得可核验的 Re:Source 源码或同机运行条件，107 楼未指明对照产品。无跨客户端排名。

## 外网失败样本

Windows 上四次独立 curl.exe 匿名 GET，输出丢弃，不跟随跳转。均为 HTTP 500、1284 字节。单位 ms，DNS 为 time_namelookup，TCP、TLS 为 connect、appconnect 相邻差，等待为 starttransfer 减 pretransfer，传输为 total 减 starttransfer。代理、链路、服务端均可能贡献耗时，不能等同于服务端计算时间。

|序号|DNS|TCP|TLS|首字节等待|传输|总计|
|---|---:|---:|---:|---:|---:|---:|
|1|7.29|12.45|1546.78|344.30|0.06|1910.96|
|2|7.09|0.56|869.95|301.47|1.94|1181.10|
|3|6.41|0.52|857.89|289.90|0.07|1154.87|
|4|6.23|0.58|1065.76|299.92|1.74|1374.33|

~~~powershell
curl.exe -sS -o NUL --max-time 12 -w "%{http_code} %{time_namelookup} %{time_connect} %{time_appconnect} %{time_pretransfer} %{time_starttransfer} %{time_total} %{size_download}" "https://www.4d4y.com/forum/viewthread.php?tid=3471359"
~~~

## 可复现实验

在带两个历史标签的仓库根目录运行。测试依赖隔离于 build，不进入客户端。脚本只在回环地址提供合成数据，将论坛 URL 作为提取函数的 location 参数。读取仓库及两个标签的真实 JS 提取脚本，仅在可信源码上运行。

~~~powershell
npm install --prefix build/perf-run playwright-core@1.66.1 --ignore-scripts --no-audit --no-fund
$env:NODE_PATH="$PWD/build/perf-run/node_modules"
node scripts/benchmark-reader.cjs 5 | Set-Content build/perf-run/results.json -Encoding ascii
~~~

每组 30 行，每版 5 次，轮转顺序。Edge 中以 CSP 模拟 Web 图片策略，用 load 近似 onPageEnd。普通 HTML 分段延时 15+5 ms，每张小 PNG 延时 60 ms。slow 改为 180+120 和 320 ms，未模拟丢包。first 单独新启浏览器，hot 预热同地址图片，list 和 page2 先导航无图文档再取新列表或第二页。没有模拟 ArkUI 追加或真实磁盘冷启动。

[原始样本](BETA7_SAMPLES.csv) 的 index 0/1/2 对应旧版、beta.6.1、候选。launch、setup 单独记录进程和上下文准备。dns、tcp、wait、transfer 来自 Navigation Timing。domTail 是传输结束到 DOMContentLoaded 结束的尾段，HTML 解析与传输重叠。tail 是其后到 load 结束。ready 从导航开始到提取和 JSON.parse 完成，含自动化调度，排除 launch、setup。paint 是另一页插入文字到双动画帧的时间。visibleMs 是随后另页同上下文加载并解码全部图片的时间。共享浏览器缓存可能高估预热好处。两者都只是代理指标。没有 ArkUI 首帧、手机图片解码或真实首屏测量。测试期间另有本地构建和回放负载，小差异不作统计推断。

### 中位数（毫秒）

Windows，Node 22.19.0，Edge 159.0.4402.78。三列 ready 之后各格为 beta.6.1 / 候选。每场景三个版本全部 15 份 JSON 的 SHA-256 相同。候选读取页网络图请求均为零。新进程启动中位数分别 323.2、312.5、320.0 ms。

|场景|旧 ready|6.1 ready|候选 ready|尾部等待|提取|文字双帧|后续图加载解码|
|---|---:|---:|---:|---:|---:|---:|---:|
|text|91.7|82.5|85.8|0.6/0.6|4.5/5.1|21.7/25.7|0/0.1|
|first|291.6|307.9|216.1|78.2/1.6|6.2/6.2|94.7/73.9|5.8/72.3|
|hot|84.9|79.6|74.2|0.4/0.7|3.9/3.8|23.9/19.4|3.7/4.2|
|list|185.3|200.2|63.1|136.1/1.2|2.2/2.5|17.5/17.9|9.3/148.5|
|page2|117.1|141.2|91.2|68.4/1.2|3.9/4.8|20.4/22.8|6.2/70.2|
|heavy|463.2|466.4|72.1|408.2/2.1|3.9/5.5|17.1/20.3|19.9/429.7|
|slow|1006.3|1014.4|354|673.1/22.7|3.4/3.4|21.8/16.5|6.7/666.1|

场景依次为纯文字、冷进程首读 4 图、热缓存 4 图、刷新列表 12 图、翻页 6 图、多图 36 张、延时网络 12 图。五次中位数不能推断长尾。纯文字略慢，热缓存差异小。多图和延时网络的主要可消除等待发生在 DOM 就绪后，提取只花数毫秒。本轮只让内容先到，图片等待可能后移。尤其在共用缓存的模拟下，36 图后续加载从 19.9 增至 429.7 ms。不能据此承诺所有图片更快、流量一定下降或用户反馈已解决。合成列表图片模拟资源成本，未模拟真实头像映射。未更改图质、图数、正文、NG 样式或双栏。

### 回归与 P910 审查

在独立审查工作树用公开 build-profile.example.json5 生成本地无签名配置，使用 DevEco 自带工具及 SDK。运行命令如下。

~~~powershell
ohpm install --all
node entry/src/test/node/run-regressions.cjs "$env:DEVECO_SDK_HOME/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript/lib/typescript.js"
hvigorw.bat --mode module -p product=default -p buildMode=release assembleHap --no-daemon
hvigorw.bat --mode module -p product=default -p buildMode=release test --no-daemon
~~~

依赖安装成功。Node 62/62 套件，含读取 Web 绑定范围和验证状态静态守卫、正文提取、列表、导航及宽屏回归。Hypium 101/101，失败和错误均为零。无签名 Release 构建成功（44.557 秒），HAP SHA-256 为 17634269D9F1C6BD1FB3AD4AF8A752713AB20DF5078D02177DB871799AFB78B2，仅本地检查。仍有 CollectionCacheStore、GitHubUpdateService、ImageViewerPage 和 Index 的 ArkTS 警告以及未混淆、未签名提示。版本字段保留 beta.6.1 / 1000008。未触碰 AppTest 配置或设备。

1. 复查两个 Web 的绑定、生产脚本和 CSP 模型差异。对照 CSV 按 name、index 取中位数。先验证图片开关在目标 SDK 生效，再考虑合并。
2. 仅在获授权测试机，按原签名渠道分别测试旧 AppTest、6.1 和候选。固定同一账号、版块、帖子、图片偏好和网络，交替重复至少 10 次，分冷启动、热缓存、刷新、翻页、长图帖、家庭联通及受控弱网。可获得其他客户端时按相同条件计时。记录中位数、尾部和超时数，失败单列。
3. 用 DevEco Profiler 或测试构建记录进程启动、loadUrl、导航各阶段、onPageEnd、JS 往返、状态提交、首个可读帧、首图和全部可见图完成。只保留匿名耗时与状态码。查明 500、DNS/TLS、主文档和子资源各自对超时的贡献。若 ArkWeb 不等待图片或首图明显退化，撤回对应绑定并重新测量。
4. 覆盖安全验证转入、图片重取、返回重试、登录过期、弱网取消与过期回调。对照楼层数、引用、头像、表情、缩略图、原图、鉴权附件、阅读锚点、折叠切换和平板双栏。任何丢失内容、挑战阻塞或交互回归均阻止合并。以上真机项目未执行。后续批次与分发独立推进。
