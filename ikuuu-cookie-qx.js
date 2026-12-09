/**
 * iKuuu Cookie 抓取（Quantumult X 版，由 Loon 版转换）
 * 原作者：Yjwj205 / Minis，主页：https://github.com/Yjwj205
 * 原脚本：https://raw.githubusercontent.com/Yjwj205/loon-modules/main/ikuuu-cookie.js
 * 转换：仅在文件头加了 QX 适配垫片（见下），主逻辑与原脚本一致。
 * QX 里没有 Loon 的 enable=${capture} 开关：要停用抓取，把 .conf 里
 * [rewrite_local] 的这行前面加 # 注释掉即可，已保存的 Cookie 继续可用。
 * 运行时开关仍可用：往圈叉持久化里写 ikuuu_capture_switch=off 即停用。
 */
/* ===== Quantumult X 适配垫片（Loon -> QX）=====
 * 原脚本是 Loon 专用的：$argument 对象 / $persistentStore / $notification /
 * $httpClient 回调式。QX 原生 API 是 $environment.variables / $prefs /
 * $notify / $task.fetch（Promise），所以这里先做一层兼容，不改原脚本主逻辑。
 * 要求：Quantumult X 1.5.6 build 918+（$environment.variables），
 * $task.fetch 的 skip-cert-verify 需 build 649+。
 * 参数改在订阅文件 .conf 里脚本 URL 后面的 #...，例如：
 *   #notify=true&expireInfo=true&parallel=false&requestNode=DIRECT
 * 手动填 Cookie 也是 #cookie=...（须 URL 编码），留空则用自动抓取的值。
 */
(function qxShim() {
  function parseHash(src) {
    var out = {};
    if (!src) return out;
    var h = String(src).split("#")[1] || "";
    if (!h) return out;
    var pairs = h.split("&");
    for (var i = 0; i < pairs.length; i++) {
      var kv = pairs[i].split("=");
      if (!kv[0]) continue;
      try { out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ""); }
      catch (e) { out[kv[0]] = kv[1] || ""; }
    }
    return out;
  }
  function normBool(v) {
    if (v === true || v === false) return v;
    var s = String(v).trim().toLowerCase();
    if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
    if (s === "false" || s === "0" || s === "off" || s === "no") return false;
    return v;
  }
  // $argument：QX 里是 $environment.variables（对象，值全是字符串），
  // 老版本用 $environment.sourcePath 的 # 片段解析兜底。
  try {
    if (typeof $argument === "undefined" || !$argument || typeof $argument !== "object") {
      var a = {};
      try { if (typeof $environment !== "undefined" && $environment && $environment.variables) a = $environment.variables || {}; } catch (e) {}
      if (!a || Object.keys(a).length === 0) {
        try { if (typeof $environment !== "undefined" && $environment && $environment.sourcePath) a = parseHash($environment.sourcePath); } catch (e) {}
      }
      var norm = {};
      for (var k in a) {
        if (k === "notify" || k === "expireInfo" || k === "parallel" || k === "capture") norm[k] = normBool(a[k]);
        else norm[k] = a[k];
      }
      $argument = norm;
    }
  } catch (e) { try { $argument = {}; } catch (e2) {} }
  // $persistentStore -> $prefs（注意：Loon 是 write(value, key)，QX 是 setValueForKey(value, key)，顺序一致）
  try {
    if (typeof $persistentStore === "undefined" && typeof $prefs !== "undefined") {
      $persistentStore = {
        read: function (k) { try { var v = $prefs.valueForKey(k); return v === null || v === undefined ? "" : String(v); } catch (e) { return ""; } },
        write: function (v, k) { try { $prefs.setValueForKey(v, k); return true; } catch (e) { return false; } }
      };
    }
  } catch (e) {}
  // $notification -> $notify
  try {
    if (typeof $notification === "undefined" && typeof $notify !== "undefined") {
      $notification = { post: function (t, s, b) { try { $notify(t, s, b); } catch (e) {} } };
    }
  } catch (e) {}
  // $httpClient 回调式 -> $task.fetch Promise 式
  // Loon 选项 insecure:true -> QX opts['skip-cert-verify']:true
  // Loon 选项 node:名字/策略组/DIRECT -> QX opts.policy（DIRECT -> direct）
  try {
    if (typeof $httpClient === "undefined" && typeof $task !== "undefined" && $task.fetch) {
      var toFetch = function (method, options, callback) {
        var opts = (typeof options === "string") ? { url: options } : (options || {});
        var req = { url: opts.url, method: method, headers: opts.headers || {}, body: opts.body };
        var fetchOpts = {};
        if (opts.insecure) fetchOpts["skip-cert-verify"] = true;
        if (opts.node) {
          var n = String(opts.node).trim();
          fetchOpts.policy = (n.toLowerCase() === "direct") ? "direct" : n;
        }
        if (Object.keys(fetchOpts).length) req.opts = fetchOpts;
        $task.fetch(req).then(function (resp) {
          callback(null, { status: resp.statusCode, statusCode: resp.statusCode, headers: resp.headers || {} }, resp.body);
        }, function (reason) {
          var err = (reason && reason.error) ? String(reason.error) : String(reason || "request failed");
          callback(err, null, null);
        });
      };
      $httpClient = {
        get: function (o, cb) { toFetch("GET", o, cb); },
        post: function (o, cb) { toFetch("POST", o, cb); },
        put: function (o, cb) { toFetch("PUT", o, cb); },
        delete: function (o, cb) { toFetch("DELETE", o, cb); },
        head: function (o, cb) { toFetch("HEAD", o, cb); }
      };
    }
  } catch (e) {}
})();

/**
 * iKuuu Cookie 抓取（Loon http-request 脚本）
 *
 * 作者：Yjwj205 / Minis
 * 主页：https://github.com/Yjwj205
 * 仓库：https://github.com/Yjwj205/loon-modules
 *
 * 作用：已登录状态下打开 ikuuu.org 时，把请求头里的 Cookie 存进 Loon 本地存储，
 *      供 ikuuu-checkin.js 定时签到使用。
 *
 * 参数（插件 [Argument] 传入）：
 *   notify  抓取成功后是否发通知，默认 true
 *
 * 注意：
 *   - 插件里的「抓取 Cookie」开关关闭后本脚本不再执行，已保存的 Cookie 仍然可用；
 *   - 运行时开关 ikuuu_capture_switch（on/off）可覆盖模块参数（Loon 只能用它关闭）；
 *   - 只有登录后才会出现的会话 Cookie（auth / uid+key / session 等）才会保存，
 *     游客 Cookie（如 __cf_bm）不会覆盖已保存的值；
 *   - 需要 Loon 开启 MitM 且已安装/信任证书（插件已声明 hostname = ikuuu.org）；
 *   - 脚本只读 Cookie、不修改请求，最后 $done({}) 原样放行。
 */
(function () {
  "use strict";

  var COOKIE_KEY = "ikuuu_org_cookie";
  // 登录后才会出现的会话 Cookie：v2board 用 auth，兼容 uid+key / session / remember
  var LOGIN_COOKIE = /(?:^|;\s*)(?:auth|uid|key|session|remember_[^=;]*)=[^;]/i;

  var args = ($argument && typeof $argument === "object") ? $argument : {};
  var notifyEnabled = args.notify !== false;

  // —— 运行时抓取开关 ——
  // 取值：on / off；未设置或其它值 → 跟随模块参数 capture。
  // 注意：Loon 插件里 script 行带 enable=${capture}，capture=false 时脚本根本不会执行，
  // 因此 Loon 只能靠运行时开关「关闭」，要「开启」仍需把插件开关打开。
  var CAPTURE_KEY = "ikuuu_capture_switch";
  function moduleCaptureEnabled() {
    var v = args.capture;
    if (typeof v === "string") {
      v = v.trim().toLowerCase();
      return !(v === "false" || v === "0" || v === "off" || v === "no");
    }
    return v !== false;
  }
  function captureEnabled() {
    var runtime = "";
    try { runtime = String($persistentStore.read(CAPTURE_KEY) || "").trim().toLowerCase(); } catch (e) {}
    if (runtime === "on" || runtime === "true" || runtime === "1") return true;
    if (runtime === "off" || runtime === "false" || runtime === "0") return false;
    return moduleCaptureEnabled();
  }

  if (!captureEnabled()) {
    console.log("[iKuuu] 抓取开关已关闭（模块参数或运行时开关），跳过");
    return $done({});
  }

  function notify(subtitle, content) {
    if (!notifyEnabled) return;
    try {
      $notification.post("iKuuu Cookie 抓取", subtitle, content);
    } catch (e) {
      console.log("[iKuuu] 通知发送失败：" + e);
    }
  }

  /** Cookie 里的 expire_in（Unix 秒）→ "7 天" 这种可读值；抓取发生在登录后不久，就是站点给的真实 TTL */
  function expireLeft(cookie) {
    var m = String(cookie || "").match(/expire_in=(\d{9,})/);
    if (!m) return "";
    var left = Number(m[1]) * 1000 - Date.now();
    if (!isFinite(left)) return "";
    if (left <= 0) return "已过期";
    if (left >= 86400000) return (Math.round(left / 86400000 * 10) / 10) + " 天";
    if (left >= 3600000) return Math.round(left / 3600000) + " 小时";
    return Math.max(1, Math.round(left / 60000)) + " 分钟";
  }

  function findCookie(headers) {
    if (!headers) return "";
    for (var key in headers) {
      if (key && key.toLowerCase() === "cookie" && headers[key]) {
        return String(headers[key]);
      }
    }
    return "";
  }

  var cookie = "";
  try {
    cookie = findCookie($request && $request.headers).trim();
  } catch (e) {
    console.log("[iKuuu] 读取请求头失败：" + e);
  }

  if (!cookie) {
    console.log("[iKuuu] 本次请求没有 Cookie，跳过");
    return $done({});
  }

  if (!LOGIN_COOKIE.test(cookie)) {
    console.log("[iKuuu] 当前是未登录状态，忽略本次 Cookie");
    return $done({});
  }

  var existing = "";
  try {
    existing = String($persistentStore.read(COOKIE_KEY) || "");
  } catch (e) {}

  if (existing === cookie) {
    console.log("[iKuuu] Cookie 没有变化，跳过写入");
    return $done({});
  }

  var saved = false;
  try {
    saved = $persistentStore.write(cookie, COOKIE_KEY);
  } catch (e) {
    console.log("[iKuuu] 保存 Cookie 失败：" + e);
  }

  if (saved) {
    var left = expireLeft(cookie);
    console.log("[iKuuu] 已保存登录 Cookie（" + cookie.length + " 字节）" +
      (left ? "，剩余有效 " + left : ""));
    notify("已获取登录 Cookie",
      (left ? "剩余有效：" + left + "\n" : "") +
      "可以把订阅里的抓取规则注释掉，签到会继续使用这份 Cookie。");
  } else {
    console.log("[iKuuu] 写入本地存储失败");
    notify("Cookie 保存失败", "写入圈叉本地存储失败，请检查圈叉的存储权限后重试。");
  }

  $done({});
})();
