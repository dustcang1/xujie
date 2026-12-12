import { lib, game, ui, get, _status } from "../../../noname.js";
import { VERSION as localVersion } from "../version.js";

const XU_EXT_DIR = "extension/虚界";

const XU_SOURCE_GROUPS = {
	gitcode: {
		id: "gitcode",
		label: "GitCode（国内直连）",
		repoHint: "dustcang/xujie",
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
	github: {
		id: "github",
		label: "GitHub（镜像加速）",
		repoHint: "dustcang1/xujie",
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
		],
	},
};

function getSavedSourceId() {
	const saved = lib.config?.extension_虚界_updateSource;
	return saved && XU_SOURCE_GROUPS[saved] ? saved : "gitcode";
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

async function fetchWithTimeout(url, timeoutMs = 15000) {
	const controller = typeof AbortController === "function" ? new AbortController() : null;
	const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
	try {
		const resp = await fetch(url, {
			cache: "no-store",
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
	const group = XU_SOURCE_GROUPS[sourceId] || XU_SOURCE_GROUPS.gitcode;
	let lastErr = null;
	const ts = Date.now();
	for (let i = 0; i < group.nodes.length; i++) {
		const node = group.nodes[i];
		try {
			const resp = await fetchWithTimeout(node.buildUrl("manifest.json", ts), 12000);
			const data = await resp.json();
			if (!data || typeof data !== "object" || !data.files) {
				throw new Error("manifest.json 格式无效");
			}
			return { manifest: data, activeNodeIdx: i, nodeName: node.name };
		} catch (e) {
			lastErr = e;
		}
	}
	throw lastErr || new Error("无法连接更新服务器");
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

async function downloadFileBytes(sourceId, state, relPath) {
	const group = XU_SOURCE_GROUPS[sourceId] || XU_SOURCE_GROUPS.gitcode;
	const encoded = encodeRelPath(relPath);
	const order = [state.activeNodeIdx, ...group.nodes.map((_, i) => i).filter(i => i !== state.activeNodeIdx)];
	let lastErr = null;
	for (let attempt = 0; attempt < 2; attempt++) {
		for (const idx of order) {
			const node = group.nodes[idx];
			try {
				const resp = await fetchWithTimeout(node.buildUrl(encoded, Date.now()), 25000);
				const buf = await resp.arrayBuffer();
				// 校验 .js / .json 文件未被镜像返回 HTML 错误页
				if (/\.(js|json)$/i.test(relPath) && buf.byteLength > 0) {
					const head = new TextDecoder("utf-8").decode(buf.slice(0, 64)).trimStart().toLowerCase();
					if (head.startsWith("<!doctype") || head.startsWith("<html")) {
						throw new Error("返回内容为 HTML 页面，非目标文件");
					}
				}
				state.activeNodeIdx = idx;
				return buf;
			} catch (e) {
				lastErr = e;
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
		"position:static;display:flex;align-items:center;gap:6px;margin-bottom:10px;flex-shrink:0;box-sizing:border-box;";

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

	let busy = false;
	const close = () => {
		if (busy) return;
		overlay.remove();
	};
	overlay.addEventListener("click", close);
	const closeBtn = header.querySelector(".xu-upd-close");
	if (closeBtn) closeBtn.addEventListener("click", close);

	return {
		overlay,
		sourceBar,
		body,
		footer,
		close,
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
			tab.textContent = group.label;
			tab.style.cssText = [
				"position:static",
				"flex:1",
				"padding:6px 8px",
				"border-radius:6px",
				"font-size:12px",
				"cursor:pointer",
				"font-family:yuanli,sans-serif",
				"box-sizing:border-box",
				active
					? "background:rgba(92,156,230,0.34);border:1px solid rgba(130,190,255,0.85);color:#fff;font-weight:bold;"
					: "background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.16);color:#aaa;",
			].join(";");
			tab.addEventListener("click", () => {
				if (modal.isBusy() || currentSource === group.id) return;
				currentSource = group.id;
				saveSourceId(currentSource);
				renderSourceTabs();
				runCheck();
			});
			modal.sourceBar.appendChild(tab);
		}
	};

	const runCheck = async () => {
		const mySeq = ++checkSeq;
		const group = XU_SOURCE_GROUPS[currentSource];
		modal.body.innerHTML = `<div style="position:static;padding:18px 0;text-align:center;color:#9cd1ff;">正在通过 ${group.label} 检查最新版本...</div>`;
		modal.footer.innerHTML = "";
		const cancelBtn = makeBtn("关闭", "ghost");
		cancelBtn.addEventListener("click", modal.close);
		modal.footer.appendChild(cancelBtn);

		try {
			const [localManifest, remoteRes] = await Promise.all([fetchLocalManifest(), fetchRemoteManifest(currentSource)]);
			if (mySeq !== checkSeq || !document.getElementById("xu-updater-overlay")) return;

			const remoteManifest = remoteRes.manifest;
			const downloadState = { activeNodeIdx: remoteRes.activeNodeIdx };
			const curVer = String(localManifest?.version || localVersion || "未知");
			const newVer = String(remoteManifest.version || "未知");
			const { changed, totalBytes } = diffManifests(localManifest, remoteManifest);
			const notes = Array.isArray(remoteManifest.notes) ? remoteManifest.notes : [];

			const verDiff = compareVersion(newVer, curVer);
			if (verDiff < 0 || (!changed.length && verDiff === 0)) {
				modal.body.innerHTML =
					`<div style="position:static;padding:12px 0;text-align:center;">` +
					`<div style="position:static;font-size:15px;color:#67c26f;font-weight:bold;margin-bottom:6px;">✓ 当前已是最新版本（v${curVer}）</div>` +
					`<div style="position:static;font-size:12px;color:#aaa;">更新源：${group.label}（${remoteRes.nodeName}）<br>远端时间：${remoteManifest.updatedAt || "未知"}</div>` +
					`</div>`;
				return;
			}

			const notesHtml = notes.length
				? `<div style="position:static;margin-top:8px;padding:8px 10px;border-radius:6px;background:rgba(255,255,255,0.06);border-left:2px solid #ffd700;">` +
					`<div style="position:static;color:#ffd700;font-weight:bold;margin-bottom:4px;">更新说明</div>` +
					notes.map(line => `<div style="position:static;margin:2px 0;">• ${line}</div>`).join("") +
					`</div>`
				: "";

			modal.body.innerHTML =
				`<div style="position:static;display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:6px;background:rgba(92,156,230,0.14);border:1px solid rgba(92,156,230,0.35);">` +
				`<span style="position:static;">当前：<b style="position:static;color:#fff;">v${curVer}</b></span>` +
				`<span style="position:static;color:#ffd700;">→</span>` +
				`<span style="position:static;">最新：<b style="position:static;color:#67c26f;">v${newVer}</b></span>` +
				`</div>` +
				`<div style="position:static;margin-top:8px;font-size:12px;color:#ccc;">增量变更：<b style="position:static;color:#ffd700;">${changed.length}</b> 个文件（约 <b style="position:static;color:#ffd700;">${formatBytes(totalBytes)}</b>） · 节点：${remoteRes.nodeName}</div>` +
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
							const bytes = await downloadFileBytes(currentSource, downloadState, item.path);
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
							.map(f => `<div style="position:static;color:#ff9c9c;">• ${f.path}（${f.err}）</div>`)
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
				`<div style="position:static;padding:10px 0;color:#ff8a80;">检查更新失败（${group.label}）：${e?.message || e}</div>` +
				`<div style="position:static;font-size:12px;color:#aaa;">可点击上方切换另一个更新源重试，或确认仓库（${group.repoHint}）已上传 manifest.json。</div>`;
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
		const order = primary === "github" ? ["github", "gitcode"] : ["gitcode", "github"];
		let remoteRes = null;
		let usedSource = primary;
		for (const sid of order) {
			try {
				remoteRes = await fetchRemoteManifest(sid);
				usedSource = sid;
				break;
			} catch {}
		}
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
				notes.map(line => `<div style="position:static;margin:2px 0;">• ${line}</div>`).join("") +
				`</div>`
			: "";

		modal.body.innerHTML =
			`<div style="position:static;font-size:14px;color:#ffd700;font-weight:bold;margin-bottom:8px;">检测到「虚界」有可用热更新！</div>` +
			`<div style="position:static;display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:6px;background:rgba(92,156,230,0.14);border:1px solid rgba(92,156,230,0.35);">` +
			`<span style="position:static;">当前：<b style="position:static;color:#fff;">v${curVer}</b></span>` +
			`<span style="position:static;color:#ffd700;">→</span>` +
			`<span style="position:static;">最新：<b style="position:static;color:#67c26f;">v${newVer}</b></span>` +
			`</div>` +
			`<div style="position:static;margin-top:8px;font-size:12px;color:#ccc;">增量变更：<b style="position:static;color:#ffd700;">${changed.length}</b> 个文件（约 <b style="position:static;color:#ffd700;">${formatBytes(totalBytes)}</b>） · 来源：${group.label}</div>` +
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
