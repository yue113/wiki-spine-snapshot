# Wiki Spine 快照

在浏览器里暂停 Wiki 上的 Spine 动画，选中想看的瞬间，保存透明 PNG。手机竖屏也能预览和导出画布外的骨骼内容。

[安装用户脚本](https://raw.githubusercontent.com/yue113/wiki-spine-snapshot/main/WikiSpine.user.js) · [下载 Chrome / Edge 扩展](https://github.com/yue113/wiki-spine-snapshot/raw/refs/heads/main/WikiSpine-Chrome.zip) · [试用角色页](https://www.gamekee.com/ba/680448)

## 安装

- **手机或桌面用户脚本**　在支持用户脚本的浏览器里安装脚本管理器，打开上方安装链接。若浏览器只显示源码，可复制到新建脚本中保存。
- **Chrome / Edge**　解压扩展 ZIP，在扩展管理页打开开发者模式，点「加载已解压的扩展程序」，选择含有 `manifest.json` 的文件夹。

两种方式选一种即可。升级前请停用旧版，安装后刷新角色页面。

## 第一次选帧

1. 打开角色动态，点右上角「快照」。出现「逐帧 / 全景」后点「暂停」。
2. 选择动画片段。展开预览下方的「播放设置」，从选中时间播放、暂停、调节倍速或循环。拖动时间轴或收起播放设置会暂停预览并保留当前帧。
3. 播放设置收起时也可以输入秒数、归零或用「上一帧」「下一帧」微调。默认每步 1/120 秒，也能自定义毫秒数。
4. 点「放大镜」检查纹理细节。展开「边缘裁切」可自动拉齐四边，或点百分比输入数值。裁切会隐藏边线以外的内容。
5. 点「存选中帧」导出。全景默认目标为 5000 × 5000 像素，内存紧张时可以在设置里选 3000。实际清晰度取决于原始纹理。在「设置」中勾选「去透明留白」会同时影响原帧和全景导出。
6. 点顶部「返回网页」恢复原播放器。若原动画仍是兼容的单轨动作，会尝试从选中位置继续。

当大片黑色区域中只有一小块可见场景时，预览会尝试居中放大该区域。点「查看全图」可切回原始构图。聚焦只影响预览，原生遮罩和全景取景范围保持不变。

## 兼容情况

| 页面或播放器 | 已验证的范围 |
| --- | --- |
| GameKee《蔚蓝档案》志美子（魔法） | PixiJS 8.4.1 和 Spine 4.2.33 的暂停、逐帧往返、全景 PNG 导出 |
| 独立 Spine Player | 3.8、4.0、4.1、4.2、4.3 基础骨骼绘制 |
| 其他 Canvas 页面 | 可尝试原帧快拍，受浏览器跨域限制和播放器实现影响 |

默认匹配域名见 [用户脚本开头](WikiSpine.user.js)。在其他 HTTPS 页面，可从桌面扩展弹窗选择「在当前页启用」。网站可能使用静态图、视频、独立嵌入页面或未公开运行时接口的播放器，届时部分功能不可用。

全景导出会重绘当前骨骼的单个动作。网页单独叠加的背景、特效、其他骨骼和多轨混合可能不在导出图中。PixiJS 使用原生纹理采样。

## 权限与隐私

扩展使用 `activeTab` 和 `scripting` 在用户选择的页面运行，默认匹配的网站会自动加载面板。脚本在浏览器本地渲染图片，通过页面的本地存储记住步长。仓库不包含游戏素材或第三方运行时，请遵守相关网站的使用条款和素材授权。

## 构建

修改 [WikiSpine.user.js](WikiSpine.user.js) 后，在仓库根目录运行 `python3 build.py`，生成扩展脚本和 ZIP。构建仅依赖 Python 标准库。若更改版本或匹配范围，请同步修改 [扩展清单](extension/manifest.json)。

## 本地回归测试

在项目根目录构建后，安装 Python 的 Playwright 和 Pillow，以及测试用 Spine WebGL 运行时。测试使用合成画面，不需要登录 Wiki 或下载角色资源。

```sh
python3 build.py
python3 -m pip install playwright Pillow
python3 -m playwright install chromium
npm install --no-save --no-package-lock @esotericsoftware/spine-webgl@4.2.121
python3 tests/check.py
```

可用环境变量 `CHROMIUM` 指定浏览器，`SPINE_WEBGL` 指向本地的 `spine-webgl.js`。测试读取 ZIP 中的实际脚本和用户脚本，在 Chromium 竖屏视口中运行。Pixi 场景为测试替身，Spine 场景使用真实运行时和简化的播放器。扩展安装、自动注入和手机真机仍需另测。

## 长动画的物理定位

对支持的 Spine 4.2 物理约束，面板在本次选帧中保留少量模拟状态。第一次跨过未计算的片段时，仍按每秒 60 步补算并分批让出浏览器主线程。等待时可以重新定位或退出。再次拖动或播放会接着最近的完整步计算，最后不足一整步的部分单独计算。换动作或退出会清空缓存。无法识别的物理状态结构沿用逐步重算。

安装以下可选测试依赖并运行物理测试，可用合成的两级弹簧动画分别验证 Spine WebGL 和 PixiJS 的姿态、重置关键帧、跳转、播放、循环和导出。加上 `--continuous` 会在每种运行时以两倍速完整播放 120 秒的动画。

```sh
npm install --no-save --no-package-lock @esotericsoftware/spine-webgl@4.2.121 @esotericsoftware/spine-pixi-v8@4.2.121 pixi.js@8.16.0
python3 tests/physics.py
python3 tests/physics.py --continuous
```

## 退出与清理

「返回网页」会恢复原播放器进入选帧前的播放或暂停状态，然后再清理预览资源。若页面中途换了动画状态，插件不会把旧帧写进新状态。使用上面的测试依赖运行 `python3 tests/recovery.py`，可验证资源销毁报错、导出后再次操作、退出时取消定位和恢复网页播放。
