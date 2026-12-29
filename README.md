# Nikon LUT Hub

[nikonlut0803.online](https://nikonlut0803.online) 提供 Nikon LUT 社区、Z5 转换与投稿、Z30 照片 LUT 本地转换。

| 机型 | 文件 | SD 卡路径 | 社区支持 |
| --- | --- | --- | --- |
| Z5 | L84 | `/LUT/1.L84` 至 `/LUT/16.L84` | 分享、下载、装卡篮 |
| Z30 | ZYF4 DLTP v5 | `/Z30/LUT/LUT01.YF4` 至 `/Z30/LUT/LUT16.YF4` | 仅浏览器本地转换 |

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

沿用 [Cloudflare Pages 配置](DEPLOY.md)，无需构建命令，输出目录为仓库根目录，保留 DB 与 BUCKET 绑定，无需执行数据库迁移。请完整部署 vendor 目录。回滚可在 Pages 选择更新前的成功部署，或在 Git 中 revert 此次更新并推送 main。
