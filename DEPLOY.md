# WonderLantern Z5 LUT Hub — 部署到 `nikonlut0803.online` 完整步骤

全程在 **Cloudflare 网页后台** 完成，**不需要装 Node.js，不需要买云服务器，费用 \$0**。

---

## 第一步：把域名 `nikonlut0803.online` 接入 Cloudflare

1. 登录 https://dash.cloudflare.com/（没有账号先免费注册一个）。
2. 点击右上角 **Add a domain（添加站点）**，输入 `nikonlut0803.online`，选择最下面的 **Free（\$0）套餐**。
3. Cloudflare 会给出 **2 条 Nameserver（NS）地址**（例如 `xxx.ns.cloudflare.com`、`yyy.ns.cloudflare.com`）。
4. 回到你刚才买域名的网站后台，把 `nikonlut0803.online` 的 **DNS / Nameservers** 改成这两条保存。
5. 等 5–10 分钟，Cloudflare 后台显示状态变为 **Active（有效）** 即可。

---

## 第二步：创建 D1 数据库与 R2 存储桶

### 1. 创建 D1 数据库（存 LUT 元数据、点赞、下载数）
1. 在 Cloudflare 左侧菜单点击 **Storage & Databases → D1 SQL Database → Create**。
2. 数据库名填：`z5-lut-db`，地区选 **APAC（亚太）**，点创建。
3. 进入刚创建的 `z5-lut-db` → 点击 **Console（控制台）** 标签页。
4. 打开本项目的 `schema.sql`，**全选复制里面的 SQL**，粘贴到 Console 里点 **Execute（执行）**，看到成功即可。

### 2. 创建 R2 存储桶（存 `.cube` 源文件 + 4 MiB `.L84` 文件，免流量费）
1. 在 Cloudflare 左侧菜单点击 **R2 Object Storage → Create bucket**。
   *(首次开通 R2 可能需要绑一张卡验证身份，免费额度内 10 GB 存储 + 无限下载流量均为 \$0)*
2. 存储桶名填：`z5-lut-files`，地区选 **APAC（亚太）**，点创建。

---

## 第三步：上传代码到 GitHub 并部署到 Cloudflare Pages

1. 在 GitHub 新建一个仓库（例如 `z5-lut-hub`，公开或私有都可以），把本目录 `z5-lut-hub` 里的所有文件推上去。
2. 回到 Cloudflare 左侧菜单：**Workers & Pages → Create → Pages → Connect to Git**。
3. 选中刚才的 `z5-lut-hub` 仓库，构建配置保持最简：
   - **Framework preset**：`None`
   - **Build command**：留空（不需要构建）
   - **Build output directory**：`.`（或者留空）
4. 点 **Save and Deploy**，约 30 秒部署完成！

---

## 第四步：绑定 D1 / R2 与自定义域名 `nikonlut0803.online`

1. 进入刚才部署好的 Pages 项目 → 点击 **Settings（设置）→ Bindings（绑定）**：
   - 点击 **Add → D1 database**：
     - Variable name：`DB`
     - D1 database：`z5-lut-db`
   - 点击 **Add → R2 bucket**：
     - Variable name：`BUCKET`
     - R2 bucket：`z5-lut-files`
2. 绑定完后，去 **Deployments（部署）** 页对最新一次部署点右侧 `...` → **Retry deployment（重新部署）**，让绑定生效。
3. 点击 **Custom domains（自定义域）→ Set up a custom domain**：
   - 输入 `nikonlut0803.online` → 点激活，Cloudflare 会自动配好 DNS 和免费 HTTPS 证书！
   - *(可选：再加一个 `www.nikonlut0803.online`)*

---

## 验证上线成功

打开 **`https://nikonlut0803.online`**：
- 右上角状态胶囊会自动变成 **`在线运行 · Cloudflare D1 + R2`**。
- 打开 `https://nikonlut0803.online/api/health` 应返回 `{"ok":true,"mode":"cloudflare","d1":true,"dbReady":true,"r2":true}`。
- 现在全球用户（含大陆裸连）都能访问、转换、上传保留双文件、点赞、下载并一键打包 16 槽位 `.L84`！
