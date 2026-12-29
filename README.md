# Nikon LUT Hub

[nikonlut0803.online](https://nikonlut0803.online) 提供社区发现、投稿与本地转换。右上角切换机型，独立保存各自的 16 个槽位。

| 机型 | 文件 | SD 卡路径 | 社区支持 |
| --- | --- | --- | --- |
| Z5 | L84 | `/LUT/1.L84` 至 `/LUT/16.L84` | 分享、下载、装卡篮 |
| Z30 | ZYF4 DLTP v5 | `/Z30/LUT/LUT01.YF4` 至 `/Z30/LUT/LUT16.YF4` | 分享、下载、装卡篮 |

## 内置预设

34 款 Z30 预设来自 Wonder Lantern Z30 89f9bae 的 builtin_luts.zip，按原有六类合并展示。原始 CUBE、转换后的 L84 与 YF4 在 R2 的 z30-pack/ 下，迁移时需保留。署名及许可见 [PRESETS.txt](vendor/z30/PRESETS.txt)。运行 `node tests/catalog.cjs` 检查内置数量、重复、分类及色表摘要。静态测试站启动后运行 `python tests/touch.py` 验证触控切换。

## 投稿和下载

投稿使用标准 3D CUBE，浏览器先生成普通精度的 YF4 和 L84，再将三份文件一起上传。单独转换只在浏览器内处理。Z5 的其他输入格式仍可本地转换。社区详情可分别下载三个文件，机型决定默认槽位显示、加入的篮子和打包路径。

浏览器保留 17³ 网格相似度检查。服务端检查 YF4 结构、展开表摘要及压缩数据 SHA-256，D1 唯一约束避免并发重复提交。服务端不重新执行完整色彩编译。原始 14 款 YF4 与两款补齐的 L84 保存在 R2 的 catalog-v1/ 下，源文件及已有 L84 不变。内置预设使用仓库随附的 17³ CUBE。新投稿采用 sources/、l84/ 和 yf4/ 三个目录。

在空白的本地 Wrangler Pages 测试环境（127.0.0.1:8070，本地 DB 和 BUCKET，使用 schema.sql 初始化）中，生成下方参考文件后，可依次运行 tests/publish.py、tests/duplicates.py、tests/baskets.py。其中第一个和第三个脚本接受参考文件目录作为参数，第二个使用 Python requests。不要在生产数据库中执行测试投稿。

## Z30 转换

选择标准 3D .cube（UTF-8，可带 BOM，最大 32 MiB，2 至 65 阶，DOMAIN 为 0 至 1），设置可打印 ASCII 名称与槽位，选择普通或高精度后下载。需要支持 WebAssembly、Worker 的现代浏览器。第一次转换加载约 16 MiB 静态文件，计算期间需要数百 MiB 内存。低内存设备建议改用电脑。取消或 15 分钟超时会终止当前 Worker。尚未实机验证。

[上游引擎](https://github.com/WonderLantern/wonder-lantern-z30/blob/89f9baeadf35fb7401a5d67a8e5287c5baaeb1d8/src/z30_extensions/host/photo_lut.py) 原样保存在 vendor/z30/photo_lut.py。仅调用照片 LUT 接口，未包含 NP3 白盒模块。© 2026 Wonder Lantern Z30 contributors。详见 [NOTICE](vendor/z30/NOTICE) 和 [社区许可证](vendor/z30/LICENSE.txt)。Z30 在线适配源码按同一社区许可证免费提供，不得收费或设置付费访问，非官方打包器。

运行环境随站点同域部署。vendor/pyodide-0.27.7 下为 [Pyodide 0.27.7](https://github.com/pyodide/pyodide/tree/0.27.7) npm 发行包的浏览器运行文件（MPL 2.0）、CPython 3.12.7 标准库和 [NumPy 2.0.2](https://cdn.jsdelivr.net/pyodide/v0.27.7/full/numpy-2.0.2-cp312-cp312-pyodide_2024_0_wasm32.whl)（BSD）。许可证见该目录。NumPy 轮包按 pyodide-lock.json 校验。

## 复现测试

在仓库根目录使用 Python 3、NumPy、Playwright 和 /usr/bin/chromium。另开终端运行 `python -m http.server 8060 --bind 127.0.0.1`，静态服务器没有 /api/health，页面会自动使用本地社区数据。

```sh
export OPENBLAS_NUM_THREADS=1
python -B tests/reference.py /tmp/nikon-lut
python tests/smoke.py /tmp/nikon-lut
python tests/browser.py /tmp/nikon-lut
python -B tests/reference.py /tmp/nikon-lut verify
```

覆盖 2 阶恒等、17 阶暖色混合、33 阶黑白和 65 阶非线性两档精度。每份下载与原生 Python 结果逐字节比对，再通过 read_table_file 解包，验证 64 MiB 表的 SHA256、头部、机内名称和预览分块。恒等文件 SHA256 为 `3a8515546ed02e636f4c149fde9e6d38a81e950cc0d065bf8a1892c5765948f2`。

## 部署

沿用 [Cloudflare Pages 配置](DEPLOY.md)，无需构建命令，输出目录为仓库根目录，保留 DB 与 BUCKET 绑定，首次访问自动创建 lut_formats 表，无需手动迁移。请完整部署 vendor 目录。回滚可在 Pages 选择更新前的成功部署，或在 Git 中 revert 此次更新并推送 main。
