import { lib, game, ui, get, _status } from "../../../noname.js";
import { VERSION as localVersion } from "../version.js";

const XU_EXT_DIR = "extension/虚界";

// Gitee 国内镜像仓库配置：填入 "<用户名>/<仓库名>" 后自动启用（例如 "dustcang/xujie"）
const XU_GITEE_REPO = "dustcang/xujie";
const XU_GITEE_BRANCH = "main";

const XU_SOURCE_GROUPS = {
	gitee: {
		id: "gitee",
		label: "Gitee（国内直连）",
		repoHint: XU_GITEE_REPO || "待配置（owner/repo）",
		enabled: Boolean(XU_GITEE_REPO),
		nodes: XU_GITEE_REPO
			? [
					{
						name: "Gitee API v5",
						mode: "gitee-base64",
						buildUrl: (encodedPath, ts) =>
							`https://gitee.com/api/v5/repos/${XU_GITEE_REPO}/contents/${encodedPath}?ref=${XU_GITEE_BRANCH}&t=${ts}`,
					},
					{
						name: "Gitee Raw",
						buildUrl: (encodedPath, ts) =>
							`https://gitee.com/${XU_GITEE_REPO}/raw/${XU_GITEE_BRANCH}/${encodedPath}?t=${ts}`,
					},
				]
			: [],
	},
	github: {
		id: "github",
		label: "GitHub（镜像加速）",
		repoHint: "dustcang1/xujie",
		enabled: true,
		nodes: [
			{
				name: "gh-proxy",
				buildUrl: (encodedPath, ts) =>
					`https://gh-proxy.com/https://raw.githubusercontent.com/dustcang1/xujie/main/${encodedPath}?t=${ts}`,
			},
			{
				name: "ghfast",
				buildUrl: (encodedPath, ts) =>
					`https://ghfast.top/https://raw.githubusercontent.com/dustcang1/xujie/main/${encodedPath}?t=${ts}`,
			},
			{
				name: "GitHub 直连",
				buildUrl: (encodedPath, ts) => `https://raw.githubusercontent.com/dustcang1/xujie/main/${encodedPath}?t=${ts}`,
			},
			{
				name: "jsDelivr",
				buildUrl: (encodedPath, ts) => `https://cdn.jsdelivr.net/gh/dustcang1/xujie@main/${encodedPath}?t=${ts}`,
			},
			{
				name: "jsDelivr Fastly",
				buildUrl: (encodedPath, ts) => `https://fastly.jsdelivr.net/gh/dustcang1/xujie@main/${encodedPath}?t=${ts}`,
			},
			{
				name: "jsDelivr GCore",
				buildUrl: (encodedPath, ts) => `https://gcore.jsdelivr.net/gh/dustcang1/xujie@main/${encodedPath}?t=${ts}`,
			},
		],
	},
	gitcode: {
		id: "gitcode",
		label: "GitCode（备用）",
		repoHint: "dustcang/xujie",
		enabled: true,
		nodes: [
			{
				name: "GitCode API",
				buildUrl: (encodedPath, ts) => `https://api.gitcode.com/api/v5/repos/dustcang/xujie/raw/${encodedPath}?ref=main&t=${ts}`,
			},
			{
				name: "GitCode Raw",
				buildUrl: (encodedPath, ts) => `https://raw.gitcode.com/dustcang/xujie/raw/main/${encodedPath}?t=${ts}`,
			},
		],
	},
};

function getEnabledSourceIds(preferredId) {
	const ids = Object.keys(XU_SOURCE_GROUPS).filter(id => XU_SOURCE_GROUPS[id].enabled !== false);
	if (preferredId && ids.includes(preferredId)) {
		return [preferredId, ...ids.filter(id => id !== preferredId)];
	}
	return ids;
}

function getSavedSourceId() {
	const saved = lib.config?.extension_虚界_updateSource;
	if (saved && XU_SOURCE_GROUPS[saved]?.enabled !== false && XU_SOURCE_GROUPS[saved]) {
		return saved;
	}
	return XU_SOURCE_GROUPS.gitee.enabled ? "gitee" : "github";
}

function saveSourceId(id) {
	if (!XU_SOURCE_GROUPS[id]) return;
	if (typeof game.saveExtensionConfig === "function") {
		game.saveExtensionConfig("虚界", "updateSource", id);
	}
}

function compareVersion(a, b) {
	const pa = String(a || "0").split(".").map(n => parseInt(n, 10) || 0);
	const pb = String(b || "0").split(".").map(n => parseInt(n, 10) || 0);
	const len = Math.max(pa.length, pb.length);
	for (let i = 0; i < len; i++) {
		const diff = (pa[i] || 0) - (pb[i] || 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

function encodeRelPath(relPath) {
	return relPath
		.replace(/\\/g, "/")
		.split("/")
		.filter(Boolean)
		.map(seg => encodeURIComponent(seg))
		.join("/");
}

function formatBytes(bytes) {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(str) {
	return String(str ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

async function computeSha256Prefix(buf, len = 12) {
	if (typeof crypto === "undefined" || typeof crypto.subtle?.digest !== "function") return null;
	const digest = await crypto.subtle.digest("SHA-256", buf);
	const bytes = new Uint8Array(digest);
	let hex = "";
	for (let i = 0; i < bytes.length; i++) {
		hex += bytes[i].toString(16).padStart(2, "0");
	}
	return hex.slice(0, len);
}

async function validateResponseBytes(relPath, contentType, buf, expectedSize, expectedHash) {
	const lowerPath = String(relPath || "").toLowerCase();
	const lowerType = String(contentType || "").toLowerCase();
	const isHtmlFile = /\.html?$/i.test(lowerPath);
	const isSvgFile = /\.svg$/i.test(lowerPath);

	if (!isHtmlFile && lowerType.includes("text/html")) {
		throw new Error("返回 Content-Type 为 text/html 错误页，非目标文件");
	}
	if (!isSvgFile && lowerType.includes("image/svg+xml")) {
		throw new Error("返回 Content-Type 为 image/svg+xml 占位图，非目标文件");
	}
	if (buf.byteLength > 0 && (!isHtmlFile || !isSvgFile)) {
		const head = new TextDecoder("utf-8", { fatal: false }).decode(buf.slice(0, 256)).trimStart().toLowerCase();
		if (!isHtmlFile && (head.startsWith("<!doctype") || head.startsWith("<html"))) {
			throw new Error("返回内容为 HTML 错误页，非目标文件");
		}
		if (!isSvgFile && (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg")))) {
			throw new Error("返回内容为 SVG 占位图，非目标文件");
		}
	}
	if (expectedSize > 0 && buf.byteLength !== expectedSize) {
		throw new Error(`文件大小校验失败（期望 ${expectedSize} B，实际 ${buf.byteLength} B）`);
	}
	if (expectedHash) {
		const actualHash = await computeSha256Prefix(buf, expectedHash.length);
		if (actualHash && actualHash !== expectedHash) {
			throw new Error(`文件哈希校验失败（期望 ${expectedHash}，实际 ${actualHash}）`);
		}
	}
}

function base64ToArrayBuffer(b64) {
	const clean = String(b64 || "").replace(/\s+/g, "");
	const bin = atob(clean);
	const len = bin.length;
	const bytes = new Uint8Array(len);
	for (let i = 0; i < len; i++) {
		bytes[i] = bin.charCodeAt(i);
	}
	return bytes.buffer;
}

async function readNodeResponse(resp, node) {
	if (node?.mode === "gitee-base64") {
		const contentType = String(resp.headers?.get?.("content-type") || "").toLowerCase();
		const text = await resp.text();
		if (contentType.includes("text/html") || text.trimStart().toLowerCase().startsWith("<!doctype") || text.trimStart().toLowerCase().startsWith("<html")) {
			throw new Error("返回内容为 HTML 错误页，非目标文件");
		}
		const payload = JSON.parse(text);
		if (!payload || payload.encoding !== "base64" || typeof payload.content !== "string") {
			throw new Error("Gitee API 返回内容无效（缺少 base64 数据）");
		}
		return { buf: base64ToArrayBuffer(payload.content), contentType: "" };
	}
	return {
		buf: await resp.arrayBuffer(),
		contentType: resp.headers?.get?.("content-type") || "",
	};
}

async function fetchWithTimeout(url, timeoutMs = 15000) {
	const controller = typeof AbortController === "function" ? new AbortController() : null;
	const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
	try {
		const resp = await fetch(url, {
			cache: "no-store",
			referrerPolicy: "no-referrer",
			signal: controller ? controller.signal : undefined,
		});
		if (!resp.ok) {
			throw new Error(`HTTP ${resp.status}`);
		}
		return resp;
	} finally {
		if (timer) clearTimeout(timer);
	}
}

async function fetchRemoteManifest(sourceId) {
	const group = XU_SOURCE_GROUPS[sourceId];
	if (!group || group.enabled === false || !group.nodes.length) {
		throw new Error(`${group?.label || sourceId} 尚未配置仓库地址`);
	}
	let lastErr = null;
	const ts = Date.now();
	for (let i = 0; i < group.nodes.length; i++) {
		const node = group.nodes[i];
		try {
			const resp = await fetchWithTimeout(node.buildUrl("manifest.json", ts), 12000);
			const { buf, contentType } = await readNodeResponse(resp, node);
			await validateResponseBytes("manifest.json", contentType, buf, 0, "");
			const data = JSON.parse(new TextDecoder("utf-8").decode(buf));
			if (!data || typeof data !== "object" || !data.files) {
				throw new Error("manifest.json 格式无效");
			}
			return { manifest: data, activeSourceId: sourceId, activeNodeIdx: i, nodeName: node.name };
		} catch (e) {
			lastErr = e;
		}
	}
	throw lastErr || new Error("无法连接更新服务器");
}

async function fetchRemoteManifestWithFallback(preferredId) {
	const order = getEnabledSourceIds(preferredId);
	const errors = [];
	for (const sid of order) {
		try {
			return await fetchRemoteManifest(sid);
		} catch (e) {
			const label = XU_SOURCE_GROUPS[sid]?.label || sid;
			errors.push(`${label}: ${e?.message || e}`);
		}
	}
	throw new Error(errors.length ? errors.join("；") : "无可用更新源");
}

async function fetchLocalManifest() {
	try {
		const resp = await fetch(`${XU_EXT_DIR}/manifest.json?t=${Date.now()}`, { cache: "no-store" });
		if (!resp.ok) return null;
		const data = await resp.json();
		return data && typeof data === "object" ? data : null;
	} catch {
		return null;
	}
}

async function downloadFileBytes(sourceId, state, itemOrPath) {
	const item = typeof itemOrPath === "string" ? { path: itemOrPath, size: 0, hash: "" } : itemOrPath || {};
	const relPath = String(item.path || "");
	const expectedSize = Number(item.size) || 0;
	const expectedHash = String(item.hash || "").toLowerCase();
	const encoded = encodeRelPath(relPath);
	const primarySource = state?.activeSourceId && XU_SOURCE_GROUPS[state.activeSourceId]?.enabled !== false ? state.activeSourceId : sourceId;
	const sourceOrder = getEnabledSourceIds(primarySource);
	let lastErr = null;

	for (const sid of sourceOrder) {
		const group = XU_SOURCE_GROUPS[sid];
		if (!group || !group.nodes.length) continue;
		const startIdx = sid === primarySource && Number.isInteger(state?.activeNodeIdx) ? state.activeNodeIdx : 0;
		const safeStart = startIdx >= 0 && startIdx < group.nodes.length ? startIdx : 0;
		const nodeOrder = [safeStart, ...group.nodes.map((_, i) => i).filter(i => i !== safeStart)];
		for (const idx of nodeOrder) {
			const node = group.nodes[idx];
			const maxTries = sid === primarySource && idx === safeStart ? 2 : 1;
			for (let attempt = 0; attempt < maxTries; attempt++) {
				try {
					const resp = await fetchWithTimeout(node.buildUrl(encoded, Date.now()), 25000);
					const { buf, contentType } = await readNodeResponse(resp, node);
					await validateResponseBytes(relPath, contentType, buf, expectedSize, expectedHash);
					if (state) {
						state.activeSourceId = sid;
						state.activeNodeIdx = idx;
					}
					return buf;
				} catch (e) {
					lastErr = e;
				}
			}
		}
	}
	throw lastErr || new Error(`下载失败: ${relPath}`);
}

async function writeExtFile(relPath, data) {
	const norm = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
	const lastSlash = norm.lastIndexOf("/");
	const subDir = lastSlash >= 0 ? norm.slice(0, lastSlash) : "";
	const fileName = lastSlash >= 0 ? norm.slice(lastSlash + 1) : norm;
	const targetDir = subDir ? `${XU_EXT_DIR}/${subDir}` : XU_EXT_DIR;
	const fullPath = `${XU_EXT_DIR}/${norm}`;
	if (typeof game.promises?.ensureDirectory === "function") {
		await game.promises.ensureDirectory(targetDir);
	}
	// 手机端 Cordova FileWriter 覆写短文件时不会自动截断尾部，先删旧文件再写入避免语法残留
	if (lib.device && typeof game.promises?.removeFile === "function") {
		try {
			await game.promises.removeFile(fullPath);
		} catch {}
	}
	await game.promises.writeFile(data, targetDir, fileName);
}

function diffManifests(localManifest, remoteManifest) {
	const localFiles = localManifest?.files || {};
	const remoteFiles = remoteManifest?.files || {};
	const changed = [];
	let totalBytes = 0;
	for (const [relPath, meta] of Object.entries(remoteFiles)) {
		if (!meta || relPath === "manifest.json") continue;
		const localMeta = localFiles[relPath];
		if (!localMeta || localMeta.hash !== meta.hash || localMeta.size !== meta.size) {
			const size = Number(meta.size) || 0;
			changed.push({ path: relPath, size, hash: meta.hash || "" });
			totalBytes += size;
		}
	}
	return { changed, totalBytes };
}

function makeBtn(text, variant = "ghost") {
	const btn = document.createElement("button");
	btn.type = "button";
	btn.textContent = text;
	const styles = {
		primary: "background:rgba(76,175,80,0.88);border:1px solid rgba(129,212,132,0.9);color:#fff;font-weight:bold;",
		gold: "background:rgba(255,179,0,0.85);border:1px solid rgba(255,215,0,0.95);color:#1a1400;font-weight:bold;",
		ghost: "background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.22);color:#e6e6e6;",
	};
	btn.style.cssText = [
		"position:static",
		"padding:6px 14px",
		"border-radius:6px",
		"font-size:13px",
		"cursor:pointer",
		"font-family:yuanli,sans-serif",
		"box-sizing:border-box",
		styles[variant] || styles.ghost,
	].join(";");
	return btn;
}

function createUpdaterModal() {
	const old = document.getElementById("xu-updater-overlay");
	if (old) old.remove();

	const overlay = document.createElement("div");
	overlay.id = "xu-updater-overlay";
	overlay.style.cssText = [
		"position:fixed",
		"inset:0",
		"z-index:999999",
		"display:flex",
		"align-items:center",
		"justify-content:center",
		"padding:14px",
		"background:rgba(0, 0, 0, 0.68)",
		"backdrop-filter:blur(4px)",
		"box-sizing:border-box",
		"font-family:yuanli,sans-serif",
	].join(";");

	const box = document.createElement("div");
	box.style.cssText = [
		"position:static",
		"display:flex",
		"flex-direction:column",
		"width:min(450px, 92vw)",
		"max-height:82vh",
		"padding:16px",
		"border-radius:12px",
		"background:rgba(20, 24, 34, 0.96)",
		"border:1px solid rgba(255, 215, 0, 0.45)",
		"box-shadow:0 12px 36px rgba(0, 0, 0, 0.75)",
		"color:#f0f0f0",
		"box-sizing:border-box",
	].join(";");
	box.addEventListener("click", e => e.stopPropagation());

	const header = document.createElement("div");
	header.style.cssText =
		"position:static;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid rgba(255,215,0,0.25);flex-shrink:0;";
	header.innerHTML =
		`<span style="position:static;font-size:16px;font-weight:bold;color:#ffd700;">虚界 · 在线热更新</span>` +
		`<span class="xu-upd-close" style="position:static;cursor:pointer;font-size:18px;line-height:1;padding:2px 6px;color:#bbb;">×</span>`;

	const sourceBar = document.createElement("div");
	sourceBar.style.cssText =
		"position:static;display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:10px;flex-shrink:0;box-sizing:border-box;";

	const body = document.createElement("div");
	body.style.cssText =
		"position:static;flex:1;min-height:0;overflow-y:auto;font-size:13px;line-height:1.6;color:#ddd;box-sizing:border-box;";

	const footer = document.createElement("div");
	footer.style.cssText =
		"position:static;display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.12);flex-shrink:0;";

	box.appendChild(header);
	box.appendChild(sourceBar);
	box.appendChild(body);
	box.appendChild(footer);
	overlay.appendChild(box);
	document.body.appendChild(overlay);

	const openedAt = Date.now();
	let busy = false;
	const isGhostClick = () => Date.now() - openedAt < 550;
	const close = () => {
		if (busy) return;
		overlay.remove();
	};
	overlay.addEventListener("touchstart", e => e.stopPropagation(), { passive: true });
	overlay.addEventListener("touchmove", e => e.stopPropagation(), { passive: true });
	overlay.addEventListener("touchend", e => e.stopPropagation(), { passive: true });
	overlay.addEventListener("click", e => {
		if (e.target !== overlay || isGhostClick()) return;
		close();
	});
	const closeBtn = header.querySelector(".xu-upd-close");
	if (closeBtn) {
		closeBtn.addEventListener("click", e => {
			e.stopPropagation();
			if (isGhostClick()) return;
			close();
		});
	}

	return {
		overlay,
		sourceBar,
		body,
		footer,
		close,
		isGhostClick,
		isBusy: () => busy,
		setBusy(v) {
			busy = Boolean(v);
			if (closeBtn) closeBtn.style.opacity = busy ? "0.3" : "1";
			sourceBar.style.pointerEvents = busy ? "none" : "auto";
			sourceBar.style.opacity = busy ? "0.55" : "1";
		},
	};
}

export async function openXuHotUpdater() {
	const modal = createUpdaterModal();
	let currentSource = getSavedSourceId();
	let checkSeq = 0;

	const renderSourceTabs = () => {
		modal.sourceBar.innerHTML = "";
		for (const group of Object.values(XU_SOURCE_GROUPS)) {
			const active = group.id === currentSource;
			const tab = document.createElement("button");
			tab.type = "button";
			tab.textContent = group.enabled === false ? `${group.label}（待配置）` : group.label;
			tab.style.cssText = [
				"position:static",
				"flex:1 1 118px",
				"min-width:110px",
				"white-space:nowrap",
				"padding:6px 8px",
				"border-radius:6px",
				"font-size:12px",
				"cursor:pointer",
				"font-family:yuanli,sans-serif",
				"box-sizing:border-box",
				active
					? "background:rgba(92,156,230,0.34);border:1px solid rgba(130,190,255,0.85);color:#fff;font-weight:bold;"
					: group.enabled === false
						? "background:rgba(255,255,255,0.03);border:1px dashed rgba(255,255,255,0.2);color:#777;"
						: "background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.16);color:#aaa;",
			].join(";");
			tab.addEventListener("click", () => {
				if (modal.isBusy() || modal.isGhostClick() || currentSource === group.id) return;
				currentSource = group.id;
				if (group.enabled !== false) saveSourceId(currentSource);
				renderSourceTabs();
				runCheck();
			});
			modal.sourceBar.appendChild(tab);
		}
	};

	const runCheck = async () => {
		const mySeq = ++checkSeq;
		const group = XU_SOURCE_GROUPS[currentSource];
		modal.footer.innerHTML = "";
		const cancelBtn = makeBtn("关闭", "ghost");
		cancelBtn.addEventListener("click", () => {
			if (modal.isGhostClick()) return;
			modal.close();
		});
		modal.footer.appendChild(cancelBtn);

		if (!group || group.enabled === false) {
			modal.body.innerHTML =
				`<div style="position:static;padding:12px 0;color:#ffd27d;">${escapeHtml(group?.label || currentSource)} 尚未配置仓库地址。</div>` +
				`<div style="position:static;font-size:12px;color:#aaa;">请在 <code style="position:static;">main/updater.js</code> 中填写 <code style="position:static;">XU_GITEE_REPO</code> 后启用，或点击上方切换其他更新源。</div>`;
			return;
		}

		modal.body.innerHTML = `<div style="position:static;padding:18px 0;text-align:center;color:#9cd1ff;">正在通过 ${escapeHtml(group.label)} 检查最新版本...</div>`;

		try {
			const [localManifest, remoteRes] = await Promise.all([
				fetchLocalManifest(),
				fetchRemoteManifestWithFallback(currentSource),
			]);
			if (mySeq !== checkSeq || !document.getElementById("xu-updater-overlay")) return;

			const usedSource = remoteRes.activeSourceId || currentSource;
			const usedGroup = XU_SOURCE_GROUPS[usedSource] || group;
			const switchedNotice =
				usedSource !== currentSource
					? `<div style="position:static;margin-top:6px;padding:6px 8px;border-radius:6px;background:rgba(255,193,7,0.12);border:1px solid rgba(255,193,7,0.35);font-size:12px;color:#ffd54f;">${escapeHtml(group.label)} 暂不可用，已自动切换至 ${escapeHtml(usedGroup.label)}（${escapeHtml(remoteRes.nodeName)}）</div>`
					: "";

			const remoteManifest = remoteRes.manifest;
			const downloadState = { activeSourceId: usedSource, activeNodeIdx: remoteRes.activeNodeIdx };
			const curVer = String(localManifest?.version || localVersion || "未知");
			const newVer = String(remoteManifest.version || "未知");
			const { changed, totalBytes } = diffManifests(localManifest, remoteManifest);
			const notes = Array.isArray(remoteManifest.notes) ? remoteManifest.notes : [];

			const verDiff = compareVersion(newVer, curVer);
			if (verDiff < 0 || (!changed.length && verDiff === 0)) {
				modal.body.innerHTML =
					`<div style="position:static;padding:12px 0;text-align:center;">` +
					`<div style="position:static;font-size:15px;color:#67c26f;font-weight:bold;margin-bottom:6px;">✓ 当前已是最新版本（v${escapeHtml(curVer)}）</div>` +
					`<div style="position:static;font-size:12px;color:#aaa;">更新源：${escapeHtml(usedGroup.label)}（${escapeHtml(remoteRes.nodeName)}）<br>远端时间：${escapeHtml(remoteManifest.updatedAt || "未知")}</div>` +
					`${switchedNotice}</div>`;
				return;
			}

			const notesHtml = notes.length
				? `<div style="position:static;margin-top:8px;padding:8px 10px;border-radius:6px;background:rgba(255,255,255,0.06);border-left:2px solid #ffd700;">` +
					`<div style="position:static;color:#ffd700;font-weight:bold;margin-bottom:4px;">更新说明</div>` +
					notes.map(line => `<div style="position:static;margin:2px 0;">• ${escapeHtml(line)}</div>`).join("") +
					`</div>`
				: "";

			modal.body.innerHTML =
				`<div style="position:static;display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:6px;background:rgba(92,156,230,0.14);border:1px solid rgba(92,156,230,0.35);">` +
				`<span style="position:static;">当前：<b style="position:static;color:#fff;">v${escapeHtml(curVer)}</b></span>` +
				`<span style="position:static;color:#ffd700;">→</span>` +
				`<span style="position:static;">最新：<b style="position:static;color:#67c26f;">v${escapeHtml(newVer)}</b></span>` +
				`</div>` +
				`<div style="position:static;margin-top:8px;font-size:12px;color:#ccc;">增量变更：<b style="position:static;color:#ffd700;">${changed.length}</b> 个文件（约 <b style="position:static;color:#ffd700;">${formatBytes(totalBytes)}</b>） · 来源：${escapeHtml(usedGroup.label)}（${escapeHtml(remoteRes.nodeName)}）</div>` +
				switchedNotice +
				notesHtml;

			modal.footer.innerHTML = "";
			const closeBtn2 = makeBtn("暂不更新", "ghost");
			closeBtn2.addEventListener("click", modal.close);
			const startBtn = makeBtn("立即热更新", "primary");
			modal.footer.appendChild(closeBtn2);
			modal.footer.appendChild(startBtn);

			startBtn.addEventListener("click", async () => {
				modal.setBusy(true);
				modal.footer.innerHTML = "";
				modal.body.innerHTML =
					`<div style="position:static;margin-bottom:8px;color:#9cd1ff;font-weight:bold;" id="xu-upd-status">准备下载更新...</div>` +
					`<div style="position:static;width:100%;height:10px;border-radius:5px;background:rgba(255,255,255,0.12);overflow:hidden;">` +
					`<div id="xu-upd-bar" style="position:static;width:0%;height:100%;background:linear-gradient(90deg,#4caf50,#ffd700);transition:width 0.15s ease;"></div>` +
					`</div>` +
					`<div id="xu-upd-file" style="position:static;margin-top:6px;font-size:12px;color:#aaa;word-break:break-all;"></div>`;

				const statusEl = modal.body.querySelector("#xu-upd-status");
				const barEl = modal.body.querySelector("#xu-upd-bar");
				const fileEl = modal.body.querySelector("#xu-upd-file");

				let done = 0;
				const total = changed.length;
				const queue = changed.slice();
				const failed = [];

				const worker = async () => {
					while (queue.length) {
						const item = queue.shift();
						if (!item) break;
						if (fileEl) fileEl.textContent = `正在同步：${item.path}`;
						try {
							const bytes = await downloadFileBytes(usedSource, downloadState, item);
							await writeExtFile(item.path, bytes);
							done++;
							const pct = total ? Math.round((done / total) * 100) : 100;
							if (statusEl) statusEl.textContent = `正在热更新（${done}/${total} · ${pct}%）`;
							if (barEl) barEl.style.width = `${pct}%`;
						} catch (err) {
							failed.push({ path: item.path, err: err?.message || String(err) });
						}
					}
				};

				const concurrency = Math.min(4, Math.max(1, total));
				await Promise.all(Array.from({ length: concurrency }, () => worker()));

				if (failed.length) {
					modal.setBusy(false);
					if (statusEl) {
						statusEl.style.color = "#ff7875";
						statusEl.textContent = `部分文件更新失败（成功 ${done}/${total}，失败 ${failed.length}）`;
					}
					if (fileEl) {
						fileEl.innerHTML = failed
							.slice(0, 6)
							.map(f => `<div style="position:static;color:#ff9c9c;">• ${escapeHtml(f.path)}（${escapeHtml(f.err)}）</div>`)
							.join("");
					}
					const retryBtn = makeBtn("切源或重试", "ghost");
					retryBtn.addEventListener("click", runCheck);
					modal.footer.appendChild(retryBtn);
					return;
				}

				await writeExtFile("manifest.json", JSON.stringify(remoteManifest, null, 2));

				modal.setBusy(false);
				if (statusEl) {
					statusEl.style.color = "#67c26f";
					statusEl.textContent = `✓ 热更新完成（v${newVer}，共更新 ${done} 个文件）`;
				}
				if (barEl) barEl.style.width = "100%";
				if (fileEl) fileEl.textContent = "点击下方「立即重载生效」即可使用新版本。";

				const laterBtn = makeBtn("稍后手动重启", "ghost");
				laterBtn.addEventListener("click", modal.close);
				const reloadBtn = makeBtn("立即重载生效", "gold");
				reloadBtn.addEventListener("click", () => {
					modal.close();
					game.reload();
				});
				modal.footer.appendChild(laterBtn);
				modal.footer.appendChild(reloadBtn);
			});
		} catch (e) {
			if (mySeq !== checkSeq || !document.getElementById("xu-updater-overlay")) return;
			modal.setBusy(false);
			modal.body.innerHTML =
				`<div style="position:static;padding:10px 0;color:#ff8a80;">所有可用更新源均检查失败：${escapeHtml(e?.message || e)}</div>` +
				`<div style="position:static;font-size:12px;color:#aaa;">请检查网络连接，或确认仓库已上传 manifest.json 后重试。</div>`;
		}
	};

	renderSourceTabs();
	await runCheck();
}

export async function autoCheckXuHotUpdate() {
	if (typeof window === "undefined" || window._xuAutoUpdateChecked) return;
	window._xuAutoUpdateChecked = true;
	try {
		const localManifest = await fetchLocalManifest();
		if (!localManifest) return;
		const primary = getSavedSourceId();
		let remoteRes = null;
		let usedSource = primary;
		try {
			remoteRes = await fetchRemoteManifestWithFallback(primary);
			usedSource = remoteRes.activeSourceId || primary;
		} catch {}
		if (!remoteRes?.manifest) return;

		const remoteManifest = remoteRes.manifest;
		const { changed, totalBytes } = diffManifests(localManifest, remoteManifest);
		const curVer = String(localManifest.version || localVersion || "未知");
		const newVer = String(remoteManifest.version || "未知");
		const verDiff = compareVersion(newVer, curVer);
		if (verDiff < 0 || (!changed.length && verDiff === 0)) return;

		const updateStamp = `${newVer}@${remoteManifest.updatedAt || changed.length}`;
		if (lib.config?.extension_虚界_ignoredUpdate === updateStamp) return;

		// 若正在展示更新公告，等待公告关闭后再提示热更新，避免弹窗重叠
		for (let i = 0; i < 60; i++) {
			if (!document.getElementById("xu-changelog-overlay") && !document.getElementById("xu-updater-overlay")) break;
			await new Promise(r => setTimeout(r, 500));
		}
		if (document.getElementById("xu-updater-overlay")) return;

		const modal = createUpdaterModal();
		modal.sourceBar.style.display = "none";
		const group = XU_SOURCE_GROUPS[usedSource];
		const notes = Array.isArray(remoteManifest.notes) ? remoteManifest.notes : [];
		const notesHtml = notes.length
			? `<div style="position:static;margin-top:8px;padding:8px 10px;border-radius:6px;background:rgba(255,255,255,0.06);border-left:2px solid #ffd700;">` +
				`<div style="position:static;color:#ffd700;font-weight:bold;margin-bottom:4px;">更新内容</div>` +
				notes.map(line => `<div style="position:static;margin:2px 0;">• ${escapeHtml(line)}</div>`).join("") +
				`</div>`
			: "";

		modal.body.innerHTML =
			`<div style="position:static;font-size:14px;color:#ffd700;font-weight:bold;margin-bottom:8px;">检测到「虚界」有可用热更新！</div>` +
			`<div style="position:static;display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:6px;background:rgba(92,156,230,0.14);border:1px solid rgba(92,156,230,0.35);">` +
			`<span style="position:static;">当前：<b style="position:static;color:#fff;">v${escapeHtml(curVer)}</b></span>` +
			`<span style="position:static;color:#ffd700;">→</span>` +
			`<span style="position:static;">最新：<b style="position:static;color:#67c26f;">v${escapeHtml(newVer)}</b></span>` +
			`</div>` +
			`<div style="position:static;margin-top:8px;font-size:12px;color:#ccc;">增量变更：<b style="position:static;color:#ffd700;">${changed.length}</b> 个文件（约 <b style="position:static;color:#ffd700;">${formatBytes(totalBytes)}</b>） · 来源：${escapeHtml(group.label)}</div>` +
			notesHtml;

		const ignoreBtn = makeBtn("忽略此次", "ghost");
		ignoreBtn.addEventListener("click", () => {
			if (typeof game.saveExtensionConfig === "function") {
				game.saveExtensionConfig("虚界", "ignoredUpdate", updateStamp);
			}
			modal.close();
		});
		const laterBtn = makeBtn("稍后再说", "ghost");
		laterBtn.addEventListener("click", modal.close);
		const updateNowBtn = makeBtn("前往更新", "primary");
		updateNowBtn.addEventListener("click", () => {
			saveSourceId(usedSource);
			modal.close();
			openXuHotUpdater();
		});

		modal.footer.appendChild(ignoreBtn);
		modal.footer.appendChild(laterBtn);
		modal.footer.appendChild(updateNowBtn);
	} catch {}
}
