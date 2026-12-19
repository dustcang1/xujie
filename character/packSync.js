import { lib, get } from "../../../noname.js";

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

function ensureComboPrefix(combo) {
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
}

function getReplaceBaseKey(id) {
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
}

const replaceBuckets = new Map();
let replaceHookInstalled = false;
let replaceFlushed = false;

function getPureCnName(id) {
	if (typeof get.rawName === "function") {
		const raw = get.rawName(id);
		if (raw && raw !== id) return raw;
	}
	const full = lib.translate[id] || "";
	const pref = lib.translate[id + "_prefix"] || "";
	if (pref && full.startsWith(pref)) return full.slice(pref.length);
	return full;
}

function getGroupPureCnName(key, arr) {
	if (lib.translate[key]) return getPureCnName(key);
	for (const member of arr) {
		const cn = getPureCnName(member);
		if (cn) return cn;
	}
	return "";
}

function flushReplaceBuckets(buckets = replaceBuckets) {
	for (const [baseKey, xuNames] of buckets.entries()) {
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
}

/**
 * 同步虚界主包/子武将包的基础功能：
 * 1. 自动前缀翻译与组合前缀着色
 * 2. 默认原画（img）与阵亡语音（dieAudios）映射（保留显式覆盖）
 * 3. 同名武将换将表（lib.characterReplace）统一合并注册
 */
export function syncXujieCharacterPack(packCharacters, packTranslate) {
	if (!packCharacters || typeof packCharacters !== "object") return;
	const localBuckets = new Map();
	for (const name in packCharacters) {
		if (packTranslate && !packTranslate[name + "_prefix"]) {
			const segs = name.split("_");
			const autoParts = [];
			for (let i = 0; i < segs.length - 1; i++) {
				if (prefixTokenMap[segs[i]]) autoParts.push(prefixTokenMap[segs[i]]);
				else break;
			}
			const autoPrefix = autoParts.join("");
			if (autoPrefix && (!packTranslate[name] || packTranslate[name].startsWith(autoPrefix))) {
				packTranslate[name + "_prefix"] = autoPrefix;
			} else if (packTranslate[name.substring(0, 3)]) {
				packTranslate[name + "_prefix"] = packTranslate[name.substring(0, 3)];
			}
		}
		if (packTranslate) ensureComboPrefix(packTranslate[name + "_prefix"]);
		if (!packCharacters[name].img) {
			packCharacters[name].img = lib.assetURL + "extension/虚界/image/character/" + name + ".jpg";
		}
		if (!packCharacters[name].dieAudios) {
			packCharacters[name].dieAudios = ["ext:虚界/audio/die/" + name + ".mp3"];
		}

		const baseKey = getReplaceBaseKey(name);
		if (!replaceBuckets.has(baseKey)) replaceBuckets.set(baseKey, []);
		replaceBuckets.get(baseKey).add(name);
		if (!localBuckets.has(baseKey)) localBuckets.set(baseKey, []);
		localBuckets.get(baseKey).add(name);
	}

	if (replaceFlushed) {
		flushReplaceBuckets(localBuckets);
	} else if (!replaceHookInstalled) {
		replaceHookInstalled = true;
		lib.arenaReady.push(() => {
			replaceFlushed = true;
			flushReplaceBuckets(replaceBuckets);
		});
	}
}
