# beta.7 第二批独立审查

基线为第一批 aff3874aa5e2e771f0ca8011eed8e6a085f73127。同步帖 3471359 截至 107 楼，未发现更新楼层。第一批获有条件通过，105 份数据可复算，证据限于文字提取提前。保留原有 onlineImageAccess 策略。联通刷新失败继续观察。

## 97 楼的输入问题

原反馈描述打字超过一定长度后不再显示。快速回复的 TextArea.onChange 将完整值写入 replyDraft，发送前 trim 清理边缘空白，转高级回复通过 initialDraft 传递内存草稿。没有发现按字数裁剪的逻辑。旧版非 inline TextArea 使用单参数 maxLines(6)，本地 SDK text_area.d.ts 的 maxLines 说明和 text_common.d.ts 的 MaxLinesMode 表明默认裁剪越界文本。可见行数取决于宽度、字号和换行。无法仅凭反馈确认用户当时所用构建。

改用 API 20 起提供的 SCROLL 模式，保留六行视口，滚动条自动显示。项目兼容 API 24。保留原输入控制器和选区、键盘避让及发送逻辑。

阅读侧由 getThreadExtractionScript 遍历楼层 DOM，parseThreadWebPayload 校验后交给 ArkUI 楼层列表。普通正文 Span 和无署名灰底正文没有行数上限。带来源引用仍按 NG 显示三行预览，有原帖定位入口。现有每楼 500 个内容块的校验与输入字符数无关，极端超过上限的网页仍可能被拒绝。没有修改论坛自身投稿限制。

## 104 楼与历史上传反馈

快速回复增加可见的“高级回复 · 添加图片”，点按和原有长按发送走同一个跳转方法。快捷发送仍独立。高级回复将选择按钮从顶部可滚动区域移至底部表情与发送之间，保留已选计数和顶部预览、移除功能。仍由 canSelectImageForUpload 检查登录、表单、上传能力和忙状态，用户明确点按后才进入已有系统选择器。

## 自动化证据

在独立工作树使用 DevEco Node 和 SDK TypeScript 运行以下命令。无签名构建使用公开模板。版本保留 1.0.0-beta.6.1，1000008，分发配置与数据模型未变。

~~~powershell
node entry/src/test/node/run-regressions.cjs "$env:DEVECO_SDK_HOME/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript/lib/typescript.js"
hvigorw.bat --mode module -p product=default -p buildMode=release assembleHap --no-daemon
hvigorw.bat --mode module -p product=default -p buildMode=release test --no-daemon
~~~

- Node 62/62。thread-content-layout 执行生产提取脚本和双层 JSON 转换，逐段比对 80 段正文、含 16000 个连续字符及中文末尾的引用、图片和后续长文本。quick-reply-lifecycle 运行实际路由构造和跳转方法，核对长草稿、空行、表情、普通和引用目标、提交中阻止跳转、重复进入和不自动发送。
- Hypium 101/101。宽屏、定位、上传与会话既有自动化回归通过。无签名 Release 成功，仍有 CollectionCacheStore、GitHubUpdateService、ImageViewerPage 和 Index 的编译警告。

## 真机记录

用户授权在 ALN-AL00（API 26）上首次安装对照包和同签覆盖候选。安装前当前用户应用列表没有同包名应用。beta.6.1 对照包由标签源码构建，候选包两个改动页面与提交 53c671abf953b7ec707af140ed37905d66570c11 逐文件比对一致。两包均使用原本地调试配置，构建成功。首次安装成功，启动至隐私选择页面。隐私选择和登录由机主本人完成。

待实测时使用同一版块和主题。记录操作到首段可读时间与图片逐步出现情况，下拉刷新并翻页，检查原阅读锚点。若进入安全验证，观察图片在重新开启网络图片后是否自动恢复、能否通过、返回读帖后能否再次加载。未触发验证时保留为待验。输入多行带末尾标记的离线草稿，比较第七行以后的可见性、反向滚动、转高级后末尾和引用目标，检查图片入口启用状态。测试不发送、不上传。
本次检查停在首次隐私选择。尚未执行候选覆盖、两版论坛浏览与草稿滚动对照，也未确认验证图片自动恢复。平板及折叠屏仅运行自动化回归。
