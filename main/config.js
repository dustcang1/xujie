import { lib, game, ui, get, ai, _status } from "../../../noname.js";
import { characterData } from "../character/characterData.js";
import { characterIntro } from "../character/characterIntro.js";
import { translate } from "../character/translate.js";
import { sihaiguobianData } from "../sihaiguobian/index.js";
import { update } from "../update.js";
import { VERSION as xuVersion } from "../version.js";
import { openXuHotUpdater } from "./updater.js";

const xuGroupOrder = ["wei", "shu", "wu", "qun", "jin", "xu_xijin", "xu_han", "shen", "devil"];
const xuGroupMeta = {
	wei: { label: "魏", color: "#5c9ce6" },
	shu: { label: "蜀", color: "#e6685c" },
	wu: { label: "吴", color: "#67c26f" },
	qun: { label: "群", color: "#d4d4d4" },
	jin: { label: "晋", color: "#b37feb" },
	xu_xijin: { label: "西晋", color: "#87d7ff" },
	xu_han: { label: "汉", color: "#e6a945" },
	shen: { label: "神", color: "#ffd700" },
	devil: { label: "魔", color: "#d44b7a" },
};

function getXuCharStats() {
	const counts = {};
	const entries = Object.values({ ...characterData, ...(sihaiguobianData?.character || {}) });
	for (const info of entries) {
		const g = info?.group || "qun";
		counts[g] = (counts[g] || 0) + 1;
	}
	const extraGroups = Object.keys(counts).filter(g => !xuGroupOrder.includes(g));
	const ordered = [...xuGroupOrder.filter(g => counts[g] > 0), ...extraGroups];
	return {
		total: entries.length,
		items: ordered.map(g => ({
			key: g,
			label: xuGroupMeta[g]?.label || lib.translate?.[g] || g,
			color: xuGroupMeta[g]?.color || "#ff9c6e",
			count: counts[g] || 0,
		})),
	};
}

const xuInitialStats = getXuCharStats();

if (typeof window !== "undefined") {
	window._xuShowCharCountTip = function (anchor) {
		window._xuHideCharCountTip();
		const stats = getXuCharStats();
		const tip = document.createElement("div");
		tip.id = "xu-char-count-tooltip";
		tip.style.cssText = [
			"position:fixed",
			"z-index:999999",
			"pointer-events:none",
			"box-sizing:border-box",
			"width:auto",
			"height:auto",
			"min-width:185px",
			"padding:10px 12px",
			"border-radius:8px",
			"background:rgba(20,22,28,0.95)",
			"border:1px solid rgba(255,215,0,0.45)",
			"box-shadow:0 6px 20px rgba(0,0,0,0.6)",
			"color:#f0f0f0",
			"font-family:yuanli,sans-serif",
			"font-size:14px",
			"line-height:1.5",
			"backdrop-filter:blur(6px)",
		].join(";");
		const rowsHtml = stats.items
			.map(
				item =>
					`<div style="position:static;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:3px 8px;border-radius:4px;background:rgba(255,255,255,0.06);box-sizing:border-box;">` +
					`<span style="position:static;color:${item.color};font-weight:bold;">${item.label}</span>` +
					`<span style="position:static;color:#ffffff;font-weight:bold;">${item.count}</span>` +
					`</div>`
			)
			.join("");
		tip.innerHTML =
			`<div style="position:static;font-size:13px;color:#ffd700;font-weight:bold;margin-bottom:8px;padding-bottom:5px;border-bottom:1px solid rgba(255,255,255,0.15);text-align:center;white-space:nowrap;">各势力武将数量（共 ${stats.total} 名）</div>` +
			`<div style="position:static;display:grid;grid-template-columns:repeat(2,minmax(74px,1fr));gap:6px 8px;">${rowsHtml}</div>`;
		document.body.appendChild(tip);
		const rect = anchor.getBoundingClientRect();
		const tipRect = tip.getBoundingClientRect();
		let left = rect.left + rect.width / 2 - tipRect.width / 2;
		let top = rect.bottom + 8;
		if (left + tipRect.width > window.innerWidth - 10) {
			left = window.innerWidth - tipRect.width - 10;
		}
		if (left < 10) left = 10;
		if (top + tipRect.height > window.innerHeight - 10) {
			top = rect.top - tipRect.height - 8;
		}
		if (top < 10) top = 10;
		tip.style.left = `${left}px`;
		tip.style.top = `${top}px`;
	};
	window._xuHideCharCountTip = function () {
		const old = document.getElementById("xu-char-count-tooltip");
		if (old) old.remove();
	};
}

function getXuRowHtml(titleHtml, badgeText, badgeType) {
	const styles = {
		closed: "background:rgba(120,125,135,0.45);border:1px solid rgba(255,255,255,0.18);color:#e6e6e6;",
		open: "background:rgba(76,175,80,0.82);border:1px solid rgba(129,212,132,0.8);color:#fff;",
		read: "background:rgba(92,156,230,0.35);border:1px solid rgba(92,156,230,0.65);color:#cfe4ff;",
		gold: "background:rgba(255,193,7,0.18);border:1px solid rgba(255,215,0,0.45);color:#ffd700;",
		action: "background:rgba(92,156,230,0.28);border:1px solid rgba(92,156,230,0.6);color:#d8ecff;",
	};
	const badgeCss = styles[badgeType] || styles.closed;
	return (
		`<div style="position:static;display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;padding:2px 0;box-sizing:border-box;font-family:yuanli,sans-serif;flex-wrap:nowrap;">` +
		`<span style="position:static;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;flex-shrink:0;">${titleHtml}</span>` +
		`<span style="position:static;display:inline-block;padding:2px 8px;border-radius:10px;font-size:12px;line-height:1.4;white-space:nowrap;flex-shrink:0;box-sizing:border-box;${badgeCss}">${badgeText}</span>` +
		`</div>`
	);
}

function createXuInfoCard(title, bodyHtml) {
	const card = document.createElement("div");
	card.style.cssText = [
		"position:static",
		"display:block",
		"width:100%",
		"box-sizing:border-box",
		"margin:6px 0 10px 0",
		"padding:10px 12px",
		"border-radius:8px",
		"background:rgba(18, 22, 30, 0.78)",
		"border:1px solid rgba(255, 215, 0, 0.35)",
		"box-shadow:0 4px 14px rgba(0, 0, 0, 0.35)",
		"color:#e8e8e8",
		"font-family:yuanli,sans-serif",
		"font-size:13px",
		"line-height:1.65",
		"text-align:left",
	].join(";");
	card.addEventListener("click", e => e.stopPropagation());
	card.innerHTML =
		`<div style="position:static;font-size:13px;font-weight:bold;color:#ffd700;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid rgba(255,215,0,0.22);">${title}</div>` +
		`<div style="position:static;">${bodyHtml}</div>`;
	return card;
}

const xuUpdateBodyHtml =
	`<div style="position:static;display:inline-block;padding:1px 8px;margin-bottom:6px;border-radius:4px;background:rgba(255,215,0,0.14);border:1px solid rgba(255,215,0,0.35);color:#ffd700;font-size:12px;">v${xuVersion} · ${update.date || "2026.12.12"}（适配 1.11.6.2）</div>` +
	(update.intro || []).map(line => `<div style="position:static;margin:3px 0;">• ${line}</div>`).join("") +
	`<div style="position:static;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(255,255,255,0.14);color:#bbb;font-size:12px;">点击上方「在线热更新」可随时检查并同步最新版本；欢迎进群投稿。</div>`;

const xuIntroBodyHtml =
	`<div style="position:static;display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:baseline;">` +
	`<span style="position:static;color:#ffd700;font-weight:bold;">原 作 者</span><span style="position:static;">虚 <s style="color:#888;">（已死掉）</s></span>` +
	`<span style="position:static;color:#ffd700;font-weight:bold;">接 任 者</span><span style="position:static;">袅袅（尚存活）</span>` +
	`<span style="position:static;color:#ffd700;font-weight:bold;">扩展版本</span><span style="position:static;">v${xuVersion}</span>` +
	`</div>` +
	`<div style="position:static;margin-top:7px;padding-top:6px;border-top:1px dashed rgba(255,255,255,0.14);color:#ccc;font-size:12px;">支持联机（部分特殊技能可能不适配）；点击下方「武将版本切换」可随时检索并切换武将版本。</div>`;

function getXuDesignerCredits() {
	const allData = { ...characterData, ...(sihaiguobianData?.character || {}) };
	const fallbackIntro = { ...characterIntro, ...(sihaiguobianData?.characterIntro || {}) };
	const fallbackTr = { ...translate, ...(sihaiguobianData?.translate || {}) };
	const byDesigner = {};
	const re = /(?:设计|作者)[：:]?\s*([^\r\n，,；;]+)/;
	for (const id of Object.keys(allData)) {
		const intro = lib.characterIntro?.[id] || fallbackIntro[id];
		if (!intro) continue;
		const match = String(intro).match(re);
		const designer = match ? match[1].split("<")[0].trim() : "";
		if (!designer) continue;
		if (!byDesigner[designer]) byDesigner[designer] = [];
		byDesigner[designer].push({
			id,
			name: lib.translate?.[id] || fallbackTr[id] || id,
			group: allData[id]?.group || "qun",
		});
	}
	return Object.entries(byDesigner)
		.map(([designer, chars]) => ({ designer, chars }))
		.sort((a, b) => b.chars.length - a.chars.length || a.designer.localeCompare(b.designer, "zh-Hans-CN"));
}

function buildXuDesignerCharsHtml(chars) {
	return (
		`<div style="position:static;display:flex;flex-wrap:wrap;gap:5px;box-sizing:border-box;">` +
		chars
			.map(c => {
				const meta = xuGroupMeta[c.group] || { label: lib.translate?.[c.group] || c.group, color: "#ff9c6e" };
				return (
					`<span style="position:static;display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:4px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.14);font-size:12px;line-height:1.4;box-sizing:border-box;">` +
					`<span style="position:static;color:${meta.color};font-weight:bold;font-size:11px;">${meta.label}</span>` +
					`<span style="position:static;color:#f4f4f4;">${c.name}</span>` +
					`</span>`
				);
			})
			.join("") +
		`</div>`
	);
}

let xuDesignerTipHideTimer = null;

function cancelHideXuDesignerTip() {
	if (xuDesignerTipHideTimer) {
		clearTimeout(xuDesignerTipHideTimer);
		xuDesignerTipHideTimer = null;
	}
}

function hideXuDesignerTip() {
	cancelHideXuDesignerTip();
	const old = document.getElementById("xu-designer-chars-tooltip");
	if (old) old.remove();
}

function scheduleHideXuDesignerTip() {
	cancelHideXuDesignerTip();
	xuDesignerTipHideTimer = setTimeout(() => {
		xuDesignerTipHideTimer = null;
		const old = document.getElementById("xu-designer-chars-tooltip");
		if (old) old.remove();
	}, 240);
}

function showXuDesignerTip(anchor, entry) {
	hideXuDesignerTip();
	const rect = anchor.getBoundingClientRect();
	const rightSpace = window.innerWidth - rect.right - 16;
	const leftSpace = rect.left - 16;
	const bestSideSpace = Math.max(rightSpace, leftSpace);
	if (isXuCompactLayout() || bestSideSpace < 220) return;

	const tipWidth = Math.min(360, Math.floor(bestSideSpace));
	const tip = document.createElement("div");
	tip.id = "xu-designer-chars-tooltip";
	tip.style.cssText = [
		"position:fixed",
		"z-index:999999",
		"pointer-events:auto",
		"box-sizing:border-box",
		"display:flex",
		"flex-direction:column",
		`width:${tipWidth}px`,
		"max-height:72vh",
		"overflow:hidden",
		"padding:10px 12px",
		"border-radius:8px",
		"background:rgba(18, 22, 30, 0.96)",
		"border:1px solid rgba(255, 215, 0, 0.5)",
		"box-shadow:0 8px 26px rgba(0, 0, 0, 0.72)",
		"color:#ececec",
		"font-family:yuanli,sans-serif",
		"font-size:13px",
		"line-height:1.5",
		"text-align:left",
		"backdrop-filter:blur(6px)",
	].join(";");
	tip.addEventListener("mouseenter", cancelHideXuDesignerTip);
	tip.addEventListener("mouseleave", scheduleHideXuDesignerTip);
	tip.addEventListener("click", e => e.stopPropagation());
	tip.addEventListener("wheel", e => e.stopPropagation(), { passive: true });

	tip.innerHTML =
		`<div style="position:static;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid rgba(255,215,0,0.28);">` +
		`<span style="position:static;color:#ffd700;font-weight:bold;font-size:14px;">@${entry.designer} · 设计武将（${entry.chars.length}名）</span>` +
		`<span class="xu-designer-close" style="position:static;cursor:pointer;font-size:15px;line-height:1;padding:0 3px;color:#bbb;">×</span>` +
		`</div>` +
		`<div style="position:static;flex:1;min-height:0;overflow-y:auto;padding-right:2px;overscroll-behavior:contain;box-sizing:border-box;">${buildXuDesignerCharsHtml(entry.chars)}</div>`;
	const closeBtn = tip.querySelector(".xu-designer-close");
	if (closeBtn) closeBtn.addEventListener("click", hideXuDesignerTip);
	document.body.appendChild(tip);

	const tipRect = tip.getBoundingClientRect();
	const left = rightSpace >= leftSpace ? rect.right + 6 : Math.max(10, rect.left - tipRect.width - 6);
	let top = rect.top + rect.height / 2 - tipRect.height / 2;
	if (top + tipRect.height > window.innerHeight - 10) {
		top = window.innerHeight - tipRect.height - 10;
	}
	if (top < 10) top = 10;
	tip.style.left = `${left}px`;
	tip.style.top = `${top}px`;
}

function createXuCreditsCard() {
	const card = document.createElement("div");
	card.style.cssText = [
		"position:static",
		"display:block",
		"width:100%",
		"box-sizing:border-box",
		"margin:6px 0 10px 0",
		"padding:10px 12px",
		"border-radius:8px",
		"background:rgba(18, 22, 30, 0.78)",
		"border:1px solid rgba(255, 215, 0, 0.35)",
		"box-shadow:0 4px 14px rgba(0, 0, 0, 0.35)",
		"color:#e8e8e8",
		"font-family:yuanli,sans-serif",
		"font-size:13px",
		"line-height:1.6",
		"text-align:left",
	].join(";");
	card.addEventListener("click", e => e.stopPropagation());

	const compact = isXuCompactLayout();
	const header = document.createElement("div");
	header.style.cssText =
		"position:static;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid rgba(255,215,0,0.22);box-sizing:border-box;";
	header.innerHTML =
		`<span style="position:static;font-size:13px;font-weight:bold;color:#ffd700;">鸣谢名单</span>` +
		`<span style="position:static;font-size:11px;color:#aaa;">${compact ? "点击设计者查看武将" : "鼠标悬浮查看设计武将"}</span>`;
	card.appendChild(header);

	const artRow = document.createElement("div");
	artRow.style.cssText = [
		"position:static",
		"padding:6px 8px",
		"margin-bottom:8px",
		"border-radius:5px",
		"background:rgba(92, 156, 230, 0.14)",
		"border-left:3px solid #5c9ce6",
		"color:#eef6ff",
		"box-sizing:border-box",
	].join(";");
	artRow.innerHTML = `鸣谢：<span style="position:static;color:#8cc4ff;font-weight:bold;">@www</span> 为本扩展提供的露头素材`;
	card.appendChild(artRow);

	const listWrap = document.createElement("div");
	listWrap.style.cssText = "position:static;display:flex;flex-direction:column;gap:5px;box-sizing:border-box;";

	const credits = getXuDesignerCredits();
	let openedDesigner = null;
	let openedInlineBox = null;
	let openedTag = null;
	const closeInline = () => {
		if (openedInlineBox && openedInlineBox.parentNode) {
			openedInlineBox.parentNode.removeChild(openedInlineBox);
		}
		if (openedTag) openedTag.textContent = "查看 ▾";
		openedDesigner = null;
		openedInlineBox = null;
		openedTag = null;
	};

	for (const entry of credits) {
		const itemWrap = document.createElement("div");
		itemWrap.style.cssText = "position:static;display:flex;flex-direction:column;gap:4px;box-sizing:border-box;";

		const row = document.createElement("div");
		row.style.cssText = [
			"position:static",
			"display:flex",
			"align-items:center",
			"justify-content:space-between",
			"gap:6px",
			"padding:5px 8px",
			"border-radius:5px",
			"background:rgba(255, 255, 255, 0.05)",
			"border:1px solid rgba(255, 255, 255, 0.08)",
			"cursor:pointer",
			"box-sizing:border-box",
		].join(";");

		const textSpan = document.createElement("span");
		textSpan.style.cssText = "position:static;color:#ececec;line-height:1.5;";
		textSpan.innerHTML =
			`鸣谢：<span style="position:static;color:#ffd700;font-weight:bold;border-bottom:1px dashed rgba(255,215,0,0.65);padding:0 2px;">@${entry.designer}</span> ` +
			`为本扩展提供了 <span style="position:static;color:#ffd700;font-weight:bold;">${entry.chars.length}</span> 个将`;

		const toggleTag = document.createElement("span");
		toggleTag.style.cssText =
			"position:static;flex-shrink:0;font-size:11px;padding:1px 6px;border-radius:4px;background:rgba(255,215,0,0.14);border:1px solid rgba(255,215,0,0.32);color:#ffd700;white-space:nowrap;";
		toggleTag.textContent = "查看 ▾";
		if (!compact) {
			toggleTag.style.display = "none";
		}

		row.appendChild(textSpan);
		row.appendChild(toggleTag);

		const toggleInline = () => {
			if (openedDesigner === entry.designer) {
				closeInline();
				return;
			}
			closeInline();
			const inlineBox = document.createElement("div");
			inlineBox.style.cssText = [
				"position:static",
				"padding:7px 8px",
				"border-radius:6px",
				"background:rgba(14, 18, 26, 0.92)",
				"border:1px solid rgba(255, 215, 0, 0.32)",
				"box-sizing:border-box",
			].join(";");
			inlineBox.innerHTML = buildXuDesignerCharsHtml(entry.chars);
			itemWrap.appendChild(inlineBox);
			openedDesigner = entry.designer;
			openedInlineBox = inlineBox;
			openedTag = toggleTag;
			toggleTag.textContent = "收起 ▴";
		};

		row.addEventListener("mouseenter", () => {
			if (!isXuCompactLayout()) showXuDesignerTip(row, entry);
		});
		row.addEventListener("mouseleave", () => {
			if (!isXuCompactLayout()) scheduleHideXuDesignerTip();
		});
		row.addEventListener("click", e => {
			e.stopPropagation();
			const rect = row.getBoundingClientRect();
			const bestSideSpace = Math.max(window.innerWidth - rect.right - 16, rect.left - 16);
			if (isXuCompactLayout() || bestSideSpace < 220) {
				hideXuDesignerTip();
				toggleInline();
			} else {
				showXuDesignerTip(row, entry);
			}
		});

		itemWrap.appendChild(row);
		listWrap.appendChild(itemWrap);
	}

	card.appendChild(listWrap);
	return card;
}

const XU_ONLY_PACK_IDS = ["虚界", "xu_sihaiguobian"];

function getOtherExtCharacterNames() {
	const names = new Set();
	for (const packName of Object.keys(lib.characterPack || {})) {
		if (packName.startsWith("mode_extension_")) {
			const extName = packName.slice("mode_extension_".length);
			if (extName && extName !== "虚界") names.add(extName);
		}
	}
	return Array.from(names);
}

export function applyXuOnlyThisPack(enable, askReload = false) {
	if (enable) {
		// 仅在尚未保存备份时记录原始将池，防止重复开启覆盖原备份
		if (!lib.config.extension_虚界_onlyThisPackBackup) {
			const extCharEnable = {};
			for (const extName of getOtherExtCharacterNames()) {
				const key = `extension_${extName}_characters_enable`;
				extCharEnable[extName] = lib.config[key] === undefined ? true : Boolean(lib.config[key]);
			}
			const backup = {
				characters: Array.isArray(lib.config.characters) ? lib.config.characters.slice() : [],
				extCharEnable,
			};
			game.saveExtensionConfig("虚界", "onlyThisPackBackup", backup);
		}
		lib.config.characters = XU_ONLY_PACK_IDS.slice();
		game.saveConfig("characters", lib.config.characters);
		game.saveExtensionConfig("虚界", "characters_enable", true);
		for (const extName of getOtherExtCharacterNames()) {
			game.saveExtensionConfig(extName, "characters_enable", false);
		}
		game.saveExtensionConfig("虚界", "onlyThisPack", true);
	} else {
		const backup = lib.config.extension_虚界_onlyThisPackBackup;
		if (backup && Array.isArray(backup.characters) && backup.characters.length) {
			lib.config.characters = backup.characters.slice();
		} else {
			const cur = Array.isArray(lib.config.characters) ? lib.config.characters.slice() : [];
			if (!cur.includes("standard")) cur.unshift("standard");
			lib.config.characters = cur;
		}
		game.saveConfig("characters", lib.config.characters);
		if (backup && backup.extCharEnable && typeof backup.extCharEnable === "object") {
			for (const [extName, origVal] of Object.entries(backup.extCharEnable)) {
				game.saveExtensionConfig(extName, "characters_enable", Boolean(origVal));
			}
		}
		game.saveExtensionConfig("虚界", "onlyThisPackBackup", null);
		game.saveExtensionConfig("虚界", "onlyThisPack", false);
	}
	if (typeof ui.updateCharacterPackMenu === "function") {
		try {
			ui.updateCharacterPackMenu();
		} catch {}
	}
	if (askReload && typeof confirm === "function") {
		const msg = enable
			? "已开启「只留本扩展武将」（将池仅保留虚界与四海国变），重启游戏后生效。\n是否立即重启？"
			: "已关闭「只留本扩展武将」并恢复原将池设置，重启游戏后生效。\n是否立即重启？";
		if (confirm(msg)) {
			game.reload();
		}
	}
}

let block = {
	intro: {
		name: getXuRowHtml("鸣谢名单", "查看 ▼", "closed"),
		clear: true,
		onclick: function () {
			if (!this.creditsCard) {
				const more = createXuCreditsCard();
				this.parentNode.insertBefore(more, this.nextSibling);
				this.creditsCard = more;
				this.innerHTML = getXuRowHtml("鸣谢名单", "收起 ▲", "open");
			} else {
				hideXuDesignerTip();
				if (this.creditsCard.parentNode) this.creditsCard.parentNode.removeChild(this.creditsCard);
				delete this.creditsCard;
				this.innerHTML = getXuRowHtml("鸣谢名单", "已读 ▼", "read");
			}
		},
	},
	charCount: {
		name: getXuRowHtml(
			`已有 <span style="position:static;color:#ffd700;font-weight:bold;font-size:1.15em;text-shadow:0 0 6px rgba(255,215,0,0.65);border-bottom:1px dashed rgba(255,215,0,0.75);padding:0 3px;cursor:help;" onmouseenter="window._xuShowCharCountTip(this)" onmouseleave="window._xuHideCharCountTip()">${xuInitialStats.total}</span> 名武将`,
			"适配 1.11.6.2",
			"gold"
		),
		clear: true,
	},
	onlyThisPack: {
		name: getXuRowHtml(
			"只留本扩展武将",
			lib.config.extension_虚界_onlyThisPack ? "开启" : "关闭",
			lib.config.extension_虚界_onlyThisPack ? "open" : "closed"
		),
		intro: "开启后，将池仅保留虚界扩展的武将（虚界主包与「四海国变」），并自动备份原已开启的武将包；关闭后自动恢复原将池设置（重启游戏后生效）。",
		clear: true,
		update: function () {
			const enabled = Boolean(lib.config.extension_虚界_onlyThisPack);
			this.innerHTML = getXuRowHtml("只留本扩展武将", enabled ? "开启" : "关闭", enabled ? "open" : "closed");
		},
		onclick: function () {
			const next = !Boolean(lib.config.extension_虚界_onlyThisPack);
			this.innerHTML = getXuRowHtml("只留本扩展武将", next ? "开启" : "关闭", next ? "open" : "closed");
			applyXuOnlyThisPack(next, true);
		},
	},
	hotUpdate: {
		name: getXuRowHtml(
			`在线热更新 <span style="position:static;color:#aaa;font-size:12px;">v${xuVersion}</span>`,
			"检查更新",
			"open"
		),
		clear: true,
		onclick: function () {
			openXuHotUpdater();
		},
	},
	copyQq: {
		name: getXuRowHtml(
			`交流群 <span style="position:static;color:#9cd1ff;font-family:monospace;font-size:14px;">105822182</span>`,
			"点击复制",
			"action"
		),
		clear: true,
		onclick: function () {
			const textarea = document.createElement("textarea");
			textarea.setAttribute("readonly", "readonly");
			textarea.value = "105822182";
			document.body.appendChild(textarea);
			textarea.select();
			const ok = document.execCommand("copy");
			document.body.removeChild(textarea);
			if (ok) {
				this.innerHTML = getXuRowHtml(
					`交流群 <span style="position:static;color:#9cd1ff;font-family:monospace;font-size:14px;">105822182</span>`,
					"✓ 已复制",
					"open"
				);
				clearTimeout(this._copyTimer);
				this._copyTimer = setTimeout(() => {
					this.innerHTML = getXuRowHtml(
						`交流群 <span style="position:static;color:#9cd1ff;font-family:monospace;font-size:14px;">105822182</span>`,
						"点击复制",
						"action"
					);
				}, 1600);
			} else {
				alert("复制失败，再试试");
			}
		},
	},
	GXNR: {
		name: getXuRowHtml("更新内容", "查看 ▼", "closed"),
		clear: true,
		onclick: function () {
			if (!this.GXNR) {
				const more = createXuInfoCard("更新日志", xuUpdateBodyHtml);
				this.parentNode.insertBefore(more, this.nextSibling);
				this.GXNR = more;
				this.innerHTML = getXuRowHtml("更新内容", "收起 ▲", "open");
			} else {
				if (this.GXNR.parentNode) this.GXNR.parentNode.removeChild(this.GXNR);
				delete this.GXNR;
				this.innerHTML = getXuRowHtml("更新内容", "已读 ▼", "read");
			}
		},
	},
	KZJS: {
		name: getXuRowHtml("扩展介绍", "查看 ▼", "closed"),
		clear: true,
		onclick: function () {
			if (!this.KZJS) {
				const more = createXuInfoCard("关于「虚界」", xuIntroBodyHtml);
				this.parentNode.insertBefore(more, this.nextSibling);
				this.KZJS = more;
				this.innerHTML = getXuRowHtml("扩展介绍", "收起 ▲", "open");
			} else {
				if (this.KZJS.parentNode) this.KZJS.parentNode.removeChild(this.KZJS);
				delete this.KZJS;
				this.innerHTML = getXuRowHtml("扩展介绍", "已读 ▼", "read");
			}
		},
	},
};

const xuVersionList = [
	{ key: "xu_dongyun", name: "董允" },
	{ key: "xu_guanyu", name: "关羽" },
	{ key: "xu_caoang", name: "曹昂" },
	{ key: "xu_zhangmancheng", name: "张曼成" },
	{ key: "xuj_zhoutai", name: "神周泰" },
	{ key: "xu_xin_wanglang", name: "新王朗" },
	{ key: "xu_yuanshao", name: "袁绍" },
	{ key: "xu_xin_yuanshao", name: "新袁绍" },
	{ key: "xu_xiahouyuan", name: "夏侯渊" },
	{ key: "xu_zhuran", name: "朱然" },
	{ key: "xu_xin_xiahouyuan", name: "新夏侯渊" },
	{ key: "xu_msunquan", name: "谋孙权" },
	{ key: "xu_huojun", name: "霍峻" },
	{ key: "xu_handang", name: "韩当" },
	{ key: "xu_huaxiong", name: "华雄" },
	{ key: "xu_zhouchu", name: "周处" },
	{ key: "xu_sunquan", name: "孙权" },
	{ key: "xu_wenyang", name: "文鸯" },
	{ key: "xu_wangping", name: "王平" },
	{ key: "xu_shen_zhonghui", name: "神钟会" },
	{ key: "xu_lukang", name: "陆抗" },
	{ key: "xu_xin_xuyou", name: "新许攸" },
	{ key: "xu_xin_dongzhuo", name: "新董卓" },
	{ key: "xu_jiangwei", name: "姜维" },
	{ key: "xu_caoren", name: "曹仁" },
	{ key: "xu_dengai", name: "邓艾" },
	{ key: "xu_mo_lvbu", name: "魔吕布" },
	{ key: "xu_pangtong", name: "庞统" },
].sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));

const xuVersionCharIdMap = {
	xuj_zhoutai: "xu_shen_zhoutai",
	xu_msunquan: "xu_mou_sunquan",
};

function getXuVersionDiffs(item) {
	const charId = xuVersionCharIdMap[item.key] || item.key;
	const info = characterData[charId];
	const skills = Array.isArray(info?.skills) ? info.skills : [];
	const cfgKey = "extension_虚界_" + item.key;
	const origVal = lib.config[cfgKey];
	const dummyPlayer = {
		storage: {},
		countMark: () => 0,
		hasSkill: () => true,
		getStorage: () => [],
		group: info?.group || "qun",
	};
	const diffs = [];
	const readSkillDesc = skill => {
		const dyn = lib.dynamicTranslate?.[skill];
		if (typeof dyn === "function") {
			try {
				const res = dyn(dummyPlayer);
				if (typeof res === "string" && res.length) return res;
			} catch (e) {}
		}
		return lib.translate?.[skill + "_info"] || "";
	};
	try {
		for (const skill of skills) {
			lib.config[cfgKey] = "1";
			const normalText = readSkillDesc(skill);
			lib.config[cfgKey] = "false";
			const fullText = readSkillDesc(skill);
			if (normalText !== fullText) {
				diffs.push({
					skillName: lib.translate?.[skill] || skill,
					normalText,
					fullText,
				});
			}
		}
	} finally {
		if (origVal === undefined) delete lib.config[cfgKey];
		else lib.config[cfgKey] = origVal;
	}
	return { charId, diffs };
}

let xuVersionDiffHideTimer = null;

function cancelHideXuVersionDiffTip() {
	if (xuVersionDiffHideTimer) {
		clearTimeout(xuVersionDiffHideTimer);
		xuVersionDiffHideTimer = null;
	}
}

function hideXuVersionDiffTip() {
	cancelHideXuVersionDiffTip();
	const old = document.getElementById("xu-version-diff-tooltip");
	if (old) old.remove();
}

function scheduleHideXuVersionDiffTip() {
	cancelHideXuVersionDiffTip();
	xuVersionDiffHideTimer = setTimeout(() => {
		xuVersionDiffHideTimer = null;
		const old = document.getElementById("xu-version-diff-tooltip");
		if (old) old.remove();
	}, 240);
}

function isXuCompactLayout() {
	if (typeof window === "undefined") return false;
	const noHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: none)").matches;
	return Boolean(lib.device) || noHover || window.innerWidth < 760;
}

function buildXuVersionDiffBodyHtml(diffs) {
	if (!diffs.length) {
		return `<div style="position:static;color:#ccc;font-size:12px;">该武将完全体主要解除或提升了技能发动次数/数值上限（文案无独立分支）。</div>`;
	}
	return diffs
		.map(
			d =>
				`<div style="position:static;margin-bottom:8px;">` +
				`<div style="position:static;color:#ffd700;font-weight:bold;margin-bottom:4px;">〖${d.skillName}〗</div>` +
				`<div style="position:static;padding:5px 7px;margin-bottom:4px;border-radius:5px;background:rgba(92,156,230,0.12);border-left:2px solid #5c9ce6;">` +
				`<span style="position:static;color:#8cc4ff;font-weight:bold;">普通：</span>${d.normalText}` +
				`</div>` +
				`<div style="position:static;padding:5px 7px;border-radius:5px;background:rgba(255,193,7,0.12);border-left:2px solid #ffc107;">` +
				`<span style="position:static;color:#ffd700;font-weight:bold;">完全体：</span>${d.fullText}` +
				`</div>` +
				`</div>`
		)
		.join("");
}

function showXuVersionDiffTip(anchor, item) {
	hideXuVersionDiffTip();
	const rect = anchor.getBoundingClientRect();
	const rightSpace = window.innerWidth - rect.right - 16;
	const leftSpace = rect.left - 16;
	const bestSideSpace = Math.max(rightSpace, leftSpace);
	// 移动端或左右两侧均不足以放下侧边浮窗时，不弹出遮挡浮窗（改由行内展开查看）
	if (isXuCompactLayout() || bestSideSpace < 230) return;

	const { charId, diffs } = getXuVersionDiffs(item);
	const curIsFull = String(lib.config["extension_虚界_" + item.key] ?? "1") === "false";
	const tipWidth = Math.min(400, Math.floor(bestSideSpace));
	const tip = document.createElement("div");
	tip.id = "xu-version-diff-tooltip";
	tip.style.cssText = [
		"position:fixed",
		"z-index:999999",
		"pointer-events:auto",
		"box-sizing:border-box",
		"display:flex",
		"flex-direction:column",
		`width:${tipWidth}px`,
		"max-height:76vh",
		"overflow:hidden",
		"padding:10px 12px",
		"border-radius:8px",
		"background:rgba(18, 22, 30, 0.96)",
		"border:1px solid rgba(255, 215, 0, 0.5)",
		"box-shadow:0 8px 26px rgba(0, 0, 0, 0.72)",
		"color:#ececec",
		"font-family:yuanli,sans-serif",
		"font-size:13px",
		"line-height:1.55",
		"text-align:left",
		"backdrop-filter:blur(6px)",
	].join(";");
	tip.addEventListener("mouseenter", cancelHideXuVersionDiffTip);
	tip.addEventListener("mouseleave", scheduleHideXuVersionDiffTip);
	tip.addEventListener("click", e => e.stopPropagation());
	tip.addEventListener("wheel", e => e.stopPropagation(), { passive: true });

	const titleName = lib.translate?.[charId] || item.name;
	const headerHtml =
		`<div style="position:static;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid rgba(255,215,0,0.28);">` +
		`<span style="position:static;color:#ffd700;font-weight:bold;font-size:14px;">${titleName} · 版本差异</span>` +
		`<span style="position:static;display:inline-flex;align-items:center;gap:6px;">` +
		`<span style="position:static;font-size:11px;padding:1px 6px;border-radius:4px;background:${curIsFull ? "rgba(255,179,0,0.28)" : "rgba(92,156,230,0.28)"};color:${curIsFull ? "#ffd700" : "#b8dcff"};">当前：${curIsFull ? "完全体" : "普通"}</span>` +
		`<span class="xu-diff-close" style="position:static;cursor:pointer;font-size:15px;line-height:1;padding:0 3px;color:#bbb;">×</span>` +
		`</span>` +
		`</div>`;

	const bodyHtml = buildXuVersionDiffBodyHtml(diffs);
	tip.innerHTML =
		headerHtml +
		`<div style="position:static;flex:1;min-height:0;overflow-y:auto;padding-right:4px;overscroll-behavior:contain;box-sizing:border-box;">${bodyHtml}</div>`;
	const closeBtn = tip.querySelector(".xu-diff-close");
	if (closeBtn) closeBtn.addEventListener("click", hideXuVersionDiffTip);
	document.body.appendChild(tip);

	const tipRect = tip.getBoundingClientRect();
	const left = rightSpace >= leftSpace ? rect.right + 6 : Math.max(10, rect.left - tipRect.width - 6);
	let top = rect.top + rect.height / 2 - tipRect.height / 2;
	if (top + tipRect.height > window.innerHeight - 10) {
		top = window.innerHeight - tipRect.height - 10;
	}
	if (top < 10) top = 10;
	tip.style.left = `${left}px`;
	tip.style.top = `${top}px`;
}

function getXuVersionSwitchHtml(opened) {
	return getXuRowHtml(
		`武将版本切换 <span style="position:static;font-size:12px;color:#ffd700;opacity:0.9;">(${xuVersionList.length}名)</span>`,
		opened ? "收起 ▲" : "展开 ▼",
		opened ? "open" : "closed"
	);
}

function createXuVersionPanel() {
	const panel = document.createElement("div");
	panel.className = "xu-char-version-panel";
	panel.style.cssText = [
		"position:static",
		"display:block",
		"width:100%",
		"box-sizing:border-box",
		"margin:6px 0 10px 0",
		"padding:10px",
		"border-radius:8px",
		"background:rgba(18, 22, 30, 0.72)",
		"border:1px solid rgba(255, 215, 0, 0.35)",
		"font-family:yuanli,sans-serif",
	].join(";");
	panel.addEventListener("click", e => e.stopPropagation());

	// 搜索栏
	const searchWrap = document.createElement("div");
	searchWrap.style.cssText =
		"position:static;display:flex;align-items:center;gap:6px;margin-bottom:8px;box-sizing:border-box;";

	const input = document.createElement("input");
	input.type = "text";
	input.placeholder = "搜索可切换武将（如：关羽、袁绍）...";
	input.style.cssText = [
		"position:static",
		"flex:1",
		"min-width:0",
		"height:28px",
		"padding:0 10px",
		"border-radius:6px",
		"border:1px solid rgba(255, 255, 255, 0.25)",
		"background:rgba(0, 0, 0, 0.45)",
		"color:#fff",
		"font-size:13px",
		"outline:none",
		"box-sizing:border-box",
		"user-select:text",
		"-webkit-user-select:text",
	].join(";");
	input.addEventListener("keydown", e => e.stopPropagation());
	input.addEventListener("keyup", e => e.stopPropagation());
	input.addEventListener("mousedown", e => e.stopPropagation());

	const clearBtn = document.createElement("button");
	clearBtn.type = "button";
	clearBtn.textContent = "清空";
	clearBtn.style.cssText = [
		"position:static",
		"height:28px",
		"padding:0 8px",
		"border-radius:6px",
		"border:1px solid rgba(255, 255, 255, 0.22)",
		"background:rgba(255, 255, 255, 0.1)",
		"color:#ddd",
		"font-size:12px",
		"cursor:pointer",
		"display:none",
		"box-sizing:border-box",
	].join(";");

	const countSpan = document.createElement("span");
	countSpan.style.cssText = "position:static;font-size:12px;color:#bbb;white-space:nowrap;";

	searchWrap.appendChild(input);
	searchWrap.appendChild(clearBtn);
	searchWrap.appendChild(countSpan);
	panel.appendChild(searchWrap);

	// 列表容器
	const listBox = document.createElement("div");
	listBox.style.cssText = [
		"position:static",
		"display:flex",
		"flex-direction:column",
		"gap:5px",
		"max-height:280px",
		"overflow-y:auto",
		"padding-right:2px",
		"box-sizing:border-box",
	].join(";");
	panel.appendChild(listBox);

	const applyBtnStyle = (btn, active, isFull) => {
		btn.style.cssText = [
			"position:static",
			"padding:3px 10px",
			"border-radius:4px",
			"font-size:12px",
			"cursor:pointer",
			"border:1px solid " + (active ? (isFull ? "rgba(255, 193, 7, 0.85)" : "rgba(92, 156, 230, 0.85)") : "rgba(255, 255, 255, 0.18)"),
			"background:" + (active ? (isFull ? "rgba(255, 179, 0, 0.35)" : "rgba(92, 156, 230, 0.35)") : "rgba(255, 255, 255, 0.06)"),
			"color:" + (active ? "#fff" : "#aaa"),
			"font-weight:" + (active ? "bold" : "normal"),
			"box-sizing:border-box",
		].join(";");
	};

	const renderList = keyword => {
		const kw = (keyword || "").trim().toLowerCase();
		clearBtn.style.display = kw ? "inline-block" : "none";
		const matched = kw
			? xuVersionList.filter(item => item.name.toLowerCase().includes(kw) || item.key.toLowerCase().includes(kw))
			: xuVersionList;
		countSpan.textContent = kw ? `${matched.length}/${xuVersionList.length}` : `共${xuVersionList.length}名`;
		listBox.innerHTML = "";
		if (!matched.length) {
			const empty = document.createElement("div");
			empty.style.cssText = "position:static;text-align:center;padding:16px 0;color:#999;font-size:13px;";
			empty.textContent = "未找到匹配的可切换武将";
			listBox.appendChild(empty);
			return;
		}
		let openedInlineKey = null;
		let openedInlineBox = null;
		let openedInlineTag = null;
		const closeInlineDiff = () => {
			if (openedInlineBox && openedInlineBox.parentNode) {
				openedInlineBox.parentNode.removeChild(openedInlineBox);
			}
			if (openedInlineTag) openedInlineTag.textContent = "差异 ▾";
			openedInlineKey = null;
			openedInlineBox = null;
			openedInlineTag = null;
		};

		for (const item of matched) {
			const itemWrap = document.createElement("div");
			itemWrap.style.cssText = "position:static;display:flex;flex-direction:column;gap:4px;box-sizing:border-box;";

			const row = document.createElement("div");
			row.className = "xu-version-row";
			row.style.cssText = [
				"position:static",
				"display:flex",
				"align-items:center",
				"justify-content:space-between",
				"gap:6px",
				"padding:5px 8px",
				"border-radius:5px",
				"background:rgba(255, 255, 255, 0.05)",
				"box-sizing:border-box",
			].join(";");

			const leftBox = document.createElement("div");
			leftBox.className = "xu-version-left";
			leftBox.style.cssText =
				"position:static;display:flex;align-items:center;gap:6px;min-width:0;flex:1;cursor:pointer;box-sizing:border-box;";

			const nameEl = document.createElement("span");
			nameEl.style.cssText = "position:static;color:#f2f2f2;font-size:14px;white-space:nowrap;";
			nameEl.textContent = item.name;

			const diffTag = document.createElement("span");
			diffTag.style.cssText =
				"position:static;font-size:11px;padding:1px 5px;border-radius:4px;background:rgba(255,215,0,0.14);border:1px solid rgba(255,215,0,0.32);color:#ffd700;white-space:nowrap;";
			diffTag.textContent = "差异 ▾";
			if (!isXuCompactLayout()) {
				diffTag.style.display = "none";
			}

			leftBox.appendChild(nameEl);
			leftBox.appendChild(diffTag);

			const btnGroup = document.createElement("div");
			btnGroup.style.cssText = "position:static;display:flex;align-items:center;gap:6px;flex-shrink:0;box-sizing:border-box;";

			const curVal = String(lib.config["extension_虚界_" + item.key] ?? "1") === "false" ? "false" : "1";
			const btnNormal = document.createElement("button");
			btnNormal.type = "button";
			btnNormal.textContent = "普通";
			const btnFull = document.createElement("button");
			btnFull.type = "button";
			btnFull.textContent = "完全体";

			const updateRow = val => {
				applyBtnStyle(btnNormal, val !== "false", false);
				applyBtnStyle(btnFull, val === "false", true);
			};
			updateRow(curVal);

			const toggleInlineDiff = () => {
				if (openedInlineKey === item.key) {
					closeInlineDiff();
					return;
				}
				closeInlineDiff();
				const { diffs } = getXuVersionDiffs(item);
				const inlineBox = document.createElement("div");
				inlineBox.className = "xu-version-diff-inline";
				inlineBox.style.cssText = [
					"position:static",
					"padding:8px 9px",
					"border-radius:6px",
					"background:rgba(14, 18, 26, 0.92)",
					"border:1px solid rgba(255, 215, 0, 0.35)",
					"font-size:12px",
					"line-height:1.5",
					"color:#e8e8e8",
					"box-sizing:border-box",
				].join(";");
				inlineBox.innerHTML = buildXuVersionDiffBodyHtml(diffs);
				itemWrap.appendChild(inlineBox);
				openedInlineKey = item.key;
				openedInlineBox = inlineBox;
				openedInlineTag = diffTag;
				diffTag.textContent = "收起 ▴";
			};

			row.addEventListener("mouseenter", () => {
				if (!isXuCompactLayout()) showXuVersionDiffTip(row, item);
			});
			row.addEventListener("mouseleave", () => {
				if (!isXuCompactLayout()) scheduleHideXuVersionDiffTip();
			});
			leftBox.addEventListener("click", e => {
				e.stopPropagation();
				const rect = row.getBoundingClientRect();
				const bestSideSpace = Math.max(window.innerWidth - rect.right - 16, rect.left - 16);
				if (isXuCompactLayout() || bestSideSpace < 230) {
					hideXuVersionDiffTip();
					toggleInlineDiff();
				} else {
					showXuVersionDiffTip(row, item);
				}
			});

			btnNormal.addEventListener("click", e => {
				e.stopPropagation();
				game.saveExtensionConfig("虚界", item.key, "1");
				updateRow("1");
				if (!isXuCompactLayout() && document.getElementById("xu-version-diff-tooltip")) {
					showXuVersionDiffTip(row, item);
				}
			});
			btnFull.addEventListener("click", e => {
				e.stopPropagation();
				game.saveExtensionConfig("虚界", item.key, "false");
				updateRow("false");
				if (!isXuCompactLayout() && document.getElementById("xu-version-diff-tooltip")) {
					showXuVersionDiffTip(row, item);
				}
			});

			btnGroup.appendChild(btnNormal);
			btnGroup.appendChild(btnFull);
			row.appendChild(leftBox);
			row.appendChild(btnGroup);
			itemWrap.appendChild(row);
			listBox.appendChild(itemWrap);
		}
	};

	input.addEventListener("input", () => renderList(input.value));
	clearBtn.addEventListener("click", e => {
		e.stopPropagation();
		input.value = "";
		renderList("");
		input.focus();
	});

	renderList("");
	return panel;
}

block.charVersionSwitch = {
	name: getXuVersionSwitchHtml(false),
	clear: true,
	onclick: function () {
		if (!this._xuVersionPanel) {
			const panel = createXuVersionPanel();
			this.parentNode.insertBefore(panel, this.nextSibling);
			this._xuVersionPanel = panel;
			this.innerHTML = getXuVersionSwitchHtml(true);
		} else {
			hideXuVersionDiffTip();
			if (this._xuVersionPanel.parentNode) {
				this._xuVersionPanel.parentNode.removeChild(this._xuVersionPanel);
			}
			delete this._xuVersionPanel;
			this.innerHTML = getXuVersionSwitchHtml(false);
		}
	},
};

export const config = block;
