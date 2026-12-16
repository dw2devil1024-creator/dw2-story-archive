# DW2 · Story Archive

## 版权与使用限制 · PRIVATE PROJECT / ALL RIGHTS RESERVED

> **私人自用项目｜不授予公众使用或二次开发许可。**
>
> © 2026 **S.A. · DW2**。本仓库公开仅为托管，以及相关权利人自行维护、安装和更新之便。**公开可见不等于开放授权，亦不代表开源许可。**
>
> **未经相关权利人事先明确书面授权，第三方不得：**
> - 将本项目的原创代码、界面或资源用于自行安装运行或其他用途；
> - 超出 GitHub 平台条款允许的范围，复制、转载、镜像、重新打包或分发相关内容；
> - 修改、改编、移植、拆分、合并、提取模块，或据此进行二次开发；
> - 对外发布、重新发布、售卖、商业化或以其他名义提供本项目及其衍生版本；
> - 删除、篡改署名，或将他人的原创成果宣称为自己的作品。
>
> **保留所有权利。** 本仓库没有授予第三方上述行为的公共许可证。GitHub 服务条款允许的查看、站内 Fork 等行为，以及适用法律规定不得排除的例外，不受本声明限制。本声明只适用于相关权利人依法有权控制的原创部分，不撤销、不取代任何第三方代码或素材已经适用的许可及权利。
>
> *No public software license is granted. Unauthorized use, modification, derivative development, redistribution, and republication of rights-controlled original content are prohibited, subject to GitHub's Terms of Service, applicable law, and existing third-party licenses.*

A SillyTavern / TauriTavern character shelf and story archive.

> **DW2 · Story Archive**  
> by **S.A. · DW2**  
> Jointly created in the DW2 studio.

## 当前版本

**v1.7.20 · 搜索与分页对齐**

- 搜索图标与输入框使用同一网格垂直居中；分页三列统一居中对齐。
- 去掉每页数量选择器的额外箭头，保留原生选择功能。其他样式、功能与数据不修改。

**v1.7.19 · 存档内页与分页精修**

- 存档弹窗采用私人目录式刊头、编号、细分隔线和独立 SVG 操作图标，保留原透明材质、固定高度和内部列表滚动。
- 新聊天改称新故事；保留原生新建、编辑别名、删除确认、刷新与原生存档管理的回调。
- 分页使用 INDEX / 居中页码及箭头 / 无框每页数量选择器，保留页容量、翻页和记忆逻辑。
- 书架主页、Things 刊头、现有数据和原生设置不修改；需 TT 真机验收。

**v1.7.18 · 独立书架刊头**

- 仅书架主页在原筛选栏上方加入单行 The Private Library / Est. 2026 刊头；无额外底板和横线。
- 不覆盖 Things / TT 原刊头，不修改统计数字、卡片布局、封面和数据设置。

**v1.7.17 · 统计数字字体优先级修复**

- 统计数字单独排除 v1.6.2 强制 SC 规则，并在统计节点明确指定 Georgia，防止主题的高优先级规则覆盖；其他文字、刊头、布局和数据不动。

**v1.7.16 · Veil 刊头与数字修正**

- 移除书架对 Moments / Things 刊头的覆盖；原主题刊头及其配置完全由原模块管理。
- 角色卡统计数字严格采用 v0.6 预览的 Georgia 常规字重、紧字距，不修改其他字体。

**v1.7.15 · Veil 局部精修**

- 原版清透卡片、三列比例、现有壁纸与数据保持不变。
- 混搭 SVG 图标，文件夹入口去箭头，排序精简；角色卡统计数字使用 Cormorant Garamond，中文保留 SC。
- 故事之外 / 重返故事，保留原生首页切换。
- v1.7.15 的首页刊头联动已在 v1.7.16 撤销。
- 真机显示效果仍需 TT 实机验收。

## 安装

在 SillyTavern / TauriTavern 的“安装扩展”中使用：

```text
https://github.com/dw2devil1024-creator/dw2-story-archive
```

分支留空，使用默认 `main`。

## 当前定制

- 首页 3:4 角色卡画廊
- 移动端三列布局
- Noto Serif SC 字体
- 独立暖色玻璃搜索栏与分页
- 暖色玻璃存档弹窗
- 固定高度存档窗口，内部列表滚动
- 卡片最近游玩时间
- 整理模式圆形选择控件
- 独立玻璃整理操作栏
- DW2 独立书架封面，不修改酒馆角色卡原图
- 封面支持左右、上下与缩放裁切
- 长按拖动自定义排序，并持久保存手动顺序
- `DW2 · Story Archive` 界面品牌

## v1.7.4 更新

- TT 扩展折叠标题新增低调署名 **S.A. · DW2**。
- 扩展设置里的「打开书架」「版本与更新」统一为等宽、等高、同款磨砂细边按钮；保留原有操作逻辑。
- 压缩扩展页说明文字，更适合 iOS / Android 小屏阅读。
- 保留原来的 Noto Serif SC 跨端字体、角色卡封面、排序、文件夹、存档等全部功能。
- 未修改原有数据存储键。更新后建议刷新 TT 验收。

## 数据兼容

内部存储 key 保持不变，仓库迁移与显示名称变化不会主动重置收藏、置顶、分类与裁切设置。

## Credits

**DW2 · Story Archive** — **S.A. · DW2**
