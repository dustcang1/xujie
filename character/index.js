import { lib, game, ui, get, ai, _status } from "../../../noname.js";
import { config } from "../main/config.js";
import { characterData } from "./characterData.js";
import { characterIntro } from "./characterIntro.js";
import { characterReplace } from "./characterReplace.js";
import { characterSort } from "./characterSort.js";
import { characterSubstitute } from "./characterSubstitute.js";
import { characterTitle } from "./characterTitle.js";
import { perfectPair } from "./perfectPair.js";
import { skill } from "./skill.js";
import { translate } from "./translate.js";
import { dynamicTranslate } from "./dynamicTranslate.js";

let block = {
	name: "mode_extension_虚界",
	connect: true,
	character: { ...characterData }, //武将信息
	characterIntro: { ...characterIntro }, //武将简介
	characterReplace: { ...characterReplace }, //武将切换
	characterSort: { ...characterSort }, //武将分类
	characterTitle: { ...characterTitle }, //武将称号
	characterSubstitute: { ...characterSubstitute }, //转换技切换皮肤
	perfectPair: { ...perfectPair }, //珠联璧合
	skill: { ...skill },
	translate: translate, //翻译信息
	dynamicTranslate: dynamicTranslate, //动态翻译
};

if (lib.device || lib.node) {
	if (!_status.postReconnect.xuje)
		_status.postReconnect.xuje = [
			function (list, info) {
				for (let i in list) {
					lib.character[i] = list[i];
				}
				for (let i in info) if (!lib.translate[i]) lib.translate[i] = info[i];
			},
			{},
			{},
		];
	const prefixTokenMap = {
		xu: "虚",
		xin: "新",
		shen: "神",
		mo: "魔",
		mou: "谋",
		yan: "宴",
		yi: "疑",
		wei: "威",
		han: "汉",
		qun: "群",
		sp: "SP",
	};
	const nonShenPrefixes = new Set(["xu", "xin", "mo", "mou", "yan", "yi", "wei", "han", "qun", "sp"]);
	const prefixTokens = Object.values(prefixTokenMap).sort((a, b) => b.length - a.length);
	const ensureComboPrefix = combo => {
		if (!combo || lib.namePrefix.has(combo)) return;
		const parts = [];
		let rest = combo;
		while (rest.length) {
			const hit = prefixTokens.find(tok => rest.startsWith(tok));
			if (!hit) return;
			parts.push(hit);
			rest = rest.slice(hit.length);
		}
		if (parts.length > 1) {
			lib.namePrefix.set(combo, {
				getSpan(prefix, name) {
					return parts.map(p => get.prefixSpan(p, name)).join("");
				},
			});
		}
	};
	const getReplaceBaseKey = id => {
		const segs = id.split("_");
		let isShen = false;
		let idx = 0;
		while (idx < segs.length - 1) {
			const seg = segs[idx];
			if (seg === "shen") {
				isShen = true;
				idx++;
			} else if (nonShenPrefixes.has(seg)) {
				idx++;
			} else {
				break;
			}
		}
		const body = segs.slice(idx).join("_");
		return isShen ? `shen_${body}` : body;
	};

	const replaceBuckets = new Map();
	for (let name in characterData) {
		if (!translate[name + "_prefix"]) {
			const segs = name.split("_");
			const autoParts = [];
			for (let i = 0; i < segs.length - 1; i++) {
				if (prefixTokenMap[segs[i]]) autoParts.push(prefixTokenMap[segs[i]]);
				else break;
			}
			const autoPrefix = autoParts.join("");
			if (autoPrefix && (!translate[name] || translate[name].startsWith(autoPrefix))) {
				translate[name + "_prefix"] = autoPrefix;
			} else if (translate[name.substring(0, 3)]) {
				translate[name + "_prefix"] = translate[name.substring(0, 3)];
			}
		}
		ensureComboPrefix(translate[name + "_prefix"]);
		characterData[name].img = lib.assetURL + "extension/虚界/image/character/" + name + ".jpg";
		characterData[name].dieAudios = ["ext:虚界/audio/die/" + name + ".mp3"];

		const baseKey = getReplaceBaseKey(name);
		if (!replaceBuckets.has(baseKey)) replaceBuckets.set(baseKey, []);
		replaceBuckets.get(baseKey).push(name);
	}

	// 统一注册同名武将换将表（去重、区分神将、支持官方组/中文真名兜底与扩展内同名组）
	lib.arenaReady.push(() => {
		const getPureCnName = id => {
			if (typeof get.rawName === "function") {
				const raw = get.rawName(id);
				if (raw && raw !== id) return raw;
			}
			const full = lib.translate[id] || "";
			const pref = lib.translate[id + "_prefix"] || "";
			if (pref && full.startsWith(pref)) return full.slice(pref.length);
			return full;
		};
		const getGroupPureCnName = (key, arr) => {
			if (lib.translate[key]) return getPureCnName(key);
			for (const member of arr) {
				const cn = getPureCnName(member);
				if (cn) return cn;
			}
			return "";
		};

		for (const [baseKey, xuNames] of replaceBuckets.entries()) {
			const isShen = baseKey.startsWith("shen_");
			let groupKey = null;
			if (Array.isArray(lib.characterReplace[baseKey])) {
				groupKey = baseKey;
			} else {
				for (const key in lib.characterReplace) {
					const arr = lib.characterReplace[key];
					if (Array.isArray(arr) && arr.includes(baseKey)) {
						groupKey = key;
						break;
					}
				}
			}
			// ID 未命中时，按中文真名（同为神将或同为非神将）兜底匹配官方换将组（如 xu_jiangqin -> jiangqing）
			if (!groupKey) {
				const targetCn = getPureCnName(xuNames[0]);
				if (targetCn) {
					for (const key in lib.characterReplace) {
						const arr = lib.characterReplace[key];
						if (!Array.isArray(arr) || !arr.length) continue;
						if (key.startsWith("shen_") !== isShen) continue;
						if (getGroupPureCnName(key, arr) === targetCn) {
							groupKey = key;
							break;
						}
					}
				}
			}
			if (groupKey) {
				for (const name of xuNames) {
					lib.characterReplace[groupKey].add(name);
				}
			} else if (lib.character[baseKey] || xuNames.length >= 2) {
				const list = [];
				if (lib.character[baseKey]) list.add(baseKey);
				for (const name of xuNames) list.add(name);
				if (list.length >= 2) {
					lib.characterReplace[baseKey] = list;
				}
			}
		}
	});
}
export const character = block;
