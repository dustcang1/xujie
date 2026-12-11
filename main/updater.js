import { lib, game, ui, get, _status } from "../../../noname.js";
import { version as localVersion } from "../version.js";

const XU_EXT_DIR = "extension/虚界";
const XU_UPDATE_SOURCES = [
	{
		name: "GitCode API",
		buildUrl: (encodedPath, ts) => `https://api.gitcode.com/api/v5/repos/dustcang/xujie/raw/${encodedPath}?ref=main&t=${ts}`,
	},
	{
		name: "GitCode Raw",
		buildUrl: (encodedPath, ts) => `https://raw.gitcode.com/dustcang/xujie/raw/main/${encodedPath}?t=${ts}`,
	},
];

let activeSourceIdx = 0;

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

async function fetchRemoteManifest() {
	let lastErr = null;
	const ts = Date.now();
	for (let i = 0; i < XU_UPDATE_SOURCES.length; i++) {
		const src = XU_UPDATE_SOURCES[i];
		try {
			const resp = await fetchWithTimeout(src.buildUrl("manifest.json", ts), 12000);
			const data = await resp.json();
			if (!data || typeof data !== "object" || !data.files) {
				throw new Error("manifest.json 格式无效");
			}
			activeSourceIdx = i;
			return data;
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

async function downloadFileBytes(relPath) {
	const encoded = encodeRelPath(relPath);
	const order = [activeSourceIdx, ...XU_UPDATE_SOURCES.map((_, i) => i).filter(i => i !== activeSourceIdx)];
	let lastErr = null;
	for (let attempt = 0; attempt < 2; attempt++) {
		for (const idx of order) {
			const src = XU_UPDATE_SOURCES[idx];
			try {
				const resp = await fetchWithTimeout(src.buildUrl(encoded, Date.now()), 25000);
				const buf = await resp.arrayBuffer();
				activeSourceIdx = idx;
				return new Uint8Array(buf);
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
	if (typeof game.promises?.ensureDirectory === "function") {
		await game.promises.ensureDirectory(targetDir);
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
		"width:min(440px, 92vw)",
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

	const body = document.createElement("div");
	body.style.cssText =
		"position:static;flex:1;min-height:0;overflow-y:auto;font-size:13px;line-height:1.6;color:#ddd;box-sizing:border-box;";

	const footer = document.createElement("div");
	footer.style.cssText =
		"position:static;display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.12);flex-shrink:0;";

	box.appendChild(header);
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
		body,
		footer,
		close,
		setBusy(v) {
			busy = Boolean(v);
			if (closeBtn) closeBtn.style.opacity = busy ? "0.3" : "1";
		},
	};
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

export async function openXuHotUpdater() {
	const modal = createUpdaterModal();
	modal.body.innerHTML = `<div style="position:static;padding:18px 0;text-align:center;color:#9cd1ff;">正在连接 GitCode 检查「虚界」最新版本...</div>`;
	const cancelBtn = makeBtn("关闭", "ghost");
	cancelBtn.addEventListener("click", modal.close);
	modal.footer.appendChild(cancelBtn);

	try {
		const [localManifest, remoteManifest] = await Promise.all([fetchLocalManifest(), fetchRemoteManifest()]);
		const curVer = localManifest?.version || localVersion || "未知";
		const newVer = remoteManifest.version || "未知";
		const { changed, totalBytes } = diffManifests(localManifest, remoteManifest);
		const notes = Array.isArray(remoteManifest.notes) ? remoteManifest.notes : [];

		if (!changed.length && curVer === newVer) {
			modal.body.innerHTML =
				`<div style="position:static;padding:12px 0;text-align:center;">` +
				`<div style="position:static;font-size:15px;color:#67c26f;font-weight:bold;margin-bottom:6px;">✓ 当前已是最新版本（v${curVer}）</div>` +
				`<div style="position:static;font-size:12px;color:#aaa;">远端更新时间：${remoteManifest.updatedAt || "未知"}</div>` +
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
			`<div style="position:static;margin-top:8px;font-size:12px;color:#ccc;">增量变更：<b style="position:static;color:#ffd700;">${changed.length}</b> 个文件（约 <b style="position:static;color:#ffd700;">${formatBytes(totalBytes)}</b>）</div>` +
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
						const bytes = await downloadFileBytes(item.path);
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
				const retryClose = makeBtn("关闭后重试", "ghost");
				retryClose.addEventListener("click", modal.close);
				modal.footer.appendChild(retryClose);
				return;
			}

			// 所有文件成功后最后写入 manifest.json，确保断点可续传
			const encoder = new TextEncoder();
			await writeExtFile("manifest.json", encoder.encode(JSON.stringify(remoteManifest, null, 2)));

			modal.setBusy(false);
			if (statusEl) {
				statusEl.style.color = "#67c26f";
				statusEl.textContent = `✓ 热更新完成（v${newVer}，共更新 ${done} 个文件）`;
			}
			if (barEl) barEl.style.width = "100%";
			if (fileEl) fileEl.textContent = "点击下方「立即重载」即可使新版本生效。";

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
		modal.setBusy(false);
		modal.body.innerHTML =
			`<div style="position:static;padding:10px 0;color:#ff8a80;">检查更新失败：${e?.message || e}</div>` +
			`<div style="position:static;font-size:12px;color:#aaa;">请确认网络畅通，且 GitCode 仓库（dustcang/xujie）已上传 manifest.json。</div>`;
	}
}
