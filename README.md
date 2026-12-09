# iKuuu 每日签到 — Quantumult X 版

由 Loon 插件转换而来，原作者 Yjwj205 / Minis，https://github.com/Yjwj205/loon-modules

## 文件
- `iKuuu.conf` — 圈叉订阅文件（rewrite_remote 用）
- `ikuuu-checkin-qx.js` — 定时/手动签到脚本（QX 适配版）
- `ikuuu-cookie-qx.js` — Cookie 自动抓取脚本（QX 适配版）

## 为什么不能直接指原脚本
原脚本是 Loon 专用的：`$argument` 对象、`$persistentStore`、`$notification`、`$httpClient` 回调式。
QX 原生是 `$environment.variables`、`$prefs`、`$notify`、`$task.fetch`（Promise）。
已在两个 js 文件头加了适配垫片做映射，主逻辑未动；Node 桩验证通过（无 Cookie 提示、抓取保存、签到成功+CK 剩余天数、DIRECT→policy direct）。

## 参数（改 .conf 里脚本 URL 后面的 #...）
默认：`#notify=true&expireInfo=true&parallel=false`
- `parallel=true`：先读流量页再签到，剩余流量 = 页面读数 + 今日赠送（≈）
- `requestNode=DIRECT` 或节点名/策略组名：偶发证书错误时固定线路
- `cookie=`：手动 Cookie（URL 编码），留空用自动抓取的值
- 停用抓取：把 `[rewrite_local]` 那行加 `#` 注释掉

## 永久订阅
仓库：https://github.com/zhangxiaopaip/ikuuu-qx
订阅链接：https://raw.githubusercontent.com/zhangxiaopaip/ikuuu-qx/main/iKuuu.conf
脚本地址就是本仓库的 raw 链接，`iKuuu.conf` 里已写好。

## 使用步骤
1. 圈叉导入订阅，开启 MITM，安装并信任证书
2. Safari 打开 https://ikuuu.org 登录一次，抓取脚本会自动保存 Cookie（会弹通知）
3. 抓到后可把抓取规则注释掉；每天 08:00 自动签到，或点「iKuuu 签到（手动）」手动跑一次
