import { lib, game, ui, get, ai, _status } from "../../../noname.js";
import { update } from "../update.js";
import { pathUtils } from "./func/path.js";
import { phaseControl } from "./func/phaseControl.js";
import { autoCheckXuHotUpdate } from "./updater.js";
import { registerSihaiguobianPack } from "../sihaiguobian/index.js";

export async function precontent(config, pack) {
	lib.init.css(lib.assetURL + "extension/虚界", "extension");

	const scriptPaths = ["character/index.js"];
	Promise.all(scriptPaths.map(path => import("../" + path)))
		.then(modules => {
			console.log("Yokoso Watashi no Soul Society！");
		})
		.catch(error => {
			alert("error " + error + "导入失败 !");
			console.error(error.message);
		});

	const changelogId = update.changelogId || lib.extensionPack?.虚界?.version || "4.32";
	if (lib.config.extension_虚界_changelog != changelogId) {
		const showXuChangeLog = () => {
			if (lib.config.extension_虚界_changelog == changelogId) return;
			if (document.getElementById("xu-changelog-overlay")) return;

			const verText = lib.extensionPack?.虚界?.version || "4.32";
			const title = `虚界 ${verText} 更新内容${update.date ? `（${update.date}）` : ""}`;
			const players = (update.player || []).filter(id => Boolean(lib.character?.[id]));

			const overlay = document.createElement("div");
			overlay.id = "xu-changelog-overlay";
			overlay.style.cssText = [
				"position:fixed",
				"inset:0",
				"z-index:19",
				"display:flex",
				"align-items:center",
				"justify-content:center",
				"background:rgba(0,0,0,0.68)",
				"backdrop-filter:blur(4px)",
				"box-sizing:border-box",
				"padding:20px",
			].join(";");

			const modal = document.createElement("div");
			modal.style.cssText = [
				"position:static",
				"width:min(760px, 92vw)",
				"max-height:84vh",
				"display:flex",
				"flex-direction:column",
				"border-radius:12px",
				"background:rgba(20, 24, 34, 0.96)",
				"border:1px solid rgba(255, 215, 0, 0.45)",
				"box-shadow:0 12px 40px rgba(0, 0, 0, 0.72)",
				"color:#f0f0f0",
				"font-family:yuanli,sans-serif",
				"overflow:hidden",
				"box-sizing:border-box",
			].join(";");

			const header = document.createElement("div");
			header.style.cssText = [
				"position:static",
				"padding:14px 20px",
				"font-size:18px",
				"font-weight:bold",
				"color:#ffd700",
				"text-align:center",
				"border-bottom:1px solid rgba(255, 215, 0, 0.25)",
				"background:rgba(255, 215, 0, 0.06)",
				"box-sizing:border-box",
			].join(";");
			header.textContent = title;

			const body = document.createElement("div");
			body.style.cssText = [
				"position:static",
				"padding:14px 20px",
				"overflow-y:auto",
				"flex:1",
				"min-height:0",
				"text-align:left",
				"font-size:14px",
				"line-height:1.7",
				"box-sizing:border-box",
			].join(";");

			const ul = document.createElement("ul");
			ul.style.cssText = "position:static;margin:0 0 12px 0;padding-left:20px;box-sizing:border-box;";
			for (const line of update.intro || []) {
				const li = document.createElement("li");
				li.style.cssText = "position:static;margin:4px 0;";
				li.innerHTML = line;
				ul.appendChild(li);
			}
			body.appendChild(ul);

			if (players.length) {
				const grid = document.createElement("div");
				grid.style.cssText = [
					"position:static",
					"display:grid",
					"grid-template-columns:repeat(auto-fill, minmax(76px, 1fr))",
					"gap:8px",
					"margin-top:8px",
					"box-sizing:border-box",
				].join(";");
				for (const id of players) {
					const card = ui.create.div();
					card.classList.add("character");
					card.link = id;
					card.style.cssText = [
						"position:static",
						"display:flex",
						"flex-direction:column",
						"align-items:center",
						"width:auto",
						"height:auto",
						"margin:0",
						"padding:4px",
						"border-radius:6px",
						"background:rgba(255,255,255,0.06)",
						"border:1px solid rgba(255,255,255,0.12)",
						"box-shadow:none",
						"cursor:pointer",
						"box-sizing:border-box",
					].join(";");
					const img = document.createElement("img");
					img.src = lib.character[id]?.img || `${lib.assetURL}extension/虚界/image/character/${id}.jpg`;
					img.alt = lib.translate[id] || id;
					img.style.cssText =
						"position:static;width:64px;height:80px;object-fit:cover;border-radius:4px;background:rgba(0,0,0,0.4);pointer-events:none;";
					img.onerror = function () {
						this.style.display = "none";
					};
					const label = document.createElement("span");
					label.style.cssText =
						"position:static;margin-top:4px;font-size:12px;color:#f5f5f5;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;pointer-events:none;";
					label.textContent = lib.translate[id] || id;
					card.appendChild(img);
					card.appendChild(label);
					lib.setIntro(card, null, true);
					grid.appendChild(card);
				}
				body.appendChild(grid);
			}

			const footer = document.createElement("div");
			footer.style.cssText = [
				"position:static",
				"padding:12px 20px",
				"display:flex",
				"justify-content:center",
				"border-top:1px solid rgba(255, 255, 255, 0.12)",
				"box-sizing:border-box",
			].join(";");
			const okBtn = document.createElement("button");
			okBtn.id = "xu-changelog-ok";
			okBtn.type = "button";
			okBtn.textContent = "确定";
			okBtn.style.cssText = [
				"position:static",
				"padding:6px 32px",
				"border-radius:6px",
				"border:1px solid rgba(255, 215, 0, 0.6)",
				"background:rgba(255, 193, 7, 0.25)",
				"color:#fff",
				"font-family:yuanli,sans-serif",
				"font-size:15px",
				"font-weight:bold",
				"cursor:pointer",
			].join(";");
			const closeOverlay = () => {
				game.saveExtensionConfig("虚界", "changelog", changelogId);
				if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
			};
			okBtn.addEventListener("click", e => {
				e.stopPropagation();
				closeOverlay();
			});
			footer.appendChild(okBtn);

			modal.appendChild(header);
			modal.appendChild(body);
			modal.appendChild(footer);
			overlay.appendChild(modal);
			(ui.window || document.body).appendChild(overlay);
		};
		lib.arenaReady.push(() => {
			setTimeout(showXuChangeLog, 300);
		});
	}

	// 进游戏静默自动联网检测热更新（有新版或变更文件时弹窗提醒，无网/已是最新则静默不打扰）
	lib.arenaReady.push(() => {
		setTimeout(() => autoCheckXuHotUpdate(), 1800);
	});

	// 前缀（基础前缀 + 表驱动组合前缀）
	const basePrefixes = {
		虚: { color: "#c0c0c0", nature: "ice" },
		新: { color: "#fefedc", nature: "shenmm" },
		宴: { color: "#7CCD7C", nature: "woodmm" },
	};
	for (const [key, cfg] of Object.entries(basePrefixes)) {
		lib.namePrefix.set(key, cfg);
	}
	if (!lib.namePrefix.has("群")) {
		lib.namePrefix.set("群", { color: "#d8c8a0", nature: "soilmm" });
	}
	const comboPrefixes = [
		["虚", "神"],
		["虚", "谋"],
		["虚", "新"],
		["虚", "新", "神"],
		["虚", "SP"],
		["虚", "宴"],
		["虚", "疑"],
		["虚", "威"],
		["虚", "汉"],
		["虚", "群"],
	];
	for (const parts of comboPrefixes) {
		lib.namePrefix.set(parts.join(""), {
			getSpan(prefix, name) {
				return parts.map(p => get.prefixSpan(p, name)).join("");
			},
		});
	}
	game.addGroup("xu", "虚", {
		color: [167, 166, 165, 1],
	});
	game.addGroup("xu_chu", "楚", {
		color: [255, 125, 64, 1],
	});
	game.addGroup("xu_xijin", "西晋", {
		color: [135, 215, 255, 1],
		image: "ext:虚界/image/card/group_xu_xijin.png",
	});
	game.addGroup("xu_han", "汉", {
		color: [230, 169, 69, 1],
		image: "ext:虚界/image/card/group_xu_han.png",
	});
	registerSihaiguobianPack();
	lib.init.css(lib.assetURL + "extension/虚界", "extension");
	lib.poptip.add({
		id: "rule_xu_heshi",
		name: "合适时机",
		info: "准备阶段，结束阶段，摸牌阶段，出牌阶段开始时，回合开始时，回合结束时，判定时，回复/失去体力后，陷入濒死，增加/减少体力上限后，受到伤害后，失去牌后，使用牌时，出牌阶段限一次",
		type: "rule",
	});
	lib.poptip.add({
		id: "rule_xu_rongzhu",
		name: "熔铸",
		info: "指角色将至少一张牌置入弃牌堆，然后摸一张牌的操作。<br>※与“重铸”类似，执行熔铸操作的角色摸牌，而非资源拥有者摸牌。<br>※“熔铸”操作中不包含“弃置”；角色因“熔铸”而进入弃牌堆的牌不属于“因弃置而失去的牌”。",
		type: "rule",
	});
	const xu_yan_addSkill = lib.element.Player.prototype.addSkill;
	lib.element.Player.prototype.addSkill = function (skill, checkConflict, nobroadcast, addToSkills) {
		if (["jiu", "xu_jiu", "xu_zuijiu"].includes(skill)) {
			const next = game.createEvent("addJiu", false, get.event());
			next.player = this;
			next.setContent("emptyEvent");
		}
		return xu_yan_addSkill.call(this, skill, checkConflict, nobroadcast, addToSkills);
	};
	const xu_yan_removeSkill = lib.element.Player.prototype.removeSkill;
	lib.element.Player.prototype.removeSkill = function (skill) {
		if (["jiu", "xu_jiu", "xu_zuijiu"].includes(skill)) {
			const next = game.createEvent("removeJiu", false, get.event());
			next.player = this;
			next.setContent("emptyEvent");
		}
		return xu_yan_removeSkill.call(this, skill);
	};
	if (lib.element?.Card?.prototype && !window.__xuSelfDestroyWrapped) {
		window.__xuSelfDestroyWrapped = true;
		const orig = lib.element.Card.prototype.selfDestroy;
		lib.element.Card.prototype.selfDestroy = function (event) {
			const was = !!this._selfDestroyed;
			const res = orig.apply(this, arguments);
			if (
				!was &&
				this._selfDestroyed &&
				typeof game?.createEvent === "function" &&
				game.hasPlayer?.(p => p.hasSkill("xu_chuanqing"))
			) {
				const parent = get.event();
				const existing = Array.isArray(parent?.next)
					? parent.next.find(e => e && e.name === "cardDestroyed" && !e.finished)
					: null;
				if (existing) {
					if (!Array.isArray(existing.cards)) existing.cards = existing.card ? [existing.card] : [];
					existing.cards.add(this);
				} else {
					const next = game.createEvent("cardDestroyed", false, parent);
					next.card = this;
					next.cards = [this];
					next.sourceEvent = event;
					next.setContent("emptyEvent");
				}
			}
			return res;
		};
	}

    if (!lib.TGtool) lib.TGtool = {};
    lib.TGtool.phaseControl = phaseControl;
	lib.TGtool.pathUtils = pathUtils;
}
