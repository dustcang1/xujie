import { lib, game, ui, get, ai, _status } from "../../../noname.js";
import { syncXujieCharacterPack } from "../character/packSync.js";

// 统计本回合进入过弃牌堆的牌（中央区：本回合进入弃牌堆的牌）
function getTurnDiscardCards() {
	const cards = [];
	const seen = new Set();
	game.getGlobalHistory("cardMove", evt => {
		if (evt.name === "cardsDiscard") {
			for (const c of evt.cards || []) {
				if (c && !seen.has(c)) {
					seen.add(c);
					cards.push(c);
				}
			}
		} else if (evt.name === "lose" && evt.position === ui.discardPile) {
			for (const c of evt.cards || []) {
				if (c && !seen.has(c)) {
					seen.add(c);
					cards.push(c);
				}
			}
		}
	});
	return cards;
}

function getYingjieState(player) {
	if (!player.storage.xu_yingjie || typeof player.storage.xu_yingjie !== "object") {
		player.storage.xu_yingjie = {
			phase: 0, // 0: 初始三项；1: 〖命世〗觉醒后填入〖奇策〗〖再起〗〖制衡〗
			active: [true, true, true],
			index: 0,
		};
	}
	return player.storage.xu_yingjie;
}

function getNextActiveIndex(active, fromIdx) {
	for (let step = 1; step <= 3; step++) {
		const idx = (fromIdx + step) % 3;
		if (active[idx]) return idx;
	}
	return -1;
}

function hasShanInCards(cards) {
	const list = Array.isArray(cards) ? cards : Array.isArray(cards?.cards) ? cards.cards : null;
	if (!list) return false;
	return list.some(c => c && get.name(c, false) === "shan");
}

function findYingjieWatch(evt) {
	let cur = evt;
	let guard = 0;
	while (cur && guard++ < 40) {
		if (cur._xu_yingjie_watch) return cur._xu_yingjie_watch;
		cur = cur.getParent?.();
	}
	return null;
}

async function finishYingjieSlot(player, slotIdx, watch) {
	const st = getYingjieState(player);
	const labels = ["①", "②", "③"];
	if (watch?.foundShan && st.active[slotIdx]) {
		st.active[slotIdx] = false;
		game.log(player, "的", "#g〖应劫〗", `流程中出现了【闪】，移除了第${labels[slotIdx]}项`);
	}
	st.index = getNextActiveIndex(st.active, slotIdx);
	player.syncStorage("xu_yingjie");
	player.markSkill("xu_yingjie");
	if (st.index === -1 && player.isIn()) {
		const next = game.createEvent("xuYingjieCleared", true, get.event());
		next.player = player;
		next.setContent("emptyEvent");
		await next;
	}
}

function getCentralShaCards(player) {
	const usedIds = player.storage.xu_yingjie_recasted_turn;
	const recastedSet =
		usedIds && usedIds.turn === game.phaseNumber && Array.isArray(usedIds.ids) ? usedIds.ids : [];
	return getTurnDiscardCards().filter(
		c => c && get.position(c, true) === "d" && get.name(c, false) === "sha" && !recastedSet.includes(c.cardid)
	);
}

function getNormalTrickNames(player) {
	const hand = player.getCards("h");
	if (!hand.length) return [];
	const names = [];
	for (const name of lib.inpile) {
		if (get.type(name) !== "trick") continue;
		const vcard = { name, isCard: true };
		if (player.hasUseTarget(vcard)) {
			names.push(name);
		}
	}
	return names;
}

function hasUsedPhaseSlot(player, key) {
	const rec = player.storage.xu_yingjie_phase_used;
	const phaseEvt = _status.event?.getParent?.("phaseUse", true);
	if (!rec || !phaseEvt || rec.phaseEvt !== phaseEvt) return false;
	return Array.isArray(rec.keys) && rec.keys.includes(key);
}

function markUsedPhaseSlot(player, key) {
	const phaseEvt = _status.event?.getParent?.("phaseUse", true);
	if (!phaseEvt) return;
	if (!player.storage.xu_yingjie_phase_used || player.storage.xu_yingjie_phase_used.phaseEvt !== phaseEvt) {
		player.storage.xu_yingjie_phase_used = { phaseEvt, keys: [] };
	}
	player.storage.xu_yingjie_phase_used.keys.add(key);
}

function getDaxianStats() {
	const all = game.filterPlayer();
	if (!all.length) return { maxHand: 0, maxPlayers: [], candidates: [] };
	const maxHand = Math.max(...all.map(p => p.countCards("h")));
	const maxPlayers = all.filter(p => p.countCards("h") === maxHand);
	const candidates = all.filter(p => p.countCards("h") < maxHand);
	return { maxHand, maxPlayers, candidates };
}

function syncDaxianMark(player) {
	if (!player || !player.isIn()) return;
	if (get.mode() === "identity" && player.identity === "zhu") {
		if (player.marks?.xu_daxian) player.unmarkSkill("xu_daxian");
		return;
	}
	if (!player.marks?.xu_daxian) player.markSkill("xu_daxian");
	if (typeof player.updateMark === "function") player.updateMark("xu_daxian");
}

function getJuhuanCounts(player) {
	const alive = game.filterPlayer();
	const fanAlive = alive.filter(p => p.identity === "fan").length;
	const shanCount = player ? player.countCards("h", c => get.name(c, player) === "shan") : 0;
	const zhongAlive = alive.filter(p => p.identity === "zhong").length;
	const equipCount = alive.reduce((sum, p) => sum + p.countCards("e"), 0);
	return {
		fanAlive,
		shanCount,
		fanCount: fanAlive + shanCount,
		zhongAlive,
		equipCount,
		zhongCount: zhongAlive + equipCount,
	};
}

function syncJuhuanMark(player) {
	if (!player || !player.isIn()) return;
	if (!player.marks?.xu_juhuan) player.markSkill("xu_juhuan");
	if (typeof player.updateMark === "function") player.updateMark("xu_juhuan");
}

async function runZongji(executor) {
	if (!executor || !executor.isIn()) return;
	const zhu = game.zhu || game.findPlayer(p => p.identity === "zhu");
	const anchor = (zhu && zhu.isIn() ? zhu : null) || game.players?.[0];
	if (!anchor) return;

	const others = game.filterPlayer(p => p !== anchor);
	const ordered = [];
	if (others.length <= 1) {
		ordered.push(...others);
	} else {
		const pool = others.slice();
		while (pool.length > 1) {
			const posNum = ordered.length + 2;
			const res = await executor
				.chooseTarget(
					`纵极：请选择第${get.cnNumber(posNum)}个行动的角色（剩余${pool.length}名）`,
					true,
					(card, p, target) => _status.event.zongjiPool.includes(target)
				)
				.set("zongjiPool", pool.slice())
				.set("zongjiZhu", zhu)
				.set("zongjiPos", posNum)
				.set("zongjiTotal", others.length + 1)
				.set("ai", target => {
					const evt = _status.event;
					const p = evt.player;
					const zhuRef = evt.zongjiZhu;
					const attZhu = zhuRef ? get.attitude(p, zhuRef) : 0;
					let score = 0;
					if (target.identity === "zhong") score += attZhu > 0 ? 6 : -4;
					else if (target.identity === "fan") score += attZhu > 0 ? -4 : 6;
					if (target === p && evt.zongjiPos === 2) score += 3;
					if (target.identity === "nei") score -= 3;
					return score + (get.attitude(p, target) > 0 ? 1 : 0);
				})
				.forResult();
			const picked = res?.bool && res.targets?.[0] && pool.includes(res.targets[0]) ? res.targets[0] : pool[0];
			ordered.push(picked);
			pool.remove(picked);
		}
		if (pool.length === 1) ordered.push(pool[0]);

		let cur = anchor.next;
		for (const target of ordered) {
			if (!cur || !target) break;
			if (cur !== target) {
				game.swapSeat(cur, target, false, false);
			}
			cur = target.next;
		}
		game.log(executor, "通过", "#g〖纵极〗", "重新安排了行动次序：", [anchor, ...ordered]);
	}

	const fullOrder = [anchor, ...ordered];
	if (zhu && zhu.isIn()) {
		let pairCount = 0;
		for (let i = 0; i < fullOrder.length; i++) {
			if (fullOrder[i].identity !== "zhong") continue;
			for (let j = i + 1; j < fullOrder.length; j++) {
				if (fullOrder[j].identity === "fan") pairCount++;
			}
		}
		if (pairCount > 0) {
			game.log(zhu, "因", "#g〖纵极〗", `（忠臣在反贼之前共${pairCount}次）摸了${get.cnNumber(pairCount * 2)}张牌`);
			await zhu.draw(pairCount * 2);
		}
	}

	const execIdx = fullOrder.indexOf(executor);
	if (execIdx >= 0 && executor.isIn()) {
		let totalGap = 0;
		for (let i = 0; i < fullOrder.length; i++) {
			const p = fullOrder[i];
			if (p !== executor && p.identity === "nei") {
				totalGap += Math.max(0, Math.abs(execIdx - i) - 1);
			}
		}
		if (totalGap > 0) {
			game.log(executor, "因", "#g〖纵极〗", `（与内奸相隔${totalGap}名角色）摸了${get.cnNumber(totalGap * 2)}张牌`);
			await executor.draw(totalGap * 2);
		}
	}
}

const character = {
	xu_han_caocao: {
		sex: "male",
		group: "xu_han",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_yingjie", "xu_mingshi"],
		names: "曹|操",
		img: "image/character/ol_jsrg_caocao.jpg",
		dieAudios: ["ol_jsrg_caocao"],
	},
	xu_han_liubei: {
		sex: "male",
		group: "xu_han",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_entao", "xu_chidi"],
		names: "刘|备",
		img: "extension/虚界/image/character/xu_han_liubei.jpg",
		dieAudios: ["xia_liubei"],
	},
	xu_han_zhangjiao: {
		sex: "male",
		group: "xu_han",
		hp: 3,
		maxHp: 3,
		hujia: 0,
		skills: ["xu_daxian", "xu_daliang", "xu_dashi"],
		names: "张|角",
		img: "extension/虚界/image/character/xu_han_zhangjiao.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_han_zhangjiao.mp3"],
	},
	xu_han_zhangrang: {
		sex: "male",
		group: "xu_han",
		hp: 3,
		maxHp: 3,
		hujia: 0,
		skills: ["xu_juhuan", "xu_zongji"],
		names: "张|让",
		img: "extension/虚界/image/character/xu_han_zhangrang.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_han_zhangrang.mp3"],
	},
	xu_han_dongzhuo: {
		sex: "male",
		group: "xu_han",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_yijin", "xu_kuibao"],
		names: "董|卓",
		img: "extension/虚界/image/character/xu_han_dongzhuo.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_han_dongzhuo.mp3"],
	},
	xu_qun_yuanshao: {
		sex: "male",
		group: "qun",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_wenba", "xu_weijia", "xu_tuntu"],
		names: "袁|绍",
		isZhugong: true,
		img: "image/character/jsrg_yuanshao.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_qun_yuanshao.mp3"],
	},
	xu_liubiao: {
		sex: "male",
		group: "qun",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_kunning", "xu_yongshu"],
		names: "刘|表",
		img: "extension/虚界/image/character/xu_liubiao.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_liubiao.mp3"],
	},
	xu_liuyan: {
		sex: "male",
		group: "qun",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_yunzhi", "xu_tushe"],
		names: "刘|焉",
		img: "extension/虚界/image/character/xu_liuyan.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_liuyan.mp3"],
	},
	xu_liuyu: {
		sex: "male",
		group: "qun",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_dangyi", "xu_kuizhi"],
		names: "刘|虞",
		img: "extension/虚界/image/character/xu_liuyu.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_liuyu.mp3"],
	},
	xu_han_fuwan: {
		sex: "male",
		group: "xu_han",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_gushi", "xu_xuanzha"],
		names: "伏|完",
		img: "extension/虚界/image/character/xu_han_fuwan.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_han_fuwan.mp3"],
	},
	xu_gongsunzan: {
		sex: "male",
		group: "qun",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_qunqu", "xu_zhenxiang", "xu_yicong"],
		names: "公孙|瓒",
		img: "extension/虚界/image/character/xu_gongsunzan.jpg",
		dieAudios: ["ext:虚界/audio/die/xu_gongsunzan.mp3"],
	},
	xu_qun_zhugeliang: {
		sex: "male",
		group: "qun",
		hp: 3,
		maxHp: 3,
		hujia: 0,
		skills: ["xu_dangpo", "xu_ruwo", "xu_weiwo"],
		names: "诸葛|亮",
	},
	xu_yuanshu: {
		sex: "male",
		group: "qun",
		hp: 4,
		maxHp: 4,
		hujia: 0,
		skills: ["xu_xiaotun", "xu_caiding"],
		names: "袁|术",
	},
};

const characterSort = {
	xu_sihaiguobian: {
		xu_groupxu_han: ["xu_han_caocao", "xu_han_liubei", "xu_han_zhangjiao", "xu_han_zhangrang", "xu_han_dongzhuo", "xu_han_fuwan"],
		xu_groupqun: ["xu_qun_yuanshao", "xu_liubiao", "xu_liuyan", "xu_liuyu", "xu_gongsunzan", "xu_qun_zhugeliang", "xu_yuanshu"],
	},
};

const characterTitle = {
	xu_han_caocao: "英龙纩天",
	xu_han_liubei: "枭雄所志",
	xu_han_zhangjiao: "予国为烬",
	xu_han_zhangrang: "阿天父",
	xu_han_dongzhuo: "惊藏魔魁",
	xu_qun_yuanshao: "钓龟龙者",
	xu_liubiao: "静待霸下",
	xu_liuyan: "白帝之变",
	xu_liuyu: "炎土归宫",
	xu_han_fuwan: "滔天一粟",
	xu_gongsunzan: "剑疆长系",
	xu_qun_zhugeliang: "云上真龙",
	xu_yuanshu: "代汉者一",
};

const characterIntro = {
	xu_han_caocao: "设计：廷玉<br>“圆月身疮照不尽，沧海伏波魏武帝。”",
	xu_han_liubei: "设计：廷玉<br>“万世国足堪骋志，心疆西肇着昭烈。”",
	xu_han_zhangjiao: "设计：廷玉<br>“伪汉不以黎民为黎民，自当受天诛之天诛！”",
	xu_han_zhangrang: "设计：廷玉<br>“张让，赵忠垢乱天常，国所不容，请立杀之！”",
	xu_han_dongzhuo: "设计：廷玉<br>“何大将军命仲颖星夜来援，何故拒于城下？”",
	xu_qun_yuanshao: "设计：廷玉<br>“可惜天下英雄不过蛇鼠，引颈待戮而已！”",
	xu_liubiao: "设计：廷玉<br>“刘景升英雄一时，疲老如此，已不堪用。”",
	xu_liuyan: "设计：廷玉<br>“王者之所以王也，必有龙虎大作。”",
	xu_liuyu: "设计：廷玉<br>“如今天下引领，以公为归，公可以为天子也！”",
	xu_han_fuwan: "设计：廷玉<br>“曹阿瞒，荼毒内宫，杀戮群臣，还敢自称汉臣吗！”",
	xu_gongsunzan: "设计：廷玉<br>“虽虞，绍威雄一时，然数英雄，未必无我！”",
	xu_qun_zhugeliang: "设计：廷玉<br>“诸葛亮多智至极，虽周公旦，管仲乐毅亦不能比也。”",
	xu_yuanshu: "设计：廷玉<br>“袁公路枭雄，其纵横两淮，吞吐徐扬，不可轻也！”",
};

const dynamicTranslate = {
	xu_yingjie(player) {
		const st = player?.storage?.xu_yingjie || { phase: 0, active: [true, true, true], index: 0 };
		const items =
			st.phase === 1
				? [
						"① 〖奇策〗（出牌阶段限一次，将所有手牌当任意一张普通锦囊牌使用）",
						"② 〖再起〗（结束阶段，令至多X名角色选摸一张牌或令你回复1点体力，X为本回合进入弃牌堆的红色牌数）",
						"③ 〖制衡〗（出牌阶段限一次，弃置任意张牌并摸等量张牌，若弃置所有手牌则多摸一张）",
					]
				: [
						"① 使用【杀】后，视为使用一张【火攻】",
						"② 弃牌后，视为使用一张明牌【洞烛先机】",
						"③ 出牌阶段，重铸中央区的【杀】",
					];
		const formatted = items
			.map((text, idx) => {
				if (!st.active[idx]) {
					return `<span style="text-decoration:line-through;opacity:0.5;">${text}</span>`;
				}
				if (st.index === idx) {
					return `<span class="bluetext">${text}</span>`;
				}
				return text;
			})
			.join("；");
		return `转换技，你可以：${formatted}。上述流程出现【闪】后，你移除该项。`;
	},
};

const skill = {
	xu_yingjie: {
		audio: "oldingxi",
		enable: "phaseUse",
		mark: true,
		marktext: "劫",
		intro: {
			name: "应劫",
			markcount(storage, player) {
				const st = getYingjieState(player);
				if (st.index < 0) return "空";
				return ["①", "②", "③"][st.index] || "①";
			},
			content(storage, player) {
				const st = getYingjieState(player);
				const modeLabel = st.phase === 1 ? "〖命世〗觉醒态" : "初始态";
				const names =
					st.phase === 1
						? ["①〖奇策〗", "②〖再起〗", "③〖制衡〗"]
						: ["① 使用【杀】后视为使用【火攻】", "② 弃牌后视为使用明牌【洞烛先机】", "③ 重铸中央区的【杀】"];
				const rows = names.map((label, idx) => {
					if (!st.active[idx]) return `<span style="text-decoration:line-through;opacity:0.5;">${label}（已移除）</span>`;
					if (st.index === idx) return `<span class="bluetext">${label}（当前）</span>`;
					return label;
				});
				return `${modeLabel}<br>${rows.join("<br>")}`;
			},
		},
		init(player) {
			getYingjieState(player);
			player.syncStorage("xu_yingjie");
			player.markSkill("xu_yingjie");
		},
		onremove(player) {
			delete player.storage.xu_yingjie;
			delete player.storage.xu_yingjie_recasted_turn;
			delete player.storage.xu_yingjie_phase_used;
			player.unmarkSkill("xu_yingjie");
		},
		filter(event, player) {
			const st = getYingjieState(player);
			if (st.index < 0 || !st.active[st.index]) return false;
			if (st.phase === 0 && st.index === 2) {
				return getCentralShaCards(player).length > 0;
			}
			if (st.phase === 1 && st.index === 0) {
				if (hasUsedPhaseSlot(player, "qice")) return false;
				return player.countCards("h") > 0 && getNormalTrickNames(player).length > 0;
			}
			if (st.phase === 1 && st.index === 2) {
				if (hasUsedPhaseSlot(player, "zhiheng")) return false;
				return player.countDiscardableCards(player, "he") > 0;
			}
			return false;
		},
		async content(event, trigger, player) {
			const st = getYingjieState(player);
			const slotIdx = st.index;
			const watch = { playerid: player.playerid, foundShan: false };
			event._xu_yingjie_watch = watch;

			// 初始③：出牌阶段，重铸中央区的【杀】
			if (st.phase === 0 && slotIdx === 2) {
				const shas = getCentralShaCards(player);
				if (!shas.length) return;
				let chosen = shas[0];
				if (shas.length > 1) {
					const res = await player
						.chooseCardButton(shas, 1, true, "应劫③：选择中央区的一张【杀】重铸")
						.set("ai", button => get.value(button.link))
						.forResult();
					if (res?.bool && res.links?.length) {
						chosen = res.links[0];
					}
				}
				if (!player.storage.xu_yingjie_recasted_turn || player.storage.xu_yingjie_recasted_turn.turn !== game.phaseNumber) {
					player.storage.xu_yingjie_recasted_turn = { turn: game.phaseNumber, ids: [] };
				}
				player.storage.xu_yingjie_recasted_turn.ids.add(chosen.cardid);
				game.log(player, "重铸了中央区的", chosen);
				const drawRes = await player.draw(1).forResult();
				if (hasShanInCards(drawRes)) {
					watch.foundShan = true;
				}
				await finishYingjieSlot(player, 2, watch);
				return;
			}

			// 觉醒①：标〖奇策〗（将所有手牌当任意普通锦囊牌使用）
			if (st.phase === 1 && slotIdx === 0) {
				const hand = player.getCards("h");
				const tricks = getNormalTrickNames(player);
				if (!hand.length || !tricks.length) return;
				const list = tricks.map(name => ["trick", "", name]);
				const btnRes = await player
					.chooseButton(["应劫①·奇策：选择要视为使用的普通锦囊牌", [list, "vcard"]])
					.set("ai", button => {
						const p = _status.event.player;
						return p.getUseValue({ name: button.link[2], isCard: true });
					})
					.forResult();
				if (!btnRes?.bool || !btnRes.links?.length) return;
				const trickName = btnRes.links[0][2];
				const vcard = { name: trickName, isCard: true };
				const useRes = await player.chooseUseTarget(vcard, hand, false).forResult();
				if (!useRes?.bool) return;
				markUsedPhaseSlot(player, "qice");
				if (hasShanInCards(hand)) {
					watch.foundShan = true;
				}
				await finishYingjieSlot(player, 0, watch);
				return;
			}

			// 觉醒③：界〖制衡〗（弃置任意张牌并摸等量张牌，弃光手牌多摸一张）
			if (st.phase === 1 && slotIdx === 2) {
				const maxDiscard = player.countDiscardableCards(player, "he");
				if (maxDiscard <= 0) return;
				const disRes = await player
					.chooseCard("he", [1, Infinity], false, "应劫③·制衡：弃置任意张牌并摸等量张牌（弃置所有手牌则多摸一张）")
					.set("filterCard", lib.filter.cardDiscardable)
					.set("ai", card => {
						const p = _status.event.player;
						return 7 - get.value(card, p);
					})
					.forResult();
				if (!disRes?.bool || !disRes.cards?.length) return;
				markUsedPhaseSlot(player, "zhiheng");
				const cards = disRes.cards.slice();
				if (hasShanInCards(cards)) {
					watch.foundShan = true;
				}
				const handCountBefore = player.countCards("h");
				const discardedHandCount = cards.filter(c => get.position(c) === "h").length;
				const extra = handCountBefore > 0 && discardedHandCount >= handCountBefore ? 1 : 0;
				await player.discard(cards);
				const drawRes = await player.draw(cards.length + extra).forResult();
				if (hasShanInCards(drawRes)) {
					watch.foundShan = true;
				}
				await finishYingjieSlot(player, 2, watch);
			}
		},
		group: ["xu_yingjie_sha", "xu_yingjie_discard", "xu_yingjie_zaiqi", "xu_yingjie_mingpai", "xu_yingjie_shan_watch"],
		subSkill: {
			// 初始①：使用【杀】后，视为使用一张【火攻】
			sha: {
				audio: "oldingxi",
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					const st = getYingjieState(player);
					if (st.phase !== 0 || st.index !== 0 || !st.active[0]) return false;
					if (event.card?.name !== "sha") return false;
					return player.hasUseTarget({ name: "huogong", isCard: true });
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseTarget("应劫①：是否视为使用一张【火攻】？", (card, player, target) => {
							return player.canUse({ name: "huogong", isCard: true }, target);
						})
						.set("ai", target => {
							const p = _status.event.player;
							return get.effect(target, { name: "huogong", isCard: true }, p, p);
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const target = event.targets?.[0];
					if (!target || !target.isIn()) return;
					const watch = { playerid: player.playerid, foundShan: false };
					event._xu_yingjie_watch = watch;
					await player.useCard({ name: "huogong", isCard: true }, target, false);
					await finishYingjieSlot(player, 0, watch);
				},
				sub: true,
				sourceSkill: "xu_yingjie",
			},
			// 初始②：弃牌后，视为使用一张明牌【洞烛先机】
			discard: {
				audio: "olnengchen",
				trigger: {
					player: "loseAfter",
					global: "loseAsyncAfter",
				},
				filter(event, player, triggername) {
					if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
					const st = getYingjieState(player);
					if (st.phase !== 0 || st.index !== 1 || !st.active[1]) return false;
					if (event.type !== "discard") return false;
					const l = event.getl?.(player);
					if (!l || !(l.cards2?.length > 0)) return false;
					return player.canUse({ name: "dongzhuxianji", isCard: true }, player, false);
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseBool("应劫②：是否视为使用一张明牌【洞烛先机】？")
						.set("ai", () => true)
						.forResult();
				},
				async content(event, trigger, player) {
					const watch = { playerid: player.playerid, foundShan: false };
					event._xu_yingjie_watch = watch;
					const vcard = {
						name: "dongzhuxianji",
						isCard: true,
						storage: {
							xu_yingjie_mingpai: true,
						},
					};
					await player.useCard(vcard, player, false);
					await finishYingjieSlot(player, 1, watch);
				},
				sub: true,
				sourceSkill: "xu_yingjie",
			},
			// 觉醒②：界〖再起〗（结束阶段）
			zaiqi: {
				audio: "olnengchen",
				trigger: {
					player: "phaseJieshuBegin",
				},
				filter(event, player) {
					const st = getYingjieState(player);
					if (st.phase !== 1 || st.index !== 1 || !st.active[1]) return false;
					const redCount = getTurnDiscardCards().filter(c => get.color(c) === "red").length;
					return redCount > 0;
				},
				async cost(event, trigger, player) {
					const redCount = getTurnDiscardCards().filter(c => get.color(c) === "red").length;
					if (redCount <= 0) return;
					event.result = await player
						.chooseTarget([1, redCount], `应劫②·再起：令至多${get.cnNumber(redCount)}名角色选择摸一张牌或令你回复1点体力`)
						.set("ai", target => {
							const p = _status.event.player;
							return get.attitude(p, target);
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const watch = { playerid: player.playerid, foundShan: false };
					event._xu_yingjie_watch = watch;
					const targets = (event.targets || []).slice().sortBySeat();
					player.line(targets, "fire");
					for (const target of targets) {
						if (!target.isIn()) continue;
						let idx = 0;
						if (player.isDamaged()) {
							const choiceRes = await target
								.chooseControl()
								.set("choiceList", ["摸一张牌", `令${get.translation(player)}回复1点体力`])
								.set("targetPlayer", player)
								.set("ai", () => {
									const evt = _status.event;
									const p = evt.player;
									const tp = evt.targetPlayer;
									if (get.attitude(p, tp) > 0 && tp.hp <= 2) return 1;
									return 0;
								})
								.forResult();
							idx = choiceRes?.index ?? 0;
						}
						if (idx === 1 && player.isDamaged()) {
							await player.recover(1);
						} else {
							const drawRes = await target.draw(1).forResult();
							if (hasShanInCards(drawRes)) {
								watch.foundShan = true;
							}
						}
					}
					await finishYingjieSlot(player, 1, watch);
				},
				sub: true,
				sourceSkill: "xu_yingjie",
			},
			// 明牌【洞烛先机】监听：卜算2与摸2张全部明置展示
			mingpai: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				firstDo: true,
				trigger: {
					player: ["chooseToGuanxingBegin", "drawAfter"],
				},
				filter(event, player) {
					const useEvt = event.getParent("useCard", true);
					return Boolean(useEvt && useEvt.card?.storage?.xu_yingjie_mingpai);
				},
				async content(event, trigger, player) {
					const watch = findYingjieWatch(trigger);
					if (event.triggername === "chooseToGuanxingBegin") {
						const cards = trigger.cards || [];
						if (cards.length) {
							await player.showCards(cards, `${get.translation(player)}发动〖应劫〗（明牌洞烛先机·卜算）`);
							if (watch && hasShanInCards(cards)) watch.foundShan = true;
						}
					} else if (event.triggername === "drawAfter") {
						const cards = Array.isArray(trigger.result)
							? trigger.result
							: Array.isArray(trigger.result?.cards)
								? trigger.result.cards
								: [];
						if (cards.length) {
							await player.showCards(cards, `${get.translation(player)}发动〖应劫〗（明牌洞烛先机·摸牌）`);
							if (watch && hasShanInCards(cards)) watch.foundShan = true;
						}
					}
				},
				sub: true,
				sourceSkill: "xu_yingjie",
			},
			// 统一流程内【闪】探测器
			shan_watch: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				firstDo: true,
				trigger: {
					global: ["showCardsAfter", "loseAfter", "loseAsyncAfter", "gainAfter", "useCard", "respond"],
				},
				filter(event, player) {
					const watch = findYingjieWatch(event);
					if (!watch || watch.playerid !== player.playerid || watch.foundShan) return false;
					if (event.card && get.name(event.card, false) === "shan") return true;
					if (hasShanInCards(event.cards)) return true;
					if (hasShanInCards(event.cards2)) return true;
					return false;
				},
				async content(event, trigger, player) {
					const watch = findYingjieWatch(trigger);
					if (watch) watch.foundShan = true;
				},
				sub: true,
				sourceSkill: "xu_yingjie",
			},
		},
		ai: {
			order(item, player) {
				const st = getYingjieState(player);
				if (st.phase === 0 && st.index === 2) return 8;
				if (st.phase === 1 && st.index === 2) return 9;
				return 4;
			},
			result: {
				player(player) {
					const st = getYingjieState(player);
					if (st.phase === 0 && st.index === 2) return 2;
					if (st.phase === 1 && st.index === 2) return 2;
					if (st.phase === 1 && st.index === 0) {
						const handCount = player.countCards("h");
						if (handCount <= 2) return 2;
						const tricks = getNormalTrickNames(player);
						let best = 0;
						for (const name of tricks) {
							const v = player.getUseValue({ name, isCard: true });
							if (v > best) best = v;
						}
						return best >= handCount * 2.2 ? 1.5 : 0;
					}
					return 0;
				},
			},
			threaten: 1.8,
		},
	},
	xu_mingshi: {
		audio: "olhuojie",
		derivation: ["qice", "zaiqi", "zhiheng"],
		juexingji: true,
		skillAnimation: true,
		animationColor: "fire",
		forced: true,
		locked: false,
		trigger: {
			player: "xuYingjieClearedAfter",
		},
		filter(event, player) {
			if (player.storage.xu_mingshi) return false;
			if (!player.hasSkill("xu_yingjie")) return false;
			const st = getYingjieState(player);
			return st.phase === 0 && st.index === -1;
		},
		async content(event, trigger, player) {
			player.awakenSkill("xu_mingshi");
			player.storage.xu_mingshi = true;
			player.storage.xu_yingjie = {
				phase: 1,
				active: [true, true, true],
				index: 0,
			};
			player.syncStorage("xu_yingjie");
			player.markSkill("xu_yingjie");
			game.log(player, "发动", "#g〖命世〗", "，将〖奇策〗、〖再起〗、〖制衡〗依次填入〖应劫〗");
		},
		ai: {
			threaten: 1.5,
		},
	},

	// ==================== 汉刘备：恩韬 / 赤帝 ====================
	xu_entao: {
		audio: "twshenyi",
		enable: "phaseUse",
		position: "h",
		selectCard: 1,
		filterCard: true,
		selectTarget: 1,
		filterTarget(card, player, target) {
			return target !== player && target.countCards("h") < player.countCards("h");
		},
		discard: false,
		lose: false,
		delay: false,
		getUsableBasicForPlayer(player, filterFn) {
			const list = [];
			const seen = new Set();
			for (const name of lib.inpile) {
				if (get.type(name) !== "basic") continue;
				const variants =
					name === "sha"
						? [
								{ name: "sha", nature: "" },
								{ name: "sha", nature: "fire" },
								{ name: "sha", nature: "thunder" },
							]
						: [{ name, nature: "" }];
				for (const v of variants) {
					const key = `${v.name}_${v.nature}`;
					if (seen.has(key)) continue;
					const vcard = v.nature ? { name: v.name, nature: v.nature, isCard: true } : { name: v.name, isCard: true };
					const ok =
						typeof filterFn === "function"
							? filterFn(vcard)
							: player.hasUseTarget(vcard, true, true) &&
								(!player.isPhaseUsing() || player.getCardUsable(vcard) > 0);
					if (ok) {
						seen.add(key);
						list.push(["基本", "", v.name, v.nature || void 0]);
					}
				}
			}
			return list;
		},
		filter(event, player) {
			const myHand = player.countCards("h");
			if (!myHand) return false;
			if (!game.hasPlayer(t => t !== player && t.countCards("h") < myHand)) return false;
			return get.info("xu_entao").getUsableBasicForPlayer(player).length > 0;
		},
		async content(event, trigger, player) {
			const receiver = event.target;
			const cards = event.cards ? event.cards.slice() : [];
			if (!receiver || !receiver.isIn() || !cards.length) return;
			// 严格按描述顺序：1. 先将手牌交给手牌数小于你的目标角色
			await player.give(cards, receiver);
			if (!player.isIn()) return;
			// 2. 再选择一种当前可使用的基本牌视为使用
			const basicList = get.info("xu_entao").getUsableBasicForPlayer(player);
			if (!basicList.length) return;
			const btnRes = await player
				.chooseButton(["恩韬：选择要视为使用的基本牌", [basicList, "vcard"]], true)
				.set("ai", button => {
					const p = _status.event.player;
					const name = button.link[2];
					const nature = button.link[3];
					const vcard = nature ? { name, nature, isCard: true } : { name, isCard: true };
					return p.getUseValue(vcard);
				})
				.forResult();
			if (!btnRes?.bool || !btnRes.links?.length) return;
			const chosenName = btnRes.links[0][2];
			const chosenNature = btnRes.links[0][3];
			const vcard = {
				name: chosenName,
				nature: chosenNature || void 0,
				isCard: true,
				storage: {
					xu_entao_receiver: receiver.playerid,
					xu_entao_owner: player.playerid,
				},
			};
			await player.chooseUseTarget(vcard, true).set("addCount", true);
		},
		group: ["xu_entao_respond", "xu_entao_reply"],
		subSkill: {
			// 回合外/响应使用基本牌（如【闪】、【桃】、【酒】）：同样先选人给牌再视为使用
			respond: {
				audio: "twshenyi",
				enable: "chooseToUse",
				filter(event, player) {
					if (event.getParent()?.name === "phaseUse") return false;
					const myHand = player.countCards("h");
					if (!myHand) return false;
					if (!game.hasPlayer(t => t !== player && t.countCards("h") < myHand)) return false;
					return (
						get.info("xu_entao").getUsableBasicForPlayer(player, vcard => event.filterCard(vcard, player, event)).length > 0
					);
				},
				chooseButton: {
					dialog(event, player) {
						const list = get
							.info("xu_entao")
							.getUsableBasicForPlayer(player, vcard => event.filterCard(vcard, player, event));
						return ui.create.dialog("恩韬：选择要响应视为使用的基本牌", [list, "vcard"]);
					},
					check(button) {
						const p = _status.event.player;
						const name = button.link[2];
						const nature = button.link[3];
						const vcard = nature ? { name, nature, isCard: true } : { name, isCard: true };
						return p.getUseValue(vcard);
					},
					backup(links, player) {
						return {
							audio: "twshenyi",
							filterCard: true,
							position: "h",
							selectCard: 1,
							popname: true,
							viewAs: {
								name: links[0][2],
								nature: links[0][3],
								isCard: true,
							},
							async precontent(event, trigger, player) {
								const cards = event.result.cards ? event.result.cards.slice() : [];
								if (!cards.length) {
									event.finish();
									return;
								}
								const myHand = player.countCards("h");
								const res = await player
									.chooseTarget(
										"恩韬：选择一名手牌数小于你的其他角色，将所选手牌交给他",
										(card, player, target) => target !== player && target.countCards("h") < _status.event.myHandCount,
										true
									)
									.set("myHandCount", myHand)
									.set("ai", target => {
										const p = _status.event.player;
										return get.attitude(p, target) + 1;
									})
									.forResult();
								if (!res?.bool || !res.targets?.length) {
									event.finish();
									return;
								}
								const receiver = res.targets[0];
								event.result.cards = [];
								await player.give(cards, receiver);
								event.result.card = Object.assign({}, event.result.card, {
									storage: {
										xu_entao_receiver: receiver.playerid,
										xu_entao_owner: player.playerid,
									},
								});
							},
							ai1(card) {
								return 6 - get.value(card);
							},
						};
					},
					prompt(links) {
						const name = links[0][2];
						const nature = links[0][3];
						return `恩韬：选择一张手牌交给手牌数小于你的角色，视为使用【${nature ? get.translation(nature) : ""}${get.translation(name)}】`;
					},
				},
				sub: true,
				sourceSkill: "xu_entao",
			},
			reply: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					const recId = event.card?.storage?.xu_entao_receiver;
					if (!recId || event.card?.storage?.xu_entao_owner !== player.playerid) return false;
					const receiver = game.findPlayer(p => p.playerid === recId);
					return Boolean(receiver && receiver.isIn() && receiver.countCards("he") > 0 && player.isIn());
				},
				async content(event, trigger, player) {
					const recId = trigger.card?.storage?.xu_entao_receiver;
					const receiver = game.findPlayer(p => p.playerid === recId);
					if (!receiver || !receiver.isIn() || !receiver.countCards("he") || !player.isIn()) return;

					const basicListBefore = get.info("xu_entao").getUsableBasicForPlayer(player);
					if (!basicListBefore.length) return;

					const giveRes = await receiver
						.chooseCard("he", `恩韬：是否交给${get.translation(player)}一张牌，替其视为使用一张基本牌？`)
						.set("ownerPlayer", player)
						.set("ai", card => {
							const evt = _status.event;
							const p = evt.player;
							const owner = evt.ownerPlayer;
							if (get.attitude(p, owner) <= 0) return 0;
							return 6 - get.value(card, p);
						})
						.forResult();
					if (!giveRes?.bool || !giveRes.cards?.length) return;

					await receiver.give(giveRes.cards, player);
					if (!player.isIn() || !receiver.isIn()) return;

					const basicList = get.info("xu_entao").getUsableBasicForPlayer(player);
					if (!basicList.length) return;

					const btnRes = await receiver
						.chooseButton([`恩韬：选择替${get.translation(player)}视为使用的基本牌`, [basicList, "vcard"]], true)
						.set("ownerPlayer", player)
						.set("ai", button => {
							const evt = _status.event;
							const owner = evt.ownerPlayer;
							const name = button.link[2];
							const nature = button.link[3];
							const vcard = nature ? { name, nature, isCard: true } : { name, isCard: true };
							return owner.getUseValue(vcard);
						})
						.forResult();
					if (!btnRes?.bool || !btnRes.links?.length) return;

					const chosenName = btnRes.links[0][2];
					const chosenNature = btnRes.links[0][3];
					const vcard = chosenNature
						? { name: chosenName, nature: chosenNature, isCard: true }
						: { name: chosenName, isCard: true };

					if (player.isPhaseUsing() && player.getCardUsable(vcard) <= 0) return;
					const cardInfo = get.info(vcard);
					if (cardInfo?.selectTarget === -1) {
						const autoTargets = game.filterPlayer(t => player.canUse(vcard, t, true, true));
						if (autoTargets.length) {
							await player.useCard(vcard, autoTargets, true);
						}
						return;
					}
					const tgtRes = await receiver
						.chooseTarget(
							`恩韬：为${get.translation(player)}的【${chosenNature ? get.translation(chosenNature) : ""}${get.translation(chosenName)}】选择目标`,
							(card, p, target) => _status.event.ownerPlayer.canUse(_status.event.vcardRef, target, true, true),
							true
						)
						.set("ownerPlayer", player)
						.set("vcardRef", vcard)
						.set("ai", target => {
							const evt = _status.event;
							return get.effect(target, evt.vcardRef, evt.ownerPlayer, evt.player);
						})
						.forResult();
					if (tgtRes?.bool && tgtRes.targets?.length) {
						await player.useCard(vcard, tgtRes.targets, true);
					}
				},
				sub: true,
				sourceSkill: "xu_entao",
			},
		},
		ai: {
			order: 6,
			result: {
				target(player, target) {
					const usedCount = player.getStat()?.skill?.xu_entao || 0;
					if (usedCount >= 3) return 0;
					return get.attitude(player, target) > 0 ? 1.5 : 0;
				},
			},
			respondSha: true,
			respondShan: true,
			save: true,
			skillTagFilter(player, tag) {
				const myHand = player.countCards("h");
				if (!myHand) return false;
				return game.hasPlayer(t => t !== player && t.countCards("h") < myHand);
			},
			threaten: 1.7,
		},
	},
	xu_chidi: {
		audio: "twxinghan",
		limited: true,
		skillAnimation: true,
		animationColor: "fire",
		marktext: "赤",
		intro: { name: "赤帝（火【杀】）", markcount: "expansion", content: "expansion" },
		trigger: { player: "dying", global: "dieAfter" },
		filter(event, player, triggername) {
			if (player.storage.xu_chidi) return false;
			if (triggername === "dying") return true;
			if (triggername === "dieAfter") return event.source === player && event.player?.identity === "fan";
			return false;
		},
		async cost(event, trigger, player) {
			event.result = await player.chooseBool("赤帝：是否发动限定技，回复所有体力并将每点体力更换为一张火【杀】？").set("ai", () => { const p = _status.event.player; return p.hp <= 1 || p.isDamaged(); }).forResult();
		},
		async content(event, trigger, player) {
			player.awakenSkill("xu_chidi");
			player.storage.xu_chidi = true;
			player._xu_chidi_syncing = true;
			try {
				if (player.isDamaged()) await player.recover(player.maxHp - player.hp);
				const count = Math.max(0, player.hp);
				if (count > 0) {
					const suits = ["heart", "diamond"]; const cards = []; const rnd = get.event();
					for (let i = 0; i < count; i++) { const suit = suits[Math.floor(rnd.getRand(`chidi_init_s_${i}`) * suits.length)]; const num = 1 + Math.floor(rnd.getRand(`chidi_init_n_${i}`) * 13); const c = game.createCard2("sha", suit, num, "fire"); c._xu_chidi_owner = player.playerid; cards.push(c); }
					const next = player.addToExpansion(cards, "giveAuto"); next.gaintag.add("xu_chidi"); await next;
				}
				player.storage.xu_chidi_active = true; player.syncStorage("xu_chidi_active");
				player.addSkill("xu_chidi_use"); player.addSkill("xu_chidi_sync");
				player.markSkill("xu_chidi"); if (typeof player.updateMark === "function") player.updateMark("xu_chidi");
			} finally { delete player._xu_chidi_syncing; }
		},
		onremove(player) { delete player.storage.xu_chidi_active; player.syncStorage("xu_chidi_active"); player.removeSkill("xu_chidi_use"); player.removeSkill("xu_chidi_sync"); player.unmarkSkill("xu_chidi"); },
		ai: { threaten: 1.8 },
	},
	xu_chidi_use: {
		audio: "twxinghan",
		charlotte: true,
		enable: ["chooseToUse", "chooseToRespond"],
		hiddenCard(player, name) {
			if (name !== "sha") return false;
			return player.getExpansions("xu_chidi").some(c => get.name(c, false) === "sha");
		},
		filter(event, player) {
			const cards = player.getExpansions("xu_chidi");
			if (!cards.length) return false;
			return cards.some(c => event.filterCard(c, player, event));
		},
		chooseButton: {
			dialog(event, player) { return ui.create.dialog("赤帝：选择一张火【杀】", player.getExpansions("xu_chidi"), "hidden"); },
			filter(button, player) { const evt = _status.event.getParent(); return Boolean(evt?.filterCard && evt.filterCard(button.link, player, evt)); },
			check(button) { const evt = _status.event.getParent(); return evt?.name === "chooseToRespond" ? 1 : get.player().getUseValue(button.link); },
			backup(links) { return { audio: "twxinghan", filterCard(card) { return card === lib.skill.xu_chidi_use_backup?.card; }, selectCard: -1, viewAs: links[0], card: links[0], position: "x" }; },
			prompt(links) { const evt = _status.event; return evt?.name === "chooseToRespond" ? `赤帝：请点击确认打出${get.translation(links[0])}` : `赤帝：请选择${get.translation(links[0])}的目标`; },
		},
		ai: {
			respondSha: true,
			skillTagFilter(player, tag) { return tag === "respondSha" && player.getExpansions("xu_chidi").some(c => get.name(c, false) === "sha"); },
			order: 4, useful: 3, value: 3,
		},
	},
	xu_chidi_sync: {
		charlotte: true, forced: true, silent: true, popup: false,
		trigger: {
			player: ["loseAfter", "changeHp", "loseMaxHpAfter"],
			global: "loseAsyncAfter",
		},
		filter(event, player, triggername) {
			if (!player.storage.xu_chidi_active || player._xu_chidi_syncing) return false;
			if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
			if (triggername === "changeHp") return typeof event.num === "number" && event.num !== 0;
			if (triggername === "loseMaxHpAfter") return Math.max(0, player.hp) !== player.countExpansions("xu_chidi");
			const l = event.getl?.(player);
			if (!l || !Array.isArray(l.xs) || !l.xs.length) return false;
			return l.xs.some(c => c && c._xu_chidi_owner === player.playerid);
		},
		async content(event, trigger, player) {
			player._xu_chidi_syncing = true;
			try {
				if (event.triggername === "loseAfter" || event.triggername === "loseAsyncAfter") {
					const l = trigger.getl?.(player);
					const lostChidi = (l?.xs || []).filter(c => c && c._xu_chidi_owner === player.playerid);
					for (const c of lostChidi) delete c._xu_chidi_owner;
					const diff = Math.max(0, player.hp) - player.countExpansions("xu_chidi");
					const toLose = Math.min(lostChidi.length, diff);
					if (toLose > 0 && player.isIn()) await player.loseHp(toLose);
				}
				// 统一 1:1 核对（兜底嵌套濒死回桃或减上限等导致的状态偏差）
				let guard = 0;
				while (player.isIn() && guard++ < 8) {
					const targetCount = Math.max(0, player.hp);
					const curCards = player.getExpansions("xu_chidi");
					if (curCards.length === targetCount) break;
					if (curCards.length > targetCount) {
						const toRemove = curCards.slice(0, curCards.length - targetCount);
						for (const c of toRemove) delete c._xu_chidi_owner;
						await player.lose(toRemove, ui.special).set("getlx", false);
						for (const c of toRemove) { if (typeof c.selfDestroy === "function") c.selfDestroy(event); else { c.fix(); c.delete(); } }
					} else {
						const addCount = targetCount - curCards.length;
						const suits = ["heart", "diamond"]; const cards = []; const rnd = get.event();
						for (let i = 0; i < addCount; i++) { const suit = suits[Math.floor(rnd.getRand(`chidi_add_s_${player.phaseNumber}_${guard}_${curCards.length}_${i}`) * suits.length)]; const num = 1 + Math.floor(rnd.getRand(`chidi_add_n_${player.phaseNumber}_${guard}_${curCards.length}_${i}`) * 13); const c = game.createCard2("sha", suit, num, "fire"); c._xu_chidi_owner = player.playerid; cards.push(c); }
						const next = player.addToExpansion(cards, "giveAuto"); next.gaintag.add("xu_chidi"); await next;
					}
				}
				if (player.isIn()) { player.markSkill("xu_chidi"); if (typeof player.updateMark === "function") player.updateMark("xu_chidi"); }
			} finally { delete player._xu_chidi_syncing; }
		},
	},

	// ==================== 汉张角：大贤 / 大良 / 大师 ====================
	xu_daxian: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		multitarget: true,
		multiline: true,
		marktext: "贤",
		intro: {
			name: "大贤",
			markcount() {
				return String(getDaxianStats().maxHand);
			},
			content(storage, player) {
				if (get.mode() === "identity" && player.identity === "zhu") {
					return "当前为主公身份，〖大贤〗失效";
				}
				const { maxHand, maxPlayers, candidates } = getDaxianStats();
				const maxNames = maxPlayers.length ? maxPlayers.map(p => get.translation(p)).join("、") : "无";
				const candText = candidates.length
					? `当前可选（${candidates.length}人）：${candidates.map(p => `${get.translation(p)}(${p.countCards("h")})`).join("、")}`
					: "当前无手牌数小于最大值的目标";
				return `当前全场最大手牌数：${maxHand}（${maxNames}）<br>所选角色手牌数之和须小于 ${maxHand}<br>${candText}`;
			},
		},
		init(player) {
			syncDaxianMark(player);
		},
		onremove(player) {
			player.unmarkSkill("xu_daxian");
		},
		filter(event, player) {
			if (get.mode() === "identity" && player.identity === "zhu") return false;
			const { candidates } = getDaxianStats();
			return candidates.length > 0;
		},
		selectTarget: [1, Infinity],
		filterTarget(card, player, target) {
			const { maxHand } = getDaxianStats();
			const selectedSum = (ui.selected.targets || [])
				.filter(t => t !== target)
				.reduce((sum, t) => sum + t.countCards("h"), 0);
			return selectedSum + target.countCards("h") < maxHand;
		},
		async content(event, trigger, player) {
			const targets = (event.targets || []).slice();
			if (!targets.length) return;
			for (const t of targets) {
				if (t.isIn()) await t.draw(3);
			}
			// 除最后一个角色外，每名角色对后一个角色强制使用1张手中的【杀】（无视距离、不计次数）
			for (let i = 0; i < targets.length - 1; i++) {
				const user = targets[i];
				const victim = targets[i + 1];
				if (!user.isIn() || !victim.isIn()) continue;
				const shas = user.getCards("h", c => get.name(c, user) === "sha" && user.canUse(c, victim, false));
				if (!shas.length) continue;
				const useRes = await user
					.chooseCard("h", true, `大贤：对${get.translation(victim)}使用一张手中的【杀】`, (card, p) => {
						const vic = _status.event.daxianVictim;
						return get.name(card, p) === "sha" && p.canUse(card, vic, false);
					})
					.set("daxianVictim", victim)
					.set("ai", card => {
						const evt = _status.event;
						return Math.max(1, get.effect(evt.daxianVictim, card, evt.player, evt.player) + 5 - get.value(card, evt.player));
					})
					.forResult();
				if (useRes?.bool && useRes.cards?.length && victim.isIn()) {
					await user.useCard(useRes.cards[0], victim, false);
				}
			}
		},
		group: ["xu_daxian_mark"],
		subSkill: {
			mark: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					global: ["gainAfter", "loseAfter", "loseAsyncAfter", "dieAfter", "phaseBegin", "gameStart"],
				},
				filter(event, player, triggername) {
					if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
					return true;
				},
				async content(event, trigger, player) {
					syncDaxianMark(player);
				},
				sub: true,
				sourceSkill: "xu_daxian",
			},
		},
		ai: {
			order: 7,
			result: {
				target(player, target) {
					return get.attitude(player, target) > 0 ? 2 : -0.5;
				},
			},
			threaten: 1.8,
		},
	},
	xu_daliang: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "chooseToUseBegin",
		},
		filter(event, player) {
			if (get.mode() === "identity" && player.identity === "zhong") return false;
			if (event.type === "phase") return false;
			if (Array.isArray(event._xu_daliang_checked) && event._xu_daliang_checked.includes(player.playerid)) return false;
			if (!event.player || !event.player.isIn()) return false;
			if (event.player.identity !== "zhu") return false;
			if (typeof event.filterCard !== "function") return false;
			return Boolean(event.filterCard({ name: "shan", isCard: true }, event.player, event));
		},
		async cost(event, trigger, player) {
			if (!Array.isArray(trigger._xu_daliang_checked)) trigger._xu_daliang_checked = [];
			trigger._xu_daliang_checked.add(player.playerid);
			const pile = ui.cardPile ? Array.from(ui.cardPile.childNodes) : [];
			const shanCount = pile.filter(c => !c._selfDestroyed && get.name(c, false) === "shan").length;
			const prompt =
				shanCount > 0
					? `大良：主公需要使用【闪】，是否销毁牌堆中至多三张【闪】（当前牌堆剩余${shanCount}张）？`
					: "大良：牌堆已无【闪】，是否向牌堆中加入三张雷【杀】？";
			event.result = await player
				.chooseBool(prompt)
				.set("zhuPlayer", trigger.player)
				.set("ai", () => {
					const evt = _status.event;
					return get.attitude(evt.player, evt.zhuPlayer) < 0;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const pile = ui.cardPile ? Array.from(ui.cardPile.childNodes) : [];
			const shans = pile.filter(c => !c._selfDestroyed && get.name(c, false) === "shan");
			if (shans.length > 0) {
				const toDestroy = shans.slice(0, 3);
				for (const c of toDestroy) {
					if (c.parentNode) c.remove();
					if (typeof c.selfDestroy === "function") c.selfDestroy(event);
					else {
						c.fix();
						c.delete();
					}
				}
				game.updateRoundNumber();
				game.log(player, "发动", "#g〖大良〗", `销毁了牌堆中的${get.cnNumber(toDestroy.length)}张【闪】`);
			} else {
				const suits = ["spade", "club"];
				const leishas = [];
				const rnd = get.event();
				for (let i = 0; i < 3; i++) {
					const suit = suits[Math.floor(rnd.getRand(`daliang_s_${i}`) * suits.length)];
					const num = 1 + Math.floor(rnd.getRand(`daliang_n_${i}`) * 13);
					leishas.push(game.createCard2("sha", suit, num, "thunder"));
				}
				await game.cardsGotoPile(leishas, "random");
				game.updateRoundNumber();
				game.log(player, "发动", "#g〖大良〗", "向牌堆中加入了三张雷【杀】");
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_dashi: {
		audio: "ext:虚界/audio:2",
		direct: true,
		trigger: {
			player: "phaseUseBegin",
			global: "dieAfter",
		},
		getDeadPhaseSkills(dead) {
			const charSkills = [];
			const addFromChar = name => {
				if (!name) return;
				const ch = lib.character[name];
				if (!ch) return;
				const list = Array.isArray(ch) ? ch[3] : ch.skills;
				if (Array.isArray(list)) charSkills.addArray(list);
			};
			addFromChar(dead.name);
			addFromChar(dead.name2);
			return charSkills.filter(sk => {
				const info = get.info(sk);
				if (!info || info.juexingji || info.limited || info.charlotte) return false;
				const en = info.enable;
				const isPhase =
					en === "phaseUse" ||
					en === "chooseToUse" ||
					(Array.isArray(en) && (en.includes("phaseUse") || en.includes("chooseToUse")));
				if (!isPhase) return false;
				if (typeof info.filter === "function") {
					try {
						const mockEvt = {
							name: "chooseToUse",
							type: "phase",
							player: dead,
							getParent: () => ({ name: "phaseUse", player: dead }),
							filterCard: () => true,
						};
						if (!info.filter(mockEvt, dead)) return false;
					} catch {
						return false;
					}
				}
				return true;
			});
		},
		hasTaoOrShandianDesc(skillName) {
			if (!skillName || skillName === "xu_dashi" || skillName === "xu_dashi_double" || skillName === "xu_dashi_double_card") {
				return false;
			}
			const checkOne = name => {
				if (!name) return false;
				const desc = lib.translate[`${name}_info`] || "";
				return desc.includes("【桃】") || desc.includes("【闪电】");
			};
			if (checkOne(skillName)) return true;
			const src = get.info(skillName)?.sourceSkill;
			if (src && src !== skillName && checkOne(src)) return true;
			return false;
		},
		filter(event, player, triggername) {
			if (get.mode() === "identity" && player.identity === "nei") return false;
			if (triggername === "dieAfter") {
				return Boolean(_status.currentPhase === player && event.getParent("phaseUse", true) && event.player?.isDead());
			}
			return Array.isArray(game.dead) && game.dead.length > 0;
		},
		async content(event, trigger, player) {
			const info = get.info("xu_dashi");
			const phaseEvt = event.triggername === "phaseUseBegin" ? trigger : trigger.getParent("phaseUse", true);
			if (!player.storage.xu_dashi_acted || player.storage.xu_dashi_acted.phaseEvt !== phaseEvt) {
				player.storage.xu_dashi_acted = { phaseEvt, ids: [] };
			}
			const actedIds = player.storage.xu_dashi_acted.ids;
			const deads =
				event.triggername === "dieAfter"
					? trigger.player
						? [trigger.player]
						: []
					: (game.dead || []).slice();
			for (const dead of deads) {
				if (!player.isIn() || !dead || !dead.isDead()) continue;
				if (actedIds.includes(dead.playerid)) continue;
				const handCards = player.getCards("h").filter(c => dead.hasUseTarget(c, false));
				const deadSkills = info.getDeadPhaseSkills(dead);
				const controls = [];
				const useHandOpt = `使用${get.translation(player)}的一张手牌`;
				const useSkillOpt = "发动武将牌上的技能";
				if (handCards.length) controls.push(useHandOpt);
				if (deadSkills.length) controls.push(useSkillOpt);
				if (!controls.length) continue;

				actedIds.add(dead.playerid);
				const ctrlRes = await dead
					.chooseControl(...controls, "cancel2")
					.set("prompt", `大师：${get.translation(player)}的出牌阶段，是否选择一项？`)
					.set("forceDie", true)
					.set("dashiOwner", player)
					.set("dashiUseHandOpt", useHandOpt)
					.set("dashiUseSkillOpt", useSkillOpt)
					.set("dashiHasHand", handCards.length > 0)
					.set("dashiHasSkill", deadSkills.length > 0)
					.set("ai", () => {
						const evt = _status.event;
						if (evt.dashiHasHand) return evt.dashiUseHandOpt;
						if (evt.dashiHasSkill) return evt.dashiUseSkillOpt;
						return "cancel2";
					})
					.forResult();
				if (!ctrlRes?.control || ctrlRes.control === "cancel2") continue;

				if (ctrlRes.control === useHandOpt) {
					const latestHand = player.getCards("h").filter(c => dead.hasUseTarget(c, false));
					if (!latestHand.length) continue;
					const cardRes = await dead
						.chooseButton([`大师：选择使用${get.translation(player)}的一张手牌`, latestHand], true)
						.set("forceDie", true)
						.set("ai", button => {
							const p = _status.event.player;
							return p.getUseValue(button.link, false) || 1;
						})
						.forResult();
					if (!cardRes?.bool || !cardRes.links?.length) continue;
					const chosenCard = cardRes.links[0];
					const cardInfo = get.info(chosenCard);
					let targets = [];
					if (cardInfo?.selectTarget === -1) {
						targets = game.filterPlayer(t => dead.canUse(chosenCard, t, false));
					} else {
						const tgtRes = await dead
							.chooseTarget(
								`大师：为【${get.translation(chosenCard)}】选择目标`,
								(c, p, target) => p.canUse(_status.event.dashiCard, target, false),
								true
							)
							.set("dashiCard", chosenCard)
							.set("forceDie", true)
							.set("ai", target => {
								const evt = _status.event;
								return get.effect(target, evt.dashiCard, evt.player, evt.player);
							})
							.forResult();
						if (!tgtRes?.bool || !tgtRes.targets?.length) continue;
						targets = tgtRes.targets.slice();
					}
					if (!targets.length) continue;
					player.logSkill("xu_dashi", dead);
					game.log(dead, "通过", player, "的", "#g〖大师〗", "使用了", player, "的手牌", chosenCard);
					const useEvt = dead.useCard(chosenCard, targets, false);
					useEvt.forceDie = true;
					await useEvt;
				} else if (ctrlRes.control === useSkillOpt && deadSkills.length) {
					let chosenSkill = deadSkills[0];
					if (deadSkills.length > 1) {
						const skRes = await dead
							.chooseControl(...deadSkills, "cancel2")
							.set("prompt", "大师：选择要发动的武将牌上技能")
							.set("forceDie", true)
							.set("ai", () => _status.event.controls[0])
							.forResult();
						if (!skRes?.control || skRes.control === "cancel2") continue;
						chosenSkill = skRes.control;
					}
					const skInfo = get.info(chosenSkill);
					if (!skInfo) continue;
					const hadSkill = dead.hasSkill(chosenSkill);
					if (!hadSkill) dead.addTempSkill(chosenSkill, "phaseUseAfter");
					try {
						player.logSkill("xu_dashi", dead);
						game.log(dead, "通过", player, "的", "#g〖大师〗", "发动了", `#g〖${get.translation(chosenSkill)}〗`);
						const hasCardOrViewAs = Boolean(skInfo.filterCard || skInfo.selectCard || skInfo.viewAs || skInfo.chooseButton);
						const hasTarget = Boolean(skInfo.filterTarget || skInfo.selectTarget);
						if (!hasCardOrViewAs && !hasTarget) {
							const skEvt = dead.useSkill(chosenSkill);
							skEvt.forceDie = true;
							await skEvt;
						} else if (!hasCardOrViewAs && hasTarget) {
							const selTgt = skInfo.selectTarget ?? 1;
							const tgtRes = await dead
								.chooseTarget(
									`大师·${get.translation(chosenSkill)}：请选择目标`,
									selTgt,
									skInfo.filterTarget || true
								)
								.set("forceDie", true)
								.set("dashiSkill", chosenSkill)
								.set("ai", target => {
									const evt = _status.event;
									const info2 = get.info(evt.dashiSkill);
									if (typeof info2?.ai?.result?.target === "function") {
										return info2.ai.result.target(evt.player, target);
									}
									return -get.attitude(evt.player, target);
								})
								.forResult();
							if (tgtRes?.bool && tgtRes.targets?.length) {
								const skEvt = dead.useSkill(chosenSkill, tgtRes.targets);
								skEvt.forceDie = true;
								await skEvt;
							}
						} else {
							const next = dead.chooseToUse();
							next.set("type", "phase");
							next.set("forceDie", true);
							next.set("addCount", false);
							next.set("openskilldialog", `大师：发动〖${get.translation(chosenSkill)}〗`);
							next.set("_backupevent", chosenSkill);
							next.backup(chosenSkill);
							await next;
						}
					} finally {
						if (!hadSkill && dead.hasSkill(chosenSkill)) {
							dead.removeSkill(chosenSkill);
						}
					}
				}
			}
		},
		group: ["xu_dashi_double", "xu_dashi_double_card"],
		subSkill: {
			// 全局光环1：全场包含【桃】或【闪电】描述的主动技(useSkillAfter)/触发技(logSkill)效果翻倍
			double: {
				charlotte: true,
				forced: true,
				locked: true,
				trigger: {
					global: ["useSkillAfter", "logSkill"],
				},
				filter(event, player, triggername) {
					if (get.mode() === "identity" && player.identity === "nei") return false;
					if (!event.skill || !event.player || !event.player.isIn()) return false;
					if (event._xu_dashi_doubled || event.getParent?.("xu_dashi_double", true)) return false;
					const logEvt = event.log_event;
					if (logEvt && (logEvt._xu_dashi_doubled || logEvt.getParent?.("xu_dashi_double", true))) return false;
					if (triggername === "logSkill" && logEvt?.name === "useSkill") return false;
					const sk = event.skill;
					if (!get.info("xu_dashi").hasTaoOrShandianDesc(sk)) return false;
					const info = get.info(sk);
					return Boolean(info && typeof info.content === "function" && !info.viewAs && !info.mod);
				},
				async content(event, trigger, player) {
					const sk = trigger.skill;
					const info = get.info(sk);
					if (!info || typeof info.content !== "function" || !trigger.player?.isIn()) return;
					const srcEvt = event.triggername === "useSkillAfter" ? trigger : trigger.log_event;
					if (srcEvt) srcEvt._xu_dashi_doubled = true;
					game.log(player, "的", "#g〖大师〗", "生效，", trigger.player, "的", `#g〖${get.translation(sk)}〗`, "效果翻倍！");
					const next = game.createEvent(sk, false, get.event());
					next.player = trigger.player;
					next.skill = sk;
					const srcTargets =
						(Array.isArray(srcEvt?.targets) && srcEvt.targets.length && srcEvt.targets) ||
						(Array.isArray(srcEvt?.result?.targets) && srcEvt.result.targets.length && srcEvt.result.targets) ||
						(Array.isArray(trigger.targets) && trigger.targets.length && trigger.targets) ||
						[];
					next.targets = srcTargets.slice();
					next.target = srcEvt?.target || srcTargets[0];
					const srcCards =
						(Array.isArray(srcEvt?.cards) && srcEvt.cards.length && srcEvt.cards) ||
						(Array.isArray(srcEvt?.result?.cards) && srcEvt.result.cards.length && srcEvt.result.cards) ||
						[];
					next.cards = srcCards.slice();
					next.card = srcEvt?.card || srcCards[0];
					next.cost_data = srcEvt?.result && "cost_data" in srcEvt.result ? srcEvt.result.cost_data : srcEvt?.cost_data;
					next.triggername = srcEvt?.triggername || trigger.triggername;
					next._trigger = srcEvt?._trigger || trigger._trigger;
					next.indexedData = srcEvt?.indexedData;
					next._xu_dashi_doubled = true;
					next.setContent(info.content);
					await next;
				},
				sub: true,
				sourceSkill: "xu_dashi",
			},
			// 全局光环2：全场包含【桃】或【闪电】描述的转化技（viewAs / chooseButton+backup）使用卡牌时效果翻倍
			double_card: {
				charlotte: true,
				forced: true,
				locked: true,
				trigger: {
					global: "useCard",
				},
				filter(event, player) {
					if (get.mode() === "identity" && player.identity === "nei") return false;
					if (!event.skill || !event.player || !event.player.isIn()) return false;
					if (event._xu_dashi_doubled) return false;
					const sk = event.skill;
					const baseSkill = sk.endsWith("_backup") ? sk.slice(0, -7) : sk;
					const dashiInfo = get.info("xu_dashi");
					if (!dashiInfo.hasTaoOrShandianDesc(sk) && !dashiInfo.hasTaoOrShandianDesc(baseSkill)) return false;
					const info = get.info(sk);
					const baseInfo = baseSkill !== sk ? get.info(baseSkill) : null;
					return Boolean(
						(info && (info.viewAs || info.chooseButton?.backup)) ||
						(baseInfo && (baseInfo.viewAs || baseInfo.chooseButton?.backup))
					);
				},
				async content(event, trigger, player) {
					trigger._xu_dashi_doubled = true;
					trigger.effectCount = (trigger.effectCount || 1) * 2;
					const sk = trigger.skill;
					const displaySkill = sk.endsWith("_backup") && !lib.translate[sk] ? sk.slice(0, -7) : sk;
					game.log(player, "的", "#g〖大师〗", "生效，", trigger.player, "的", `#g〖${get.translation(displaySkill)}〗`, "效果翻倍！");
				},
				sub: true,
				sourceSkill: "xu_dashi",
			},
		},
		ai: {
			threaten: 1.7,
		},
	},

	// ==================== 汉张让：举涣 / 纵极 ====================
	xu_juhuan: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		mark: true,
		marktext: "涣",
		intro: {
			name: "举涣",
			markcount(storage, player) {
				const { fanCount, zhongCount } = getJuhuanCounts(player);
				return `${fanCount}/${zhongCount}`;
			},
			content(storage, player) {
				const { fanAlive, shanCount, fanCount, zhongAlive, equipCount, zhongCount } = getJuhuanCounts(player);
				return `反贼计：${fanCount}（存活反贼 ${fanAlive} + 手中【闪】${shanCount}）<br>忠臣计：${zhongCount}（存活忠臣 ${zhongAlive} + 场上装备 ${equipCount}）`;
			},
		},
		init(player) {
			syncJuhuanMark(player);
		},
		onremove(player) {
			player.unmarkSkill("xu_juhuan");
		},
		filter(event, player) {
			const { fanCount, zhongCount } = getJuhuanCounts(player);
			if (fanCount > 0) return true;
			return zhongCount > 0 && player.countCards("h") > 0 && game.hasPlayer(p => p !== player);
		},
		async cost(event, trigger, player) {
			const { fanCount, zhongCount } = getJuhuanCounts(player);
			event.result = await player
				.chooseBool(`举涣：是否摸${get.cnNumber(fanCount)}张牌并分发${get.cnNumber(zhongCount)}张手牌？`)
				.set("juhuanFan", fanCount)
				.set("juhuanZhong", zhongCount)
				.set("ai", () => {
					const evt = _status.event;
					const p = evt.player;
					const hasAlly = game.hasPlayer(t => t !== p && get.attitude(p, t) > 0);
					if (evt.juhuanFan >= evt.juhuanZhong) return true;
					return hasAlly && evt.juhuanFan > 0;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const { fanCount } = getJuhuanCounts(player);
			if (fanCount > 0) {
				await player.draw(fanCount);
			}
			if (!player.isIn()) return;
			const { zhongCount } = getJuhuanCounts(player);
			let remain = Math.min(zhongCount, player.countCards("h"));
			while (remain > 0 && player.isIn() && player.countCards("h") > 0 && game.hasPlayer(t => t !== player)) {
				const maxPick = Math.min(remain, player.countCards("h"));
				const res = await player
					.chooseCardTarget({
						position: "h",
						selectCard: [1, maxPick],
						filterCard: true,
						filterTarget: lib.filter.notMe,
						forced: true,
						prompt: `举涣：请将手牌任意分配给其他角色（还需分配${remain}张）`,
					})
					.set("ai1", card => {
						const p = _status.event.player;
						return 7 - get.value(card, p);
					})
					.set("ai2", target => {
						const p = _status.event.player;
						const att = get.attitude(p, target);
						return att > 0 ? att + 2 : att;
					})
					.forResult();
				if (!res?.bool || !res.cards?.length || !res.targets?.length) break;
				const giveCards = res.cards.slice();
				await player.give(giveCards, res.targets[0]);
				remain -= giveCards.length;
			}
		},
		group: ["xu_juhuan_mark"],
		subSkill: {
			mark: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					global: ["gainAfter", "loseAfter", "loseAsyncAfter", "equipAfter", "dieAfter", "phaseBegin", "gameStart"],
				},
				filter(event, player, triggername) {
					if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
					return true;
				},
				async content(event, trigger, player) {
					syncJuhuanMark(player);
				},
				sub: true,
				sourceSkill: "xu_juhuan",
			},
		},
		ai: {
			threaten: 1.7,
		},
	},
	xu_zongji: {
		audio: "ext:虚界/audio:2",
		forced: true,
		locked: false,
		trigger: {
			global: "roundStart",
		},
		filter(event, player) {
			return game.roundNumber === 1 && !player.storage.xu_zongji_r1;
		},
		async content(event, trigger, player) {
			player.storage.xu_zongji_r1 = true;
			await runZongji(player);
		},
		group: ["xu_zongji_die"],
		subSkill: {
			die: {
				audio: "xu_zongji",
				charlotte: true,
				forced: true,
				forceDie: true,
				trigger: {
					player: "dieAfter",
				},
				filter(event, player) {
					return Boolean(event.source && event.source.isIn() && event.source !== player);
				},
				async content(event, trigger, player) {
					const killer = trigger.source;
					if (!killer || !killer.isIn()) return;
					killer.storage.xu_zongji_killer_round = (game.roundNumber || 1) + 1;
					killer.syncStorage("xu_zongji_killer_round");
					killer.addSkill("xu_zongji_killer");
					killer.markSkill("xu_zongji_killer");
					game.log(killer, "击杀了", player, "，将于下轮开始时发动", "#g〖纵极〗");
				},
				sub: true,
				sourceSkill: "xu_zongji",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_zongji_killer: {
		audio: "xu_zongji",
		charlotte: true,
		forced: true,
		mark: true,
		marktext: "纵",
		intro: {
			name: "纵极",
			content(storage, player) {
				const r = player.storage.xu_zongji_killer_round || (game.roundNumber || 1) + 1;
				return `第${r}轮开始时，你将重新安排除主公外的行动次序并结算〖纵极〗摸牌`;
			},
		},
		trigger: {
			global: "roundStart",
		},
		filter(event, player) {
			const targetRound = player.storage.xu_zongji_killer_round;
			return typeof targetRound === "number" && game.roundNumber >= targetRound;
		},
		async content(event, trigger, player) {
			delete player.storage.xu_zongji_killer_round;
			player.removeSkill("xu_zongji_killer");
			await runZongji(player);
		},
	},

	// 虚汉董卓：疑进
	xu_yijin: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		forced: true,
		mark: true,
		marktext: "疑",
		intro: {
			name: "疑进",
			content(storage, player) {
				const info = player.storage.xu_yijin_info || {};
				const prev = typeof info.prevTurn === "number" ? `${info.prevTurn}张` : "无";
				const selfPrev = typeof info.selfPrev === "number" ? `${info.selfPrev}张` : "无";
				return `上一个执行回合角色用牌：${prev}<br>你上回合内用牌：${selfPrev}`;
			},
		},
		trigger: {
			player: "phaseEnd",
		},
		filter(event, player) {
			const info = player.storage.xu_yijin_info || {};
			const myCount = player.getHistory("useCard").length;
			const condDraw = typeof info.prevTurn === "number" && myCount < info.prevTurn;
			const condSwap =
				typeof info.selfPrev === "number" &&
				myCount < info.selfPrev &&
				Boolean(player.previous && player.previous !== player);
			return condDraw || condSwap;
		},
		async content(event, trigger, player) {
			const info = player.storage.xu_yijin_info || {};
			const myCount = player.getHistory("useCard").length;
			const condDraw = typeof info.prevTurn === "number" && myCount < info.prevTurn;
			const condSwap = typeof info.selfPrev === "number" && myCount < info.selfPrev;
			if (condDraw && player.isIn()) {
				await player.draw(3);
			}
			if (condSwap && player.isIn() && player.previous && player.previous !== player) {
				const prev = player.previous;
				game.log(player, "与", prev, "交换了位置");
				game.swapSeat(player, prev, false, false);
			}
		},
		group: ["xu_yijin_mark_phase", "xu_yijin_record"],
		subSkill: {
			mark_phase: {
				trigger: {
					global: "phaseBegin",
				},
				silent: true,
				forced: true,
				async content(event, trigger, player) {
					trigger._xu_phase_executed = true;
				},
				sub: true,
				sourceSkill: "xu_yijin",
			},
			record: {
				trigger: {
					global: "phaseAfter",
				},
				silent: true,
				forced: true,
				filter(event, player) {
					return Boolean(event._xu_phase_executed && event.player);
				},
				async content(event, trigger, player) {
					const usedCount = trigger.player.getHistory("useCard").length;
					const old = player.storage.xu_yijin_info || {};
					player.storage.xu_yijin_info = {
						prevTurn: usedCount,
						selfPrev: trigger.player === player ? usedCount : old.selfPrev,
					};
					player.syncStorage("xu_yijin_info");
					player.markSkill("xu_yijin");
				},
				sub: true,
				sourceSkill: "xu_yijin",
			},
		},
		ai: {
			threaten: 1.4,
		},
	},

	// 虚汉董卓：窥豹
	xu_kuibao: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "豹",
		intro: {
			name: "窥豹",
			markcount(storage, player) {
				const rec = player.storage.xu_kuibao_skip;
				return String(rec && rec.round === game.roundNumber ? rec.count : 0);
			},
			content(storage, player) {
				const { maxHand, maxPlayers } = getDaxianStats();
				const maxNames = maxPlayers.length ? maxPlayers.map(p => get.translation(p)).join("、") : "无";
				const rec = player.storage.xu_kuibao_skip;
				const count = rec && rec.round === game.roundNumber ? rec.count : 0;
				const used = player.storage.xu_kuibao_usedRound === game.roundNumber;
				return `当前手牌最多：${maxNames}（${maxHand}张）<br>本轮放弃发动次数：${count}${used ? "<br>本轮已发动" : ""}`;
			},
		},
		init(player) {
			player.storage.xu_kuibao_skip = { round: game.roundNumber || 0, count: 0 };
		},
		trigger: {
			global: ["gainAfter", "loseAfter", "loseAsyncAfter", "dieAfter"],
		},
		direct: true,
		filter(event, player) {
			if (!player.isIn()) return false;
			if (player.storage.xu_kuibao_usedRound === game.roundNumber) return false;
			const wasMax = event._xu_kuibao_wasMax?.[player.playerid];
			if (wasMax !== false) return false;
			const all = game.filterPlayer();
			if (!all.length) return false;
			const maxHand = Math.max(...all.map(p => p.countCards("h")));
			return player.countCards("h") === maxHand;
		},
		async content(event, trigger, player) {
			// 防止 loseAfter 与外层 loseAsyncAfter 同一次失牌重复触发
			const parentAsync = trigger.name === "lose" ? trigger.getParent("loseAsync", true) : null;
			if (parentAsync && parentAsync._xu_kuibao_wasMax) {
				parentAsync._xu_kuibao_wasMax[player.playerid] = true;
			}
			if (player.storage.xu_kuibao_usedRound === game.roundNumber) return;

			const rec = player.storage.xu_kuibao_skip;
			let skipCount = rec && rec.round === game.roundNumber ? rec.count : 0;
			const promptText =
				skipCount > 0
					? `令任意名角色各摸一张牌，然后其共弃置${skipCount}张牌（可失去1点体力避免）`
					: "令任意名角色各摸一张牌";
			const res = await player
				.chooseTarget(get.prompt("xu_kuibao"), promptText, [1, Infinity])
				.set("kuibaoSkip", skipCount)
				.set("ai", target => {
					const evt = _status.event;
					const p = evt.player;
					const skip = evt.kuibaoSkip || 0;
					const att = get.attitude(p, target);
					if (skip === 0) {
						if (att <= 0) return 0;
						return att + (target.countCards("h") <= 2 ? 2 : 0.5);
					}
					if (skip === 1) {
						if (att > 0) return att + (target.countCards("he") >= 3 ? 0.5 : -0.5);
						return target.countCards("he") <= 1 ? -att * 0.4 : 0;
					}
					if (att < 0) {
						const cards = target.countCards("he");
						const lowHpBonus = target.hp <= 2 ? 1.5 : 0;
						return -att * (0.4 + Math.min(skip, 4) * 0.25) + Math.min(cards, skip) * 0.5 + lowHpBonus;
					}
					return 0;
				})
				.forResult();

			if (!res?.bool || !res.targets?.length) {
				skipCount++;
				player.storage.xu_kuibao_skip = { round: game.roundNumber, count: skipCount };
				player.syncStorage("xu_kuibao_skip");
				player.markSkill("xu_kuibao");
				game.log(player, "放弃发动", "#g〖窥豹〗", `（本轮已放弃${skipCount}次）`);
				return;
			}

			player.storage.xu_kuibao_usedRound = game.roundNumber;
			player.syncStorage("xu_kuibao_skip");
			player.markSkill("xu_kuibao");
			const targets = res.targets.slice().sortBySeat(player);
			player.logSkill("xu_kuibao", targets);
			await game.asyncDraw(targets, 1);

			if (skipCount > 0) {
				const remaining = [];
				for (const t of targets) {
					if (!t.isIn()) continue;
					const loseRes = await t
						.chooseBool(`〖窥豹〗：是否失去1点体力，以避免参与共弃置${skipCount}张牌？`)
						.set("kuibaoSkip", skipCount)
						.set("kuibaoCount", targets.length)
						.set("ai", () => {
							const evt = _status.event;
							const cur = evt.player;
							if (cur.hp <= 1) return false;
							const discardable = cur.countDiscardableCards(cur, "he");
							if (discardable <= 1) return false;
							const avg = (evt.kuibaoSkip || 1) / Math.max(1, evt.kuibaoCount || 1);
							if (cur.hp >= 3 && avg >= 2 && discardable >= 2) return true;
							if (cur.hp === 2 && avg >= 3 && discardable >= 3 && !cur.hasSkillTag("maixie")) return true;
							return false;
						})
						.forResult();
					if (loseRes?.bool) {
						await t.loseHp(1);
					} else if (t.isIn()) {
						remaining.push(t);
					}
				}

				let left = skipCount;
				for (let i = 0; i < remaining.length && left > 0; i++) {
					const cur = remaining[i];
					if (!cur.isIn()) continue;
					const curCan = cur.countDiscardableCards(cur, "he");
					if (curCan <= 0) continue;
					let afterMax = 0;
					for (let j = i + 1; j < remaining.length; j++) {
						if (remaining[j].isIn()) afterMax += remaining[j].countDiscardableCards(remaining[j], "he");
					}
					const minNeed = Math.max(0, left - afterMax);
					const maxNeed = Math.min(left, curCan);
					if (maxNeed <= 0) continue;
					const discardRes = await cur
						.chooseToDiscard(
							"he",
							[Math.max(1, minNeed), maxNeed],
							minNeed > 0,
							`〖窥豹〗：请弃置${minNeed > 0 ? `${minNeed}至` : "至多"}${maxNeed}张牌（还需共弃置${left}张）`
						)
						.forResult();
					if (discardRes?.bool && discardRes.cards?.length) {
						left -= discardRes.cards.length;
					}
				}
			}
		},
		group: ["xu_kuibao_before", "xu_kuibao_round"],
		subSkill: {
			before: {
				trigger: {
					global: ["gainBefore", "loseBefore", "loseAsyncBefore", "dieBefore"],
				},
				silent: true,
				forced: true,
				priority: 100,
				async content(event, trigger, player) {
					if (!player.isIn()) return;
					const all = game.filterPlayer();
					const maxHand = all.length ? Math.max(...all.map(p => p.countCards("h"))) : 0;
					const isMax = all.length > 0 && player.countCards("h") === maxHand;
					if (!trigger._xu_kuibao_wasMax) trigger._xu_kuibao_wasMax = {};
					trigger._xu_kuibao_wasMax[player.playerid] = isMax;
				},
				sub: true,
				sourceSkill: "xu_kuibao",
			},
			round: {
				trigger: {
					global: ["gameStart", "roundStart"],
				},
				silent: true,
				forced: true,
				async content(event, trigger, player) {
					player.storage.xu_kuibao_skip = { round: game.roundNumber || 0, count: 0 };
					player.syncStorage("xu_kuibao_skip");
					player.markSkill("xu_kuibao");
				},
				sub: true,
				sourceSkill: "xu_kuibao",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},

	// 虚群袁绍：问霸
	xu_wenba: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		locked: true,
		forced: true,
		trigger: {
			player: "useCardAfter",
		},
		filter(event, player) {
			const suit = get.suit(event.card);
			if (suit === "heart") {
				const zhu =
					game.zhu && game.zhu.isAlive()
						? game.zhu
						: game.players.find(p => p.isAlive() && p.identity === "zhu");
				if (!zhu || zhu === player) return false;
				if (zhu.outSkills?.includes("xu_wenba")) return true;
				return zhu.isIn() && zhu.countGainableCards(player, "he") > 0;
			}
			if (suit === "spade") {
				const fans = game.players.filter(p => p !== player && p.isAlive() && p.identity === "fan");
				if (!fans.length) return false;
				if (fans.some(p => p.outSkills?.includes("xu_wenba"))) return true;
				return fans.some(p => p.isIn() && p.countGainableCards(player, "he") > 0);
			}
			return false;
		},
		async content(event, trigger, player) {
			const enterTargets = async targets => {
				for (const t of targets) {
					if (!t || !t.isAlive() || !t.outSkills?.includes("xu_wenba")) continue;
					t.in("xu_wenba");
					game.log(t, "登场了");
					if (t._xu_wenba_need_start_cards || (!t._start_cards?.length && t.countCards("h") === 0)) {
						delete t._xu_wenba_need_start_cards;
						const startCards = t.getTopCards ? t.getTopCards(4) : get.cards(4);
						t.directgain(startCards);
						t._start_cards = startCards.slice();
						game.log(t, "获得了四张起始手牌");
					}
					const next = game.createEvent("xuEnterStage", true, get.event());
					next.player = t;
					next.source = player;
					next.setContent("emptyEvent");
					await next;
				}
			};
			const suit = get.suit(trigger.card);
			if (suit === "heart") {
				const zhu =
					game.zhu && game.zhu.isAlive()
						? game.zhu
						: game.players.find(p => p.isAlive() && p.identity === "zhu");
				if (!zhu || zhu === player) return;
				if (zhu.outSkills?.includes("xu_wenba")) {
					await enterTargets([zhu]);
				} else if (zhu.isIn() && zhu.countGainableCards(player, "he") > 0) {
					await player.gainPlayerCard(zhu, "he", true);
				}
				return;
			}
			if (suit === "spade") {
				const fans = game.players.filter(p => p !== player && p.isAlive() && p.identity === "fan");
				if (!fans.length) return;
				const unentered = fans.filter(p => p.outSkills?.includes("xu_wenba"));
				if (unentered.length > 0) {
					let target = unentered[0];
					if (unentered.length > 1) {
						const res = await player
							.chooseButton(["〖问霸〗：选择一名未登场的反贼令其登场", [unentered, "player"]], true)
							.set("ai", button => {
								const p = _status.event.player;
								const t = button.link;
								if (!t) return 0;
								const thr = get.threaten ? get.threaten(t) : 1;
								// 袁绍是反贼时优先让强队友登场；是主公/忠臣时优先放威胁低/血少的反贼上来挨打
								if (p.identity === "fan") return thr * 2 + t.maxHp * 0.3;
								return 10 - thr * 2 - t.maxHp * 0.3;
							})
							.forResult();
						if (res?.bool && res.links?.[0] && unentered.includes(res.links[0])) {
							target = res.links[0];
						}
					}
					await enterTargets([target]);
				} else {
					const gainable = fans.filter(p => p.isIn() && p.countGainableCards(player, "he") > 0);
					if (!gainable.length) return;
					let target = gainable[0];
					if (gainable.length > 1) {
						const res = await player
							.chooseTarget("〖问霸〗：选择一名反贼，获得其一张牌", true, (card, p, t) =>
								get.event().wenbaTargets.includes(t)
							)
							.set("wenbaTargets", gainable)
							.set("ai", t => -get.attitude(_status.event.player, t) + t.countCards("he") * 0.2)
							.forResult();
						if (res?.bool && res.targets?.[0]) target = res.targets[0];
					}
					if (target && target.isIn() && target.countGainableCards(player, "he") > 0) {
						await player.gainPlayerCard(target, "he", true);
					}
				}
			}
		},
		group: ["xu_wenba_start", "xu_wenba_gamedraw", "xu_wenba_round", "xu_wenba_die"],
		subSkill: {
			start: {
				trigger: {
					global: "gameStart",
				},
				forced: true,
				priority: 20,
				filter(event, player) {
					return (game.roundNumber || 0) <= 3 && game.players.some(p => p !== player && p.isAlive());
				},
				async content(event, trigger, player) {
					const others = game.players.filter(p => p !== player && p.isAlive());
					for (const t of others) {
						t._xu_wenba_need_start_cards = true;
						t.out("xu_wenba");
					}
					game.log(player, "发动了", "#g〖问霸〗", "，前三轮独自进行游戏");
				},
				sub: true,
				sourceSkill: "xu_wenba",
			},
			gamedraw: {
				trigger: {
					global: "gameDrawBefore",
				},
				forced: true,
				silent: true,
				filter(event, player) {
					return (
						Array.isArray(event.targets) &&
						event.targets.some(t => t && t.outSkills?.includes("xu_wenba"))
					);
				},
				async content(event, trigger, player) {
					const removed = trigger.targets.filter(t => t && t.outSkills?.includes("xu_wenba"));
					for (const t of removed) {
						t._xu_wenba_need_start_cards = true;
					}
					trigger.targets = trigger.targets.filter(t => !(t && t.outSkills?.includes("xu_wenba")));
				},
				sub: true,
				sourceSkill: "xu_wenba",
			},
			round: {
				trigger: {
					global: "roundStart",
				},
				forced: true,
				priority: 20,
				filter(event, player) {
					return (
						game.roundNumber >= 4 &&
						game.players.some(p => p.isAlive() && p.outSkills?.includes("xu_wenba"))
					);
				},
				async content(event, trigger, player) {
					const pending = game.players.filter(p => p.isAlive() && p.outSkills?.includes("xu_wenba"));
					for (const t of pending) {
						t.in("xu_wenba");
						game.log(t, "登场了");
						if (t._xu_wenba_need_start_cards || (!t._start_cards?.length && t.countCards("h") === 0)) {
							delete t._xu_wenba_need_start_cards;
							const startCards = t.getTopCards ? t.getTopCards(4) : get.cards(4);
							t.directgain(startCards);
							t._start_cards = startCards.slice();
							game.log(t, "获得了四张起始手牌");
						}
						const next = game.createEvent("xuEnterStage", true, get.event());
						next.player = t;
						next.source = player;
						next.setContent("emptyEvent");
						await next;
					}
				},
				sub: true,
				sourceSkill: "xu_wenba",
			},
			die: {
				trigger: {
					player: "dieAfter",
				},
				forced: true,
				silent: true,
				forceDie: true,
				filter(event, player) {
					return (
						game.filterPlayer().length === 0 &&
						game.players.some(p => p.isAlive() && p.outSkills?.includes("xu_wenba"))
					);
				},
				async content(event, trigger, player) {
					const pending = game.players.filter(p => p.isAlive() && p.outSkills?.includes("xu_wenba"));
					for (const t of pending) {
						t.in("xu_wenba");
						game.log(t, "登场了");
						if (t._xu_wenba_need_start_cards || (!t._start_cards?.length && t.countCards("h") === 0)) {
							delete t._xu_wenba_need_start_cards;
							const startCards = t.getTopCards ? t.getTopCards(4) : get.cards(4);
							t.directgain(startCards);
							t._start_cards = startCards.slice();
							game.log(t, "获得了四张起始手牌");
						}
						const next = game.createEvent("xuEnterStage", true, get.event());
						next.player = t;
						next.source = player;
						next.setContent("emptyEvent");
						await next;
					}
				},
				sub: true,
				sourceSkill: "xu_wenba",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},

	// 虚群袁绍：威加
	xu_weijia: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "威",
		intro: {
			name: "威加",
			content(storage, player) {
				const rec = player.storage.xu_weijia_last;
				if (!rec || rec.round !== game.roundNumber || !rec.player) {
					return "本轮最后执行回合角色：暂无";
				}
				return `本轮最后执行回合角色：${get.translation(rec.player)}`;
			},
		},
		trigger: {
			global: "roundEnd",
		},
		filter(event, player) {
			const rec = player.storage.xu_weijia_last;
			return Boolean(rec && rec.round === game.roundNumber && rec.player && rec.player.isIn());
		},
		async cost(event, trigger, player) {
			const target = player.storage.xu_weijia_last.player;
			const res = await player
				.chooseBool(
					get.prompt("xu_weijia", target),
					`令${get.translation(target)}翻面，其下次翻回正面时分配2点伤害`
				)
				.set("weijiaTarget", target)
				.set("ai", () => {
					const evt = _status.event;
					const p = evt.player;
					const t = evt.weijiaTarget;
					if (!t) return false;
					const att = get.attitude(p, t);
					if (t.isTurnedOver()) {
						// 翻回正面：解除翻面并立刻分配2点伤害，友方血赚，敌方大亏
						return att > 0;
					}
					// 未翻面：翻面控1回合，但下次翻回时会分配2点伤害
					if (att < 0) {
						// 敌方残血容易被集火击杀，或威慑高时值得先翻面控住
						if (t.hp <= 2 || (get.threaten && get.threaten(t) >= 2)) return true;
						return p.hp >= 2;
					}
					// 友方若血量健康且局势需要补2点直伤，仅在极端残血敌方存在时考虑
					return false;
				})
				.forResult();
			event.result = {
				bool: Boolean(res?.bool),
				targets: res?.bool ? [target] : [],
			};
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (!target || !target.isIn()) return;
			await target.turnOver();
			if (target.isIn()) {
				target.storage.xu_weijia_mark = (target.storage.xu_weijia_mark || 0) + 1;
				target.syncStorage("xu_weijia_mark");
				target.addSkill("xu_weijia_mark");
				target.markSkill("xu_weijia_mark");
			}
		},
		group: ["xu_weijia_track"],
		subSkill: {
			track: {
				trigger: {
					global: "phaseBegin",
				},
				silent: true,
				forced: true,
				async content(event, trigger, player) {
					player.storage.xu_weijia_last = {
						round: game.roundNumber,
						player: trigger.player,
					};
				},
				sub: true,
				sourceSkill: "xu_weijia",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_weijia_mark: {
		audio: "xu_weijia",
		charlotte: true,
		forced: true,
		mark: true,
		marktext: "威",
		intro: {
			name: "威加",
			content(storage) {
				const n = (typeof storage === "number" && storage > 0 ? storage : 1) * 2;
				return `下次翻回正面时，分配${n}点伤害`;
			},
		},
		trigger: {
			player: "turnOverAfter",
		},
		filter(event, player) {
			return !player.isTurnedOver() && (player.storage.xu_weijia_mark || 0) > 0;
		},
		async content(event, trigger, player) {
			const times = player.storage.xu_weijia_mark || 1;
			delete player.storage.xu_weijia_mark;
			player.removeSkill("xu_weijia_mark");
			const totalDmg = times * 2;
			for (let i = 0; i < totalDmg; i++) {
				if (!player.isIn() || !game.countPlayer()) break;
				const res = await player
					.chooseTarget(`〖威加〗：选择一名角色对其造成1点伤害（剩余${totalDmg - i}点）`, true)
					.set("ai", t => {
						const p = _status.event.player;
						let eff = get.damageEffect(t, p, p);
						if (get.attitude(p, t) < 0) {
							if (t.hp <= 1) eff += 4;
							if (t.hasSkillTag("maixie")) eff -= 1.5;
						}
						return eff;
					})
					.forResult();
				if (res?.bool && res.targets?.[0] && res.targets[0].isIn()) {
					await res.targets[0].damage(1, player);
				}
			}
		},
	},

	// 虚群袁绍：吞吐（主公技）
	xu_tuntu: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		zhuSkill: true,
		enable: "phaseUse",
		marktext: "吞",
		intro: {
			name: "吞吐",
			content(storage, player) {
				const ids = Array.isArray(player.storage.xu_tuntu_cards) ? player.storage.xu_tuntu_cards : [];
				const cards = [];
				for (const t of game.filterPlayer(p => p !== player)) {
					for (const c of t.getCards("hej")) {
						if (ids.includes(c.cardid)) cards.push(c);
					}
				}
				return cards.length ? `可收回的武器牌：${get.translation(cards)}` : "当前无其他角色区域内的〖吞吐〗武器牌";
			},
		},
		filter(event, player) {
			if (!player.hasZhuSkill("xu_tuntu")) return false;
			const ids = Array.isArray(player.storage.xu_tuntu_cards) ? player.storage.xu_tuntu_cards : [];
			if (!ids.length) return false;
			const hasRecoverable = game.filterPlayer(p => p !== player).some(t =>
				t.getCards("hej").some(c => ids.includes(c.cardid))
			);
			return hasRecoverable && player.hasUseTarget({ name: "wanjian", isCard: true });
		},
		async content(event, trigger, player) {
			const ids = Array.isArray(player.storage.xu_tuntu_cards) ? player.storage.xu_tuntu_cards : [];
			const cards = [];
			for (const t of game.filterPlayer(p => p !== player)) {
				for (const c of t.getCards("hej")) {
					if (ids.includes(c.cardid)) cards.push(c);
				}
			}
			if (!cards.length) return;
			await player.gain(cards, "gain2");
			if (player.isIn() && player.hasUseTarget({ name: "wanjian", isCard: true })) {
				const vcard = { name: "wanjian", isCard: true };
				const targets = game.filterPlayer(t => t !== player && player.canUse(vcard, t));
				if (targets.length) {
					await player.useCard(vcard, targets);
				}
			}
		},
		group: ["xu_tuntu_equip"],
		subSkill: {
			equip: {
				audio: "xu_tuntu",
				trigger: {
					global: ["gameStart", "xuEnterStageAfter"],
				},
				forced: true,
				priority: 10,
				filter(event, player, name) {
					if (!player.hasZhuSkill("xu_tuntu")) return false;
					if (name === "gameStart") {
						return game.filterPlayer(t => t.group === "qun").length > 0;
					}
					return Boolean(event.player && event.player.isIn() && event.player.group === "qun");
				},
				async content(event, trigger, player) {
					const qunTargets =
						event.triggername === "gameStart"
							? game.filterPlayer(t => t.group === "qun").sortBySeat(player)
							: [trigger.player];
					if (!Array.isArray(player.storage.xu_tuntu_cards)) {
						player.storage.xu_tuntu_cards = [];
					}
					for (const t of qunTargets) {
						if (!t || !t.isIn()) continue;
						const weapon = get.cardPile2(c => get.subtype(c) === "equip1" && t.canUse(c, t));
						if (!weapon) continue;
						player.storage.xu_tuntu_cards.add(weapon.cardid);
						player.syncStorage("xu_tuntu_cards");
						player.markSkill("xu_tuntu");
						game.log(t, "因", player, "的", "#g〖吞吐〗", "使用了牌堆中的", weapon);
						await t.useCard(weapon, t, false);
					}
				},
				sub: true,
				sourceSkill: "xu_tuntu",
			},
		},
		ai: {
			order: 8.5,
			result: {
				player(player) {
					const vcard = { name: "wanjian", isCard: true };
					let eff = 0;
					for (const t of game.filterPlayer(p => p !== player)) {
						if (player.canUse(vcard, t)) {
							let e = get.effect(t, vcard, player, player);
							if (get.attitude(player, t) < 0 && t.countCards("h") <= 1) e += 1.5;
							if (get.attitude(player, t) > 0 && t.hp <= 1 && t.countCards("h") <= 1) e -= 3;
							eff += e;
						}
					}
					const ids = Array.isArray(player.storage.xu_tuntu_cards) ? player.storage.xu_tuntu_cards : [];
					for (const t of game.filterPlayer(p => p !== player)) {
						const att = get.attitude(player, t);
						for (const c of t.getCards("hej")) {
							if (!ids.includes(c.cardid)) continue;
							const val = get.value(c, player) * 0.4;
							eff += val + (att < 0 ? 1.5 : -1.0);
						}
					}
					return eff;
				},
			},
		},
	},

	// ==================== 群刘表：困宁 / 用术 ====================
	xu_kunning: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "宁",
		intro: {
			name: "困宁",
			markcount(storage, player) {
				const reduce = player.storage.xu_kunning_reduce || 0;
				return String(Math.max(0, 5 - reduce));
			},
			content(storage, player) {
				const all = game.filterPlayer();
				const eqs = all.map(p => p.countCards("e"));
				const minE = eqs.length ? Math.min(...eqs) : 0;
				const maxE = eqs.length ? Math.max(...eqs) : 0;
				const minNames = all.filter(p => p.countCards("e") === minE).map(p => get.translation(p)).join("、") || "无";
				const maxNames = all.filter(p => p.countCards("e") === maxE).map(p => get.translation(p)).join("、") || "无";
				const selfE = player.countCards("e");
				const ok = all.length >= 3 && selfE > minE && selfE < maxE;
				const reduce = player.storage.xu_kunning_reduce || 0;
				return `当前装备最少：${minNames}（${minE}张）<br>当前装备最多：${maxNames}（${maxE}张）<br>你的装备：${selfE}张（${ok ? "满足" : "不满足"}）<br>本回合已移动：${reduce}张，多摸值：${Math.max(0, 5 - reduce)}`;
			},
		},
		trigger: {
			player: "phaseBegin",
		},
		direct: true,
		filter(event, player) {
			return player.canMoveCard();
		},
		async content(event, trigger, player) {
			delete player.storage.xu_kunning_reduce;
			player.markSkill("xu_kunning");
			let moved = 0;
			while (player.isIn() && player.canMoveCard()) {
				const curBonus = Math.max(0, 5 - moved);
				const boolRes = await player
					.chooseBool(
						get.prompt("xu_kunning"),
						`移动场上一张牌，令本回合〖困宁〗多摸牌数减1（当前剩余多摸${curBonus}张）`
					)
					.set("kunningMoved", moved)
					.set("ai", () => {
						const evt = _status.event;
						const p = evt.player;
						const movedNow = evt.kunningMoved || 0;
						if (movedNow >= 4) return false;
						const all = game.filterPlayer();
						if (all.length < 3) return false;
						const eqs = all.map(t => t.countCards("e"));
						const minE = Math.min(...eqs);
						const maxE = Math.max(...eqs);
						const selfE = p.countCards("e");
						// 已满足既非最少也非最多，直接停手保留最大多摸值
						if (selfE > minE && selfE < maxE) return false;
						if (!p.canMoveCard(true)) return false;
						// 判断是否存在一次移动即可凑成中间态（或移动能给己方带来正收益）
						const remainBonus = 5 - (movedNow + 1);
						if (remainBonus <= 0) return false;
						const canBecomeMiddle =
							(selfE === minE && maxE >= minE + 2) ||
							(selfE === maxE && maxE >= minE + 2) ||
							(selfE === minE && selfE === maxE && all.some(t => t !== p && t.countCards("e") > 0));
						return canBecomeMiddle || remainBonus >= 3;
					})
					.forResult();
				if (!boolRes?.bool) break;
				const moveRes = await player.moveCard().forResult();
				if (!moveRes?.bool) break;
				moved++;
				player.storage.xu_kunning_reduce = moved;
				player.syncStorage("xu_kunning_reduce");
				player.markSkill("xu_kunning");
				player.logSkill("xu_kunning");
			}
		},
		group: ["xu_kunning_draw", "xu_kunning_clear"],
		subSkill: {
			draw: {
				audio: "xu_kunning",
				trigger: {
					player: "phaseDrawBegin2",
				},
				forced: true,
				filter(event, player) {
					if (event.numFixed) return false;
					const reduce = player.storage.xu_kunning_reduce || 0;
					if (5 - reduce <= 0) return false;
					const all = game.filterPlayer();
					if (all.length < 3) return false;
					const eqs = all.map(t => t.countCards("e"));
					const minE = Math.min(...eqs);
					const maxE = Math.max(...eqs);
					const selfE = player.countCards("e");
					return selfE > minE && selfE < maxE;
				},
				async content(event, trigger, player) {
					const reduce = player.storage.xu_kunning_reduce || 0;
					const bonus = Math.max(0, 5 - reduce);
					if (bonus > 0) {
						trigger.num += bonus;
					}
				},
				sub: true,
				sourceSkill: "xu_kunning",
			},
			clear: {
				trigger: {
					player: "phaseAfter",
				},
				silent: true,
				forced: true,
				async content(event, trigger, player) {
					delete player.storage.xu_kunning_reduce;
					player.markSkill("xu_kunning");
				},
				sub: true,
				sourceSkill: "xu_kunning",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_yongshu: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "术",
		intro: {
			name: "用术",
			content(storage, player) {
				const all = game.filterPlayer();
				const minHand = all.length ? Math.min(...all.map(p => p.countCards("h"))) : 0;
				const minNames = all.filter(p => p.countCards("h") === minHand).map(p => get.translation(p)).join("、") || "无";
				const used =
					typeof player.storage.xu_yongshu_usedPhase === "number" &&
					player.storage.xu_yongshu_usedPhase === game.phaseNumber;
				return `当前手牌最少：${minNames}（${minHand}张）${used ? "<br>本回合已发动" : ""}`;
			},
		},
		trigger: {
			target: "useCardToTarget",
		},
		filter(event, player) {
			if (
				typeof player.storage.xu_yongshu_usedPhase === "number" &&
				player.storage.xu_yongshu_usedPhase === game.phaseNumber
			) {
				return false;
			}
			const all = game.filterPlayer();
			if (!all.length) return false;
			const minHand = Math.min(...all.map(p => p.countCards("h")));
			return all.some(p => p.countCards("h") === minHand);
		},
		async cost(event, trigger, player) {
			const all = game.filterPlayer();
			const minHand = Math.min(...all.map(p => p.countCards("h")));
			const candidates = all.filter(p => p.countCards("h") === minHand);
			event.result = await player
				.chooseTarget(
					get.prompt("xu_yongshu"),
					`令手牌数最小的角色摸两张牌并替代你成为${get.translation(trigger.card)}的目标`,
					(card, p, target) => _status.event.yongshuCands.includes(target)
				)
				.set("yongshuCands", candidates)
				.set("yongshuCard", trigger.card)
				.set("yongshuSource", trigger.player)
				.set("ai", target => {
					const evt = _status.event;
					const p = evt.player;
					const card = evt.yongshuCard;
					const src = evt.yongshuSource;
					const selfEff = get.effect(p, card, src, p);
					const tgtEff = get.effect(target, card, src, p);
					if (target === p) {
						// 选自己：白摸2张牌，但目标不变；若此牌对自己有致命负收益且有敌方可替代则降低评分
						if (selfEff <= -3 && p.hp <= 2) return 0.5;
						return 4.5 + (selfEff >= 0 ? 1.5 : 0);
					}
					const att = get.attitude(p, target);
					const drawScore = att > 0 ? 3.8 : -3.2;
					let total = -selfEff + tgtEff + drawScore;
					// 避免把高伤害牌转移给濒死友方
					if (att > 0 && tgtEff < -1 && target.hp <= 1) total -= 6;
					return total;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			if (!target || !target.isIn()) return;
			player.storage.xu_yongshu_usedPhase = game.phaseNumber;
			const drawn = await target.draw(2).forResult();
			const parentEvt = trigger.getParent();
			if (target !== player && parentEvt && Array.isArray(parentEvt.targets)) {
				if (Array.isArray(parentEvt.triggeredTargets2)) {
					parentEvt.triggeredTargets2.remove(player);
				}
				parentEvt.targets.remove(player);
				if (!parentEvt.targets.includes(target)) {
					parentEvt.targets.push(target);
				}
				game.log(target, "替代", player, "成为了", trigger.card, "的目标");
			}
			const drawnCards = Array.isArray(drawn)
				? drawn
				: Array.isArray(drawn?.cards)
					? drawn.cards
					: [];
			const equipCards = drawnCards.filter(c => c && target.getCards("h").includes(c) && get.type(c) === "equip");
			for (const eq of equipCards) {
				if (!target.isIn() || !player.isIn() || !target.getCards("h").includes(eq)) continue;
				const slot = get.subtype(eq);
				if (slot && typeof player.hasEnabledSlot === "function" && !player.hasEnabledSlot(slot)) continue;
				const useRes = await target
					.chooseBool(
						target === player
							? `〖用术〗：是否使用${get.translation(eq)}？`
							: `〖用术〗：是否将${get.translation(eq)}对${get.translation(player)}使用？`
					)
					.set("yongshuOwner", player)
					.set("yongshuEq", eq)
					.set("ai", () => {
						const evt = _status.event;
						const owner = evt.yongshuOwner;
						const eqCard = evt.yongshuEq;
						if (get.attitude(evt.player, owner) <= 0) return false;
						const slot = get.subtype(eqCard);
						const curEq = slot ? owner.getEquip(slot) : null;
						if (curEq && get.value(curEq, owner) >= get.value(eqCard, owner)) return false;
						return true;
					})
					.forResult();
				if (useRes?.bool && target.isIn() && player.isIn() && target.getCards("h").includes(eq)) {
					await target.useCard(eq, player, false);
				}
			}
		},
		ai: {
			threaten: 1.5,
		},
	},

	// ==================== 群刘焉：运至 / 图射 ====================
	xu_yunzhi: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "运",
		init(player) {
			if (!player.storage.xu_yunzhi_state) {
				const all = game.filterPlayer();
				const maxHand = all.length ? Math.max(...all.map(p => p.countCards("h"))) : 0;
				const maxIds = all.filter(p => p.countCards("h") === maxHand).map(p => p.playerid);
				const initLeader = maxIds.length === 1 ? maxIds[0] : null;
				player.storage.xu_yunzhi_state = {
					leader: initLeader,
					changes: 0,
					participants: initLeader ? [initLeader] : [],
				};
			}
		},
		intro: {
			name: "运至",
			markcount(storage, player) {
				return String(player.storage.xu_yunzhi_state?.changes || 0);
			},
			content(storage, player) {
				const { maxHand, maxPlayers } = getDaxianStats();
				const maxNames = maxPlayers.length ? maxPlayers.map(p => get.translation(p)).join("、") : "无";
				const st = player.storage.xu_yunzhi_state;
				const leaderPlayer = st?.leader ? game.findPlayer(p => p.playerid === st.leader) : null;
				const leaderText = leaderPlayer ? get.translation(leaderPlayer) : "无（并列）";
				const partNames = st?.participants?.length
					? st.participants
							.map(id => game.findPlayer(p => p.playerid === id))
							.filter(Boolean)
							.map(p => get.translation(p))
							.join("、")
					: "无";
				return `当前手牌最多：${maxNames}（${maxHand}张）<br>当前领跑角色：${leaderText}<br>本回合变更次数：${st?.changes || 0}次<br>参与变更角色：${partNames}`;
			},
		},
		trigger: {
			global: "phaseEnd",
		},
		filter(event, player) {
			const st = player.storage.xu_yunzhi_state;
			if (!st || st.changes < 3) return false;
			if (st.participants.length === 2) {
				return st.participants.some(id => {
					const p = game.findPlayer(t => t.playerid === id);
					return p && p.isIn() && p !== player && p.countGainableCards(player, "he") > 0;
				});
			}
			return true;
		},
		async cost(event, trigger, player) {
			const st = player.storage.xu_yunzhi_state;
			const isTwo = st.participants.length === 2;
			const promptText = isTwo
				? "本回合手牌最多角色仅在两名角色间变更，是否获得其共三张牌？"
				: "本回合手牌最多角色已变更至少三次，是否摸三张牌？";
			event.result = await player
				.chooseBool(get.prompt("xu_yunzhi"), promptText)
				.set("yunzhiIsTwo", isTwo)
				.set("yunzhiParts", st.participants.slice())
				.set("ai", () => {
					const evt = _status.event;
					const p = evt.player;
					if (!evt.yunzhiIsTwo) return true;
					let enemyCards = 0;
					let allyCards = 0;
					for (const id of evt.yunzhiParts || []) {
						const t = game.findPlayer(x => x.playerid === id);
						if (!t || !t.isIn() || t === p) continue;
						const cnt = t.countGainableCards(p, "he");
						if (get.attitude(p, t) < 0) enemyCards += cnt;
						else allyCards += cnt;
					}
					return enemyCards > 0 || (allyCards > 0 && p.countCards("h") <= 1);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const st = player.storage.xu_yunzhi_state;
			if (!st || st.changes < 3) return;
			if (st.participants.length === 2) {
				const twoPlayers = st.participants
					.map(id => game.findPlayer(p => p.playerid === id))
					.filter(p => p && p.isIn() && p !== player && p.countGainableCards(player, "he") > 0);
				if (!twoPlayers.length) return;
				const allGainable = [];
				const dialogParts = [];
				for (const t of twoPlayers) {
					const hs = t.getGainableCards(player, "h");
					const es = t.getGainableCards(player, "e");
					if (!hs.length && !es.length) continue;
					allGainable.push(...hs, ...es);
					dialogParts.push(`<div class="text center">${get.translation(t)}</div>`);
					if (hs.length) dialogParts.push([hs, "blank"]);
					if (es.length) dialogParts.push([es, "card"]);
				}
				if (!allGainable.length) return;
				const pickCount = Math.min(3, allGainable.length);
				const btnRes = await player
					.chooseButton(
						[`〖运至〗：选择获得共${get.cnNumber(pickCount)}张牌`, ...dialogParts],
						pickCount,
						true
					)
					.set("ai", button => {
						const p = _status.event.player;
						const card = button.link;
						const owner = get.owner(card);
						const att = owner ? get.attitude(p, owner) : 0;
						const isEquip = get.position(card) === "e";
						const base = isEquip ? get.value(card, owner) + 2 : 5.5;
						if (att < 0) return base + 8 + (isEquip && get.subtype(card) === "equip2" ? 2 : 0);
						return -base - 4;
					})
					.forResult();
				const picked = btnRes?.bool && Array.isArray(btnRes.links) ? btnRes.links.filter(Boolean) : [];
				if (!picked.length) return;
				const byOwner = new Map();
				for (const c of picked) {
					const owner = get.owner(c);
					if (!owner || !owner.isIn()) continue;
					if (!byOwner.has(owner)) byOwner.set(owner, []);
					byOwner.get(owner).push(c);
				}
				for (const [owner, cards] of byOwner.entries()) {
					if (!player.isIn() || !owner.isIn() || !cards.length) continue;
					await player.gain(cards, owner, "giveAuto");
				}
			} else {
				await player.draw(3);
			}
		},
		group: ["xu_yunzhi_init", "xu_yunzhi_track"],
		subSkill: {
			init: {
				trigger: {
					global: "phaseBegin",
				},
				silent: true,
				forced: true,
				async content(event, trigger, player) {
					const all = game.filterPlayer();
					const maxHand = all.length ? Math.max(...all.map(p => p.countCards("h"))) : 0;
					const maxIds = all
						.filter(p => p.countCards("h") === maxHand)
						.map(p => p.playerid);
					const initLeader = maxIds.length === 1 ? maxIds[0] : null;
					player.storage.xu_yunzhi_state = {
						leader: initLeader,
						changes: 0,
						participants: initLeader ? [initLeader] : [],
					};
					player.syncStorage("xu_yunzhi_state");
					player.markSkill("xu_yunzhi");
				},
				sub: true,
				sourceSkill: "xu_yunzhi",
			},
			track: {
				trigger: {
					global: ["gainAfter", "loseAfter", "loseAsyncAfter", "dieAfter"],
				},
				silent: true,
				forced: true,
				filter(event, player) {
					if (event.name === "lose" && event.getParent("loseAsync", true)) return false;
					return Boolean(player.storage.xu_yunzhi_state);
				},
				async content(event, trigger, player) {
					const st = player.storage.xu_yunzhi_state;
					if (!st) return;
					const all = game.filterPlayer();
					if (!all.length) return;
					const maxHand = Math.max(...all.map(p => p.countCards("h")));
					const maxIds = all
						.filter(p => p.countCards("h") === maxHand)
						.map(p => p.playerid);
					if (maxIds.length === 1) {
						const curLeader = maxIds[0];
						if (!st.leader) {
							st.leader = curLeader;
							if (!st.participants.includes(curLeader)) st.participants.push(curLeader);
							player.syncStorage("xu_yunzhi_state");
							player.markSkill("xu_yunzhi");
						} else if (curLeader !== st.leader) {
							st.changes++;
							if (!st.participants.includes(st.leader)) st.participants.push(st.leader);
							if (!st.participants.includes(curLeader)) st.participants.push(curLeader);
							st.leader = curLeader;
							player.syncStorage("xu_yunzhi_state");
							player.markSkill("xu_yunzhi");
						}
					} else if (st.leader && !maxIds.includes(st.leader)) {
						// 原最大手牌角色掉出最大，且出现新的多人并列最大
						st.changes++;
						if (!st.participants.includes(st.leader)) st.participants.push(st.leader);
						for (const id of maxIds) {
							if (!st.participants.includes(id)) st.participants.push(id);
						}
						st.leader = null;
						player.syncStorage("xu_yunzhi_state");
						player.markSkill("xu_yunzhi");
					}
				},
				sub: true,
				sourceSkill: "xu_yunzhi",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_tushe: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		limited: true,
		skillAnimation: true,
		animationColor: "wood",
		enable: "phaseUse",
		marktext: "射",
		intro: {
			name: "图射",
			content(storage, player) {
				const w = player.storage.xu_tushe_watch;
				if (!w) return "本阶段未记录重置条件";
				return `本阶段失去其他【${get.translation(w.suit)}${get.strNumber(w.number)}】牌后重置〖图射〗`;
			},
		},
		filter(event, player) {
			if (player.storage.xu_tushe) return false;
			if (!ui.discardPile) return false;
			return Array.from(ui.discardPile.childNodes).some(
				c => get.type(c) === "trick" || get.type(c) === "delay"
			);
		},
		async content(event, trigger, player) {
			const tricks = ui.discardPile
				? Array.from(ui.discardPile.childNodes).filter(
						c => get.type(c) === "trick" || get.type(c) === "delay"
					)
				: [];
			if (!tricks.length) return;
			const btnRes = await player
				.chooseButton(["〖图射〗：选择获得弃牌堆中的一张锦囊牌", [tricks, "card"]], false)
				.set("ai", button => {
					const p = _status.event.player;
					const card = button.link;
					if (!card) return 0;
					const suit = get.suit(card, false);
					const num = get.number(card, false);
					const canReset = p
						.getCards("he")
						.some(c => c && c.cardid !== card.cardid && get.suit(c, false) === suit && get.number(c, false) === num);
					const useVal = p.getUseValue(card) || get.value(card, p);
					return useVal + (canReset ? 14 : 0);
				})
				.forResult();
			if (!btnRes?.bool || !btnRes.links?.length) return;
			const card = btnRes.links[0];
			player.awakenSkill("xu_tushe");
			player.storage.xu_tushe = true;
			await player.gain(card, "gain2");
			const phaseUseEvt = event.getParent("phaseUse", true);
			player.storage.xu_tushe_watch = {
				phaseUseEvt,
				cardid: card.cardid,
				suit: get.suit(card, false),
				number: get.number(card, false),
			};
			player.syncStorage("xu_tushe_watch");
			player.markSkill("xu_tushe");
			player.addTempSkill("xu_tushe_reset", "phaseUseAfter");
		},
		ai: {
			order: 7.5,
			result: {
				player(player) {
					if (!ui.discardPile) return 0;
					const tricks = Array.from(ui.discardPile.childNodes).filter(
						c => get.type(c) === "trick" || get.type(c) === "delay"
					);
					if (!tricks.length) return 0;
					const myCards = player.getCards("he");
					let bestScore = 0;
					for (const c of tricks) {
						const suit = get.suit(c, false);
						const num = get.number(c, false);
						const canReset = myCards.some(
							m => m && m.cardid !== c.cardid && get.suit(m, false) === suit && get.number(m, false) === num
						);
						const val = player.getUseValue(c) || get.value(c, player);
						const score = val + (canReset ? 12 : 0);
						if (score > bestScore) bestScore = score;
					}
					if (bestScore >= 12) return 3;
					if (bestScore >= 6.5 || player.hp <= 2 || player.countCards("h") <= 1) return 1.5;
					return 0;
				},
			},
		},
	},
	xu_tushe_reset: {
		charlotte: true,
		forced: true,
		silent: true,
		popup: false,
		trigger: {
			player: "loseAfter",
			global: "loseAsyncAfter",
		},
		filter(event, player, triggername) {
			if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
			if (!player.storage.xu_tushe) return false;
			const w = player.storage.xu_tushe_watch;
			if (!w) return false;
			const curPhaseUse = event.getParent("phaseUse", true);
			if (!curPhaseUse || (w.phaseUseEvt && curPhaseUse !== w.phaseUseEvt)) return false;
			const evtCards = event.getl?.(player)?.cards || (event.player === player ? event.cards : []) || [];
			return evtCards.some(
				c =>
					c &&
					c.cardid !== w.cardid &&
					get.suit(c, false) === w.suit &&
					get.number(c, false) === w.number
			);
		},
		async content(event, trigger, player) {
			player.restoreSkill("xu_tushe");
			delete player.storage.xu_tushe;
			delete player.storage.xu_tushe_watch;
			player.unmarkSkill("xu_tushe");
			player.removeSkill("xu_tushe_reset");
			game.log(player, "重置了", "#g〖图射〗");
		},
		onremove(player) {
			delete player.storage.xu_tushe_watch;
			player.unmarkSkill("xu_tushe");
		},
	},

	// ==================== 群刘虞：当义 / 魁致 ====================
	xu_dangyi: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "义",
		init(player) {
			if (!Array.isArray(player.storage.xu_dangyi_list)) {
				player.storage.xu_dangyi_list = [];
			}
		},
		intro: {
			name: "当义",
			markcount(storage, player) {
				const list = player.storage.xu_dangyi_list;
				return String(Array.isArray(list) ? list.length : 0);
			},
			content(storage, player) {
				const list = Array.isArray(player.storage.xu_dangyi_list) ? player.storage.xu_dangyi_list : [];
				if (!list.length) return "本回合失牌顺序：暂无";
				return `本回合失牌顺序：${list.map(p => get.translation(p)).join(" → ")}`;
			},
		},
		trigger: {
			global: "phaseEnd",
		},
		filter(event, player) {
			const list = player.storage.xu_dangyi_list;
			if (!Array.isArray(list) || !list.length) return false;
			const last = list[list.length - 1];
			return Boolean(last && last.isIn());
		},
		async cost(event, trigger, player) {
			const list = player.storage.xu_dangyi_list;
			const last = list[list.length - 1];
			const res = await player
				.chooseBool(get.prompt("xu_dangyi", last), `令本回合最后失去牌的${get.translation(last)}摸三张牌并开始传递`)
				.set("dangyiList", list.slice())
				.set("ai", () => {
					const evt = _status.event;
					const p = evt.player;
					const arr = evt.dangyiList || [];
					if (!arr.length) return false;
					let score = 0;
					for (let i = arr.length - 1; i >= 0; i--) {
						const cur = arr[i];
						if (!cur || !cur.isIn()) break;
						const att = get.attitude(p, cur);
						score += att > 0 ? 3 : -3;
						if (cur === p) break;
						// 若当前角色与刘虞敌对，预计不会帮刘虞往下传给刘虞的队友
						if (att <= 0) break;
						if (i - 1 >= 0 && arr[i - 1] && get.attitude(cur, arr[i - 1]) <= 0) break;
					}
					return score > 0;
				})
				.forResult();
			event.result = {
				bool: Boolean(res?.bool),
				targets: res?.bool ? [last] : [],
			};
		},
		async content(event, trigger, player) {
			const list = Array.isArray(player.storage.xu_dangyi_list) ? player.storage.xu_dangyi_list.slice() : [];
			if (!list.length) return;
			let idx = list.length - 1;
			while (idx >= 0) {
				const cur = list[idx];
				if (!cur || !cur.isIn()) break;
				await cur.draw(3);
				if (cur === player) break;
				const prevIdx = idx - 1;
				if (prevIdx < 0) break;
				const prev = list[prevIdx];
				if (!prev || !prev.isIn()) break;
				const passRes = await cur
					.chooseBool(`〖当义〗：是否令前一名失牌角色${get.translation(prev)}摸三张牌？`)
					.set("dangyiPrev", prev)
					.set("ai", () => {
						const evt = _status.event;
						return get.attitude(evt.player, evt.dangyiPrev) > 0;
					})
					.forResult();
				if (!passRes?.bool) break;
				idx = prevIdx;
			}
		},
		group: ["xu_dangyi_clear", "xu_dangyi_track"],
		subSkill: {
			clear: {
				trigger: {
					global: "phaseBegin",
				},
				silent: true,
				forced: true,
				async content(event, trigger, player) {
					player.storage.xu_dangyi_list = [];
					player.markSkill("xu_dangyi");
				},
				sub: true,
				sourceSkill: "xu_dangyi",
			},
			track: {
				trigger: {
					global: ["loseAfter", "loseAsyncAfter"],
				},
				silent: true,
				forced: true,
				filter(event, player) {
					if (event.name === "lose" && event.getParent("loseAsync", true)) return false;
					return true;
				},
				async content(event, trigger, player) {
					if (!Array.isArray(player.storage.xu_dangyi_list)) {
						player.storage.xu_dangyi_list = [];
					}
					const losers = [];
					if (trigger.name === "loseAsync") {
						for (const p of game.filterPlayer()) {
							if (trigger.getl?.(p)?.cards?.length) losers.push(p);
						}
					} else if (trigger.player && trigger.cards?.length) {
						losers.push(trigger.player);
					}
					for (const p of losers) {
						const arr = player.storage.xu_dangyi_list;
						if (arr[arr.length - 1] !== p) {
							arr.push(p);
						}
					}
					player.markSkill("xu_dangyi");
				},
				sub: true,
				sourceSkill: "xu_dangyi",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_kuizhi: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		locked: true,
		forced: true,
		marktext: "魁",
		intro: {
			name: "魁致",
			content(storage, player) {
				const list = Array.isArray(player.storage.xu_kuizhi_lastTargets)
					? player.storage.xu_kuizhi_lastTargets.filter(Boolean)
					: player.storage.xu_kuizhi_lastTarget
						? [player.storage.xu_kuizhi_lastTarget]
						: [];
				return list.length
					? `上个【杀】目标：${list.map(p => get.translation(p)).join("、")}`
					: "尚未记录上个【杀】目标";
			},
		},
		trigger: {
			player: "useCard",
		},
		filter(event, player) {
			return event.card?.name === "sha" && Array.isArray(event.targets) && event.targets.length > 0;
		},
		async content(event, trigger, player) {
			const curTargets = trigger.targets.filter(Boolean);
			const mainTarget = curTargets[0];
			let count = 4;
			const zhu =
				game.zhu && game.zhu.isIn()
					? game.zhu
					: game.findPlayer(p => p.identity === "zhu");
			const prevTargetsRaw = Array.isArray(player.storage.xu_kuizhi_lastTargets)
				? player.storage.xu_kuizhi_lastTargets
				: player.storage.xu_kuizhi_lastTarget
					? [player.storage.xu_kuizhi_lastTarget]
					: [];
			const prevTargets = prevTargetsRaw.filter(p => p && p.isIn()).sortBySeat(player);
			const excludedSet = new Set([zhu, ...prevTargets, player].filter(Boolean));
			const roles = [["主公", zhu]];
			for (const pt of prevTargets) {
				roles.push(["上个目标", pt]);
			}
			roles.push(["你", player]);
			for (const [label, actor] of roles) {
				if (!actor || !actor.isIn()) continue;
				const res = await actor
					.chooseBool(
						`〖魁致〗（${label}）：是否令${get.translation(player)}的此【杀】结算次数减1？（当前${count}次）`
					)
					.set("kuizhiTargets", curTargets)
					.set("kuizhiUser", player)
					.set("kuizhiCount", count)
					.set("ai", () => {
						const evt = _status.event;
						const p = evt.player;
						const tgts = (evt.kuizhiTargets || []).filter(t => t && t.isIn());
						if (!tgts.length || (evt.kuizhiCount || 4) <= 1) return false;
						let net = 0;
						for (const tgt of tgts) {
							const att = get.attitude(p, tgt);
							if (att > 0) net += tgt.hp <= 2 ? 4 : 2;
							else if (att < 0) net -= tgt.hp <= 2 ? 3 : 1.5;
						}
						return net > 0;
					})
					.forResult();
				if (res?.bool) {
					count = Math.max(1, count - 1);
					game.log(actor, "选择令", trigger.card, `结算次数减1（剩余${count}次）`);
				}
			}
			trigger.effectCount = (trigger.effectCount || 1) + (count - 1);

			// 其余角色（不含主公、上个目标、你）可以交给目标一张【闪】并摸两张牌
			const aliveTargets = curTargets.filter(t => t && t.isIn());
			if (aliveTargets.length) {
				const others = game
					.filterPlayer(p => !excludedSet.has(p) && !aliveTargets.includes(p))
					.sortBySeat(player);
				for (const helper of others) {
					const validTgts = aliveTargets.filter(t => t.isIn() && t !== helper);
					if (!helper.isIn() || !validTgts.length) continue;
					if (!helper.countCards("h", c => get.name(c, helper) === "shan")) continue;
					if (validTgts.length === 1) {
						const giveTgt = validTgts[0];
						const giveRes = await helper
							.chooseCard(
								"h",
								(card, p) => get.name(card, p) === "shan",
								`〖魁致〗：是否交给${get.translation(giveTgt)}一张【闪】并摸两张牌？`
							)
							.set("kuizhiTarget", giveTgt)
							.set("ai", card => {
								const evt = _status.event;
								const p = evt.player;
								const tgt = evt.kuizhiTarget;
								const att = get.attitude(p, tgt);
								if (att > 0) return 9 - get.value(card, p) + (tgt.hp <= 2 ? 2 : 0);
								if (att === 0) return p.countCards("h") <= 2 ? 6 - get.value(card, p) : 0;
								return 0;
							})
							.forResult();
						if (giveRes?.bool && giveRes.cards?.length) {
							await helper.give(giveRes.cards, giveTgt);
							if (helper.isIn()) await helper.draw(2);
						}
					} else {
						const giveRes = await helper
							.chooseCardTarget({
								position: "h",
								selectCard: 1,
								filterCard: (card, p) => get.name(card, p) === "shan",
								selectTarget: 1,
								filterTarget: (card, p, t) => _status.event.kuizhiGiveTargets.includes(t),
								prompt: "〖魁致〗：是否交给其中一名目标一张【闪】并摸两张牌？",
							})
							.set("kuizhiGiveTargets", validTgts)
							.set("ai1", card => 9 - get.value(card, _status.event.player))
							.set("ai2", target => {
								const p = _status.event.player;
								const att = get.attitude(p, target);
								if (att > 0) return att + (target.hp <= 2 ? 2 : 0);
								if (att === 0) return p.countCards("h") <= 2 ? 1 : 0;
								return 0;
							})
							.forResult();
						if (giveRes?.bool && giveRes.cards?.length && giveRes.targets?.[0]?.isIn()) {
							await helper.give(giveRes.cards, giveRes.targets[0]);
							if (helper.isIn()) await helper.draw(2);
						}
					}
				}
			}

			if (curTargets.length) {
				player.storage.xu_kuizhi_lastTargets = curTargets.slice();
				player.storage.xu_kuizhi_lastTarget = mainTarget;
				player.markSkill("xu_kuizhi");
			}
		},
		ai: {
			threaten: 1.7,
		},
	},

	// ==================== 虚汉伏完：蛊事 / 旋诈 ====================
	xu_gushi: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		locked: true,
		forced: true,
		mark: true,
		marktext: "蛊",
		intro: {
			name: "蛊事",
			content(storage, player) {
				const all = game.filterPlayer();
				if (!all.length) return "暂无角色";
				const maxH = Math.max(...all.map(p => p.countCards("h")));
				const maxHp = Math.max(...all.map(p => p.hp));
				const maxHNames = all.filter(p => p.countCards("h") === maxH).map(p => get.translation(p)).join("、");
				const maxHpNames = all.filter(p => p.hp === maxHp).map(p => get.translation(p)).join("、");
				return `当前手牌最多（${maxH}张）：${maxHNames}<br>当前体力最大（${maxHp}点）：${maxHpNames}`;
			},
		},
		getGushiSets(player) {
			const all = game.filterPlayer();
			const union = new Set();
			const maxHSet = new Set();
			const maxHpSet = new Set();
			if (player && player.isIn()) union.add(player);
			if (!all.length) return { union, maxHSet, maxHpSet };
			const maxH = Math.max(...all.map(p => p.countCards("h")));
			const maxHp = Math.max(...all.map(p => p.hp));
			for (const p of all) {
				if (p.countCards("h") === maxH) {
					maxHSet.add(p);
					union.add(p);
				}
				if (p.hp === maxHp) {
					maxHpSet.add(p);
					union.add(p);
				}
			}
			return { union, maxHSet, maxHpSet };
		},
		matchGushiPair(player, user, target, sets) {
			if (!user || !target || !target.isIn()) return false;
			if (user === target) {
				return (
					user === player &&
					sets.union.size === 1 &&
					sets.maxHSet.size === 1 &&
					sets.maxHpSet.size === 1 &&
					sets.maxHSet.has(user) &&
					sets.maxHpSet.has(user)
				);
			}
			return sets.union.has(user) && sets.union.has(target);
		},
		trigger: {
			global: "useCardAfter",
		},
		filter(event, player) {
			if (!event.player || !Array.isArray(event.targets) || !event.targets.length) return false;
			const info = get.info("xu_gushi");
			const sets = info.getGushiSets(player);
			return event.targets.some(
				t => info.matchGushiPair(player, event.player, t, sets) && t.countDiscardableCards(t, "he") > 0
			);
		},
		async content(event, trigger, player) {
			const info = get.info("xu_gushi");
			const sets = info.getGushiSets(player);
			const victims = trigger.targets
				.filter(t => info.matchGushiPair(player, trigger.player, t, sets) && t.countDiscardableCards(t, "he") > 0)
				.sortBySeat(player);
			for (const t of victims) {
				if (!t.isIn() || t.countDiscardableCards(t, "he") <= 0) continue;
				await t.chooseToDiscard("he", true, "〖蛊事〗：请弃置一张牌");
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_xuanzha: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		mark: true,
		marktext: "旋",
		intro: {
			name: "旋诈",
			content() {
				const turnCards = getTurnDiscardCards();
				const hasTao = turnCards.some(c => get.name(c, false) === "tao");
				const redInD = turnCards.filter(c => get.position(c, true) === "d" && get.color(c, false) === "red");
				return `本回合弃牌堆含【桃】：${hasTao ? "是" : "否"}<br>本回合进入弃牌堆牌数：${turnCards.length}（仍在弃牌堆的红牌：${redInD.length}张）`;
			},
		},
		trigger: {
			global: "phaseEnd",
		},
		direct: true,
		filter(event, player) {
			if (get.mode() !== "identity") return false;
			const zhu =
				game.zhu && game.zhu.isIn() && game.zhu.identity === "zhu"
					? game.zhu
					: game.findPlayer(p => p.identity === "zhu");
			if (!zhu || !zhu.isIn()) return false;
			const turnCards = getTurnDiscardCards();
			if (!turnCards.some(c => get.name(c, false) === "tao")) return false;
			return turnCards.some(
				c => get.position(c, true) === "d" && get.color(c, false) === "red" && zhu.hasUseTarget(c, true, false)
			);
		},
		async content(event, trigger, player) {
			if (get.mode() !== "identity") return;
			const zhu =
				game.zhu && game.zhu.isIn() && game.zhu.identity === "zhu"
					? game.zhu
					: game.findPlayer(p => p.identity === "zhu");
			if (!zhu || !zhu.isIn()) return;
			const turnCards = getTurnDiscardCards();
			if (!turnCards.some(c => get.name(c, false) === "tao")) return;
			const usableReds = turnCards.filter(
				c => get.position(c, true) === "d" && get.color(c, false) === "red" && zhu.hasUseTarget(c, true, false)
			);
			if (!usableReds.length) return;

			const btnRes = await zhu
				.chooseButton(["〖旋诈〗：是否使用本回合进入弃牌堆的一张红色牌？", [usableReds, "card"]], false)
				.set("xuanzhaOwner", player)
				.set("xuanzhaTurnCards", turnCards)
				.set("ai", button => {
					const evt = _status.event;
					const p = evt.player;
					const fuwan = evt.xuanzhaOwner;
					const seq = evt.xuanzhaTurnCards || [];
					const card = button.link;
					if (!card) return 0;
					let score = p.getUseValue(card, false) || get.value(card, p);
					const idx = seq.indexOf(card);
					if (idx >= 0 && fuwan && fuwan.isIn()) {
						const att = get.attitude(p, fuwan);
						let blackBonus = 0;
						for (const adjIdx of [idx - 1, idx + 1]) {
							const adj = seq[adjIdx];
							if (
								adj &&
								get.position(adj, true) === "d" &&
								get.color(adj, false) === "black" &&
								fuwan.hasUseTarget(adj, true, false)
							) {
								blackBonus += Math.max(2, fuwan.getUseValue(adj, false) || 3);
							}
						}
						if (att > 0) score += blackBonus * 0.7;
						else if (att < 0) score -= blackBonus * 0.85;
					}
					return score;
				})
				.forResult();
			if (!btnRes?.bool || !btnRes.links?.length) return;

			const chosenRed = btnRes.links[0];
			const redIdx = turnCards.indexOf(chosenRed);
			if (redIdx < 0 || get.position(chosenRed, true) !== "d") return;

			player.logSkill("xu_xuanzha", zhu);
			const useRes = await zhu.chooseUseTarget(chosenRed, false, false).forResult();
			if (!useRes?.bool || !player.isIn()) return;

			// 检查该红色牌在本回合弃牌堆序列两旁的黑色牌
			const adjacentBlacks = [];
			if (redIdx - 1 >= 0) adjacentBlacks.push(turnCards[redIdx - 1]);
			if (redIdx + 1 < turnCards.length) adjacentBlacks.push(turnCards[redIdx + 1]);
			const usableBlacks = adjacentBlacks.filter(
				c => c && get.position(c, true) === "d" && get.color(c, false) === "black" && player.hasUseTarget(c, true, false)
			);
			for (const bc of usableBlacks) {
				if (!player.isIn() || get.position(bc, true) !== "d") continue;
				if (!player.hasUseTarget(bc, true, false)) continue;
				await player.chooseUseTarget(bc, false, false);
			}
		},
		ai: {
			threaten: 1.5,
		},
	},

	// ==================== 虚公孙瓒：群驱 / 震翔 / 义从 ====================
	xu_qunqu: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		locked: true,
		enable: "phaseUse",
		slotList: [
			{ subtype: "equip1", skill: "xu_qunqu_e1", marktext: "武", name: "武器栏手牌" },
			{ subtype: "equip2", skill: "xu_qunqu_e2", marktext: "防", name: "防具栏手牌" },
			{ subtype: "equip3", skill: "xu_qunqu_e3", marktext: "加", name: "+1马栏手牌" },
			{ subtype: "equip4", skill: "xu_qunqu_e4", marktext: "减", name: "-1马栏手牌" },
			{ subtype: "equip5", skill: "xu_qunqu_e5", marktext: "宝", name: "宝物栏手牌" },
		],
		getSubtypeKey(eq) {
			const st = typeof eq === "string" ? eq : get.subtype(eq);
			return ["equip1", "equip2", "equip3", "equip4", "equip5"].includes(st) ? st : "equip5";
		},
		getSlotSkillByEquip(eq) {
			const st = get.info("xu_qunqu").getSubtypeKey(eq);
			const found = get.info("xu_qunqu").slotList.find(s => s.subtype === st);
			return found ? found.skill : "xu_qunqu_e5";
		},
		getMainHandCards(player) {
			if (!player) return [];
			const map = player.storage.xu_qunqu_map || {};
			return player.getCards("h", c => c && !map[c.cardid]);
		},
		getAllZoneCards(player) {
			if (!player) return [];
			const map = player.storage.xu_qunqu_map || {};
			return player.getCards("h", c => c && Boolean(map[c.cardid]));
		},
		getZoneCards(player, eq) {
			if (!player || !eq) return [];
			const key = get.info("xu_qunqu").getSubtypeKey(eq);
			const map = player.storage.xu_qunqu_map || {};
			return player.getCards("h", c => c && map[c.cardid] === key);
		},
		getSlotCards(player, slotSkill) {
			if (!player || !slotSkill) return [];
			const info = get.info("xu_qunqu");
			const found = info.slotList.find(s => s.skill === slotSkill);
			if (!found) return [];
			const map = player.storage.xu_qunqu_map || {};
			return player.getCards("h", c => c && map[c.cardid] === found.subtype);
		},
		renderSlotMark(dialog, player, slotSkill) {
			const cards = get.info("xu_qunqu").getSlotCards(player, slotSkill);
			if (!cards.length) return;
			const viewer = game.me;
			const canSeeAll = Boolean(
				player.isUnderControl(true) ||
				(viewer && typeof viewer.hasSkillTag === "function" && viewer.hasSkillTag("viewHandcard", null, player, true))
			);
			const visibleCards = canSeeAll
				? cards
				: cards.filter(c => viewer && typeof c.isKnownBy === "function" && c.isKnownBy(viewer));
			if (visibleCards.length) {
				dialog.addSmall([visibleCards, "card"]);
			}
		},
		syncSlotMarks(player, skipEmptySlotCleanup) {
			if (!player || !player.isIn()) return;
			const info = get.info("xu_qunqu");
			const map = player.storage.xu_qunqu_map || {};
			const allSlots = info.slotList.map(s => s.skill);
			const activeSubtypes = new Set(player.getCards("e").map(eq => info.getSubtypeKey(eq)));
			for (const c of player.getCards("h")) {
				if (!c) continue;
				const mapped = c.cardid ? map[c.cardid] : null;
				if (mapped && !skipEmptySlotCleanup && !activeSubtypes.has(mapped)) {
					delete map[c.cardid];
					if (typeof c.removeGaintag === "function") {
						for (const sk of allSlots) c.removeGaintag(sk);
					}
				} else if (!mapped && typeof c.removeGaintag === "function") {
					for (const sk of allSlots) {
						if (c.hasGaintag && c.hasGaintag(sk)) c.removeGaintag(sk);
					}
				}
			}
			for (const s of info.slotList) {
				const cnt = info.getSlotCards(player, s.skill).length;
				if (cnt > 0) {
					if (!player.hasSkill(s.skill)) player.addSkill(s.skill);
					player.markSkill(s.skill);
					if (typeof player.updateMark === "function") player.updateMark(s.skill);
				} else {
					if (player.marks?.[s.skill]) player.unmarkSkill(s.skill);
					if (player.hasSkill(s.skill)) player.removeSkill(s.skill);
				}
			}
		},
		silentStoreCards(player, cards, eq) {
			if (!player || !Array.isArray(cards) || !cards.length || !eq) return;
			const info = get.info("xu_qunqu");
			const key = info.getSubtypeKey(eq);
			const slotSkill = info.getSlotSkillByEquip(key);
			const allSlots = info.slotList.map(s => s.skill);
			if (!player.storage.xu_qunqu_map) player.storage.xu_qunqu_map = {};
			for (const c of cards) {
				if (!c?.cardid) continue;
				player.storage.xu_qunqu_map[c.cardid] = key;
				if (typeof c.removeGaintag === "function") {
					for (const sk of allSlots) c.removeGaintag(sk);
				}
				if (typeof c.addGaintag === "function") c.addGaintag(slotSkill);
			}
			info.syncSlotMarks(player);
		},
		silentTakeCards(player, cards) {
			if (!player || !Array.isArray(cards) || !cards.length) return;
			const info = get.info("xu_qunqu");
			const allSlots = info.slotList.map(s => s.skill);
			for (const c of cards) {
				if (!c) continue;
				if (c.cardid && player.storage.xu_qunqu_map) delete player.storage.xu_qunqu_map[c.cardid];
				if (typeof c.removeGaintag === "function") {
					for (const sk of allSlots) c.removeGaintag(sk);
				}
			}
			info.syncSlotMarks(player);
		},
		filter(event, player) {
			const info = get.info("xu_qunqu");
			const eqs = player.getCards("e");
			const limit = Math.max(0, player.getHandcardLimit());
			const canStore =
				info.getMainHandCards(player).length > 0 &&
				eqs.some(eq => info.getZoneCards(player, eq).length < limit);
			const canTake = info.getAllZoneCards(player).length > 0;
			return canStore || canTake;
		},
		async content(event, trigger, player) {
			const info = get.info("xu_qunqu");
			const eqs = player.getCards("e");
			const limit = Math.max(0, player.getHandcardLimit());
			const mainHands = info.getMainHandCards(player);
			const storeEqs = eqs.filter(eq => info.getZoneCards(player, eq).length < limit);
			const canStore = mainHands.length > 0 && storeEqs.length > 0;
			const zoneCards = info.getAllZoneCards(player);
			const canTake = zoneCards.length > 0;
			if (!canStore && !canTake) return;

			let action = canStore ? "存入额外手牌区" : "取出到主手牌区";
			if (canStore && canTake) {
				const ctrlRes = await player
					.chooseControl("存入额外手牌区", "取出到主手牌区", "cancel2")
					.set("prompt", "〖群驱〗：选择操作")
					.set("ai", () => {
						const p = _status.event.player;
						if (get.info("xu_qunqu").getMainHandCards(p).length > 0 && get.info("xu_zhenxiang")?.canStillUse?.(p)) {
							return "存入额外手牌区";
						}
						return "cancel2";
					})
					.forResult();
				if (!ctrlRes?.control || ctrlRes.control === "cancel2") return;
				action = ctrlRes.control;
			}

			if (action === "存入额外手牌区") {
				let chosenEq = storeEqs[0];
				if (storeEqs.length > 1) {
					const eqRes = await player
						.chooseButton(["〖群驱〗：选择要存入的装备额外手牌区", [storeEqs, "card"]], false)
						.set("ai", button => {
							const p = _status.event.player;
							const eq = button.link;
							const info2 = get.info("xu_qunqu");
							const free = Math.max(0, p.getHandcardLimit()) - info2.getZoneCards(p, eq).length;
							const st = get.subtype(eq);
							// 优先存进坐骑/防具等更稳固且空位足的装备栏
							const slotWeight = st === "equip3" || st === "equip4" ? 2 : st === "equip2" ? 1.5 : 1;
							return free * 2 + slotWeight;
						})
						.forResult();
					if (!eqRes?.bool || !eqRes.links?.length) return;
					chosenEq = eqRes.links[0];
				}
				const curZone = info.getZoneCards(player, chosenEq);
				const free = Math.max(0, limit - curZone.length);
				const maxPick = Math.min(free, mainHands.length);
				if (maxPick <= 0) return;
				const cardRes = await player
					.chooseCard(
						"h",
						[1, maxPick],
						false,
						`〖群驱〗：选择至多${maxPick}张主手牌放入【${get.translation(chosenEq)}】额外手牌区`,
						card => _status.event.qunquMainHands.includes(card)
					)
					.set("qunquMainHands", mainHands)
					.set("ai", () => {
						const p = _status.event.player;
						if (get.info("xu_zhenxiang")?.canStillUse?.(p)) return 10;
						return 0;
					})
					.forResult();
				if (!cardRes?.bool || !cardRes.cards?.length) return;
				info.silentStoreCards(player, cardRes.cards, chosenEq);
			} else {
				const dialogParts = [];
				for (const eq of eqs) {
					const zc = info.getZoneCards(player, eq);
					if (!zc.length) continue;
					dialogParts.push([zc, "card"]);
				}
				if (!dialogParts.length) return;
				const takeRes = await player
					.chooseButton(["〖群驱〗：选择要取回主手牌区的牌", ...dialogParts], [1, zoneCards.length], false)
					.set("ai", () => 0)
					.forResult();
				if (!takeRes?.bool || !takeRes.links?.length) return;
				info.silentTakeCards(player, takeRes.links);
			}
		},
		group: ["xu_qunqu_eq_lose", "xu_qunqu_steal"],
		subSkill: {
			eq_lose: {
				charlotte: true,
				forced: true,
				silent: true,
				trigger: {
					player: "loseAfter",
					global: "loseAsyncAfter",
				},
				filter(event, player, triggername) {
					if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
					const l = event.getl?.(player);
					if (l) {
						const hasEquipLose = Array.isArray(l.es) && l.es.length > 0;
						const hasHandLose = Array.isArray(l.hs) && l.hs.length > 0;
						if (hasEquipLose || hasHandLose) return true;
					}
					return Boolean(event.player === player && Array.isArray(event.cards) && event.cards.length > 0);
				},
				async content(event, trigger, player) {
					const l = trigger.getl?.(player);
					const info = get.info("xu_qunqu");
					const map = player.storage.xu_qunqu_map || {};
					const allSlots = info.slotList.map(s => s.skill);
					const lostHands = l?.hs || [];
					for (const c of lostHands) {
						if (!c) continue;
						if (c.cardid) delete map[c.cardid];
						if (typeof c.removeGaintag === "function") {
							for (const sk of allSlots) c.removeGaintag(sk);
						}
					}
					if (!trigger.swapEquip) {
						const lostEquips =
							Array.isArray(l?.es) && l.es.length
								? l.es
								: trigger.player === player && Array.isArray(trigger.cards)
									? trigger.cards.filter(c => get.type(c) === "equip")
									: [];
						if (lostEquips.length) {
							const back = [];
							for (const eq of lostEquips) {
								const key = info.getSubtypeKey(eq);
								const stillHasSameSlot = player.getCards("e", e => info.getSubtypeKey(e) === key).length > 0;
								if (stillHasSameSlot) continue;
								for (const c of info.getZoneCards(player, key)) {
									if (!back.includes(c)) back.push(c);
								}
							}
							if (back.length && player.isIn()) {
								info.silentTakeCards(player, back);
								return;
							}
						}
					}
					info.syncSlotMarks(player, Boolean(trigger.swapEquip));
				},
				sub: true,
				sourceSkill: "xu_qunqu",
			},
			steal: {
				audio: "xu_qunqu",
				charlotte: true,
				forced: true,
				trigger: {
					global: "loseAfter",
				},
				filter(event, player) {
					if (!event.swapEquip || !event.player || event.player === player) return false;
					if (!Array.isArray(event.cards) || !event.cards.length) return false;
					return event.cards.some(c => c && (get.position(c, true) === "d" || get.position(c, true) === "o"));
				},
				async content(event, trigger, player) {
					const cards = trigger.cards.filter(
						c => c && (get.position(c, true) === "d" || get.position(c, true) === "o")
					);
					if (!cards.length || !player.isIn()) return;
					await player.gain(cards, "gain2");
					for (const eq of cards) {
						if (!player.isIn() || !player.getCards("h").includes(eq)) continue;
						const slot = get.subtype(eq);
						if (slot && typeof player.hasEnabledSlot === "function" && !player.hasEnabledSlot(slot)) continue;
						await player.equip(eq);
					}
				},
				sub: true,
				sourceSkill: "xu_qunqu",
			},
		},
		ai: {
			order: 9.5,
			result: {
				player(player) {
					const info = get.info("xu_qunqu");
					const mainCount = info.getMainHandCards(player).length;
					if (!mainCount) return 0;
					if (!get.info("xu_zhenxiang")?.canStillUse?.(player)) return 0;
					const limit = Math.max(0, player.getHandcardLimit());
					const totalFree = player
						.getCards("e")
						.reduce((sum, eq) => sum + Math.max(0, limit - info.getZoneCards(player, eq).length), 0);
					return totalFree >= mainCount ? 3 : 0;
				},
			},
			threaten: 1.6,
		},
	},
	xu_qunqu_e1: {
		charlotte: true,
		marktext: "武",
		intro: {
			name: "武器栏手牌",
			markcount(storage, player) {
				return String(get.info("xu_qunqu").getSlotCards(player, "xu_qunqu_e1").length);
			},
			mark(dialog, storage, player) {
				get.info("xu_qunqu").renderSlotMark(dialog, player, "xu_qunqu_e1");
			},
		},
	},
	xu_qunqu_e2: {
		charlotte: true,
		marktext: "防",
		intro: {
			name: "防具栏手牌",
			markcount(storage, player) {
				return String(get.info("xu_qunqu").getSlotCards(player, "xu_qunqu_e2").length);
			},
			mark(dialog, storage, player) {
				get.info("xu_qunqu").renderSlotMark(dialog, player, "xu_qunqu_e2");
			},
		},
	},
	xu_qunqu_e3: {
		charlotte: true,
		marktext: "加",
		intro: {
			name: "+1马栏手牌",
			markcount(storage, player) {
				return String(get.info("xu_qunqu").getSlotCards(player, "xu_qunqu_e3").length);
			},
			mark(dialog, storage, player) {
				get.info("xu_qunqu").renderSlotMark(dialog, player, "xu_qunqu_e3");
			},
		},
	},
	xu_qunqu_e4: {
		charlotte: true,
		marktext: "减",
		intro: {
			name: "-1马栏手牌",
			markcount(storage, player) {
				return String(get.info("xu_qunqu").getSlotCards(player, "xu_qunqu_e4").length);
			},
			mark(dialog, storage, player) {
				get.info("xu_qunqu").renderSlotMark(dialog, player, "xu_qunqu_e4");
			},
		},
	},
	xu_qunqu_e5: {
		charlotte: true,
		marktext: "宝",
		intro: {
			name: "宝物栏手牌",
			markcount(storage, player) {
				return String(get.info("xu_qunqu").getSlotCards(player, "xu_qunqu_e5").length);
			},
			mark(dialog, storage, player) {
				get.info("xu_qunqu").renderSlotMark(dialog, player, "xu_qunqu_e5");
			},
		},
	},
	xu_zhenxiang: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		enable: "phaseUse",
		mark: true,
		marktext: "翔",
		intro: {
			name: "震翔",
			markcount(storage, player) {
				const used = get.info("xu_zhenxiang").getPhaseUsedCount(player);
				return `${used}/3`;
			},
			content(storage, player) {
				const info = get.info("xu_zhenxiang");
				const used = info.getPhaseUsedCount(player);
				const nextX = used + 1;
				const cands = used < 3 ? info.getEligibleCards(nextX) : [];
				return `本阶段已发动：${used}/3次<br>下次发动需伤害/响应 ≥ ${nextX}<br>当前弃牌堆符合条件牌数：${cands.length}张`;
			},
		},
		getStats() {
			if (!game._xu_zhenxiang_stats) {
				game._xu_zhenxiang_stats = { shaDmg: {}, shanResp: {} };
			}
			return game._xu_zhenxiang_stats;
		},
		getPhaseUsedCount(player) {
			const phaseEvt = _status.event?.getParent?.("phaseUse", true);
			const rec = player.storage.xu_zhenxiang_used;
			if (!rec || !phaseEvt || rec.phaseEvt !== phaseEvt) return 0;
			return rec.count || 0;
		},
		getEligibleCards(x) {
			if (!ui.discardPile) return [];
			const stats = get.info("xu_zhenxiang").getStats();
			return Array.from(ui.discardPile.childNodes).filter(c => {
				if (!c || !c.cardid) return false;
				const name = get.name(c, false);
				if (name === "sha") return (stats.shaDmg[c.cardid] || 0) >= x;
				if (name === "shan") return (stats.shanResp[c.cardid] || 0) >= x;
				return false;
			});
		},
		canStillUse(player) {
			const used = get.info("xu_zhenxiang").getPhaseUsedCount(player);
			if (used >= 3) return false;
			return get.info("xu_zhenxiang").getEligibleCards(used + 1).length > 0;
		},
		filter(event, player) {
			const mainHands = get.info("xu_qunqu")?.getMainHandCards
				? get.info("xu_qunqu").getMainHandCards(player)
				: player.getCards("h");
			if (mainHands.length > 0) return false;
			const used = get.info("xu_zhenxiang").getPhaseUsedCount(player);
			if (used >= 3) return false;
			return get.info("xu_zhenxiang").getEligibleCards(used + 1).length > 0;
		},
		async content(event, trigger, player) {
			const info = get.info("xu_zhenxiang");
			const phaseEvt = event.getParent("phaseUse", true);
			const used = info.getPhaseUsedCount(player);
			if (used >= 3) return;
			const x = used + 1;
			const cands = info.getEligibleCards(x);
			if (!cands.length) return;
			const btnRes = await player
				.chooseButton([`〖震翔〗（第${x}次，需≥${x}）：选择获得弃牌堆中的一张牌`, [cands, "card"]], false)
				.set("zhenxiangX", x)
				.set("ai", button => {
					const evt = _status.event;
					const p = evt.player;
					const c = button.link;
					if (!c) return 0;
					const name = get.name(c, false);
					const stats = get.info("xu_zhenxiang").getStats();
					const statVal = name === "sha" ? stats.shaDmg[c.cardid] || 0 : stats.shanResp[c.cardid] || 0;
					let score = p.getUseValue(c) || get.value(c, p);
					// 低次数优先拿刚好达标的牌，把高累计伤害/响应的牌留给后续 X=2/3 拿满三次
					const curX = evt.zhenxiangX || 1;
					if (curX < 3 && statVal > curX) {
						score -= Math.min(4, (statVal - curX) * 1.8);
					}
					if (name === "sha") {
						if (p.getCardUsable("sha") > 0 && p.hasUseTarget(c)) score += 2;
					} else if (name === "shan") {
						if (p.hp <= 2 && p.countCards("h", card => get.name(card, p) === "shan") === 0) score += 2.5;
					}
					return score;
				})
				.forResult();
			if (!btnRes?.bool || !btnRes.links?.length) return;
			player.storage.xu_zhenxiang_used = { phaseEvt, count: x };
			player.markSkill("xu_zhenxiang");
			await player.gain(btnRes.links[0], "gain2");
		},
		group: ["xu_zhenxiang_track"],
		subSkill: {
			track: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					global: ["damageEnd", "useCard", "respond"],
				},
				filter(event, player, triggername) {
					if (!event.card) return false;
					if (triggername === "damageEnd") return event.card.name === "sha" && (event.num || 0) > 0;
					return event.card.name === "shan";
				},
				async content(event, trigger, player) {
					const stats = get.info("xu_zhenxiang").getStats();
					const cards = Array.isArray(trigger.cards) && trigger.cards.length ? trigger.cards : [trigger.card];
					if (event.triggername === "damageEnd") {
						const dmg = trigger.num || 1;
						for (const c of cards) {
							if (c && c.cardid && get.name(c, false) === "sha") {
								stats.shaDmg[c.cardid] = (stats.shaDmg[c.cardid] || 0) + dmg;
							}
						}
					} else {
						for (const c of cards) {
							if (c && c.cardid && get.name(c, false) === "shan") {
								stats.shanResp[c.cardid] = (stats.shanResp[c.cardid] || 0) + 1;
							}
						}
					}
				},
				sub: true,
				sourceSkill: "xu_zhenxiang",
			},
		},
		ai: {
			order: 8.5,
			result: {
				player: 2,
			},
			threaten: 1.6,
		},
	},
	xu_yicong: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		locked: true,
		forced: true,
		trigger: {
			global: "gameStart",
			player: "enterGame",
		},
		filter(event, player) {
			return !player.storage.xu_yicong_done;
		},
		async content(event, trigger, player) {
			player.storage.xu_yicong_done = true;
			const createdHorses = [
				{ subtype: "equip4", name: "chitu", suit: "heart", number: 5 },
				{ subtype: "equip3", name: "dilu", suit: "club", number: 5 },
			];
			for (const h of createdHorses) {
				if (!player.isIn()) break;
				if (typeof player.hasEnabledSlot === "function" && !player.hasEnabledSlot(h.subtype)) continue;
				const horse = game.createCard2(h.name, h.suit, h.number);
				if (horse) {
					await player.equip(horse);
				}
			}
		},
		ai: {
			threaten: 1.4,
		},
	},
	// 虚群诸葛亮 - 荡破 / 入握 / 畏我
	xu_dangpo: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		trigger: {
			player: "phaseEnd",
		},
		filter(event, player) {
			return player.canMoveCard();
		},
		getClockwisePath(from, to) {
			const path = [];
			if (!from || !to || from === to) return path;
			let cur = from.next;
			let guard = 0;
			const maxSteps = game.players.length + 2;
			while (cur && cur !== to && guard++ < maxSteps) {
				if (cur !== from && cur.isIn()) path.push(cur);
				cur = cur.next;
			}
			return path;
		},
		async content(event, trigger, player) {
			const helper = get.info("xu_dangpo");
			const tgtRes = await player
				.chooseTarget(2, "〖荡破〗：移动场上一张牌（先选起点，再选终点），对顺时针路径上的角色各造成1点火焰伤害", (card, p, target) => {
					if (ui.selected.targets.length === 0) {
						return game.hasPlayer(cur => {
							if (cur === target) return false;
							const js = target.getCards("j");
							if (js.some(jc => cur.canAddJudge(jc))) return true;
							const es = target.getCards("e");
							if (!cur.isMin() && es.some(ec => cur.canEquip(ec, false))) return true;
							return false;
						});
					}
					const from = ui.selected.targets[0];
					if (target === from) return false;
					const js = from.getCards("j");
					if (js.some(jc => target.canAddJudge(jc))) return true;
					const es = from.getCards("e");
					if (!target.isMin() && es.some(ec => target.canEquip(ec, false))) return true;
					return false;
				})
				.set("complexTarget", true)
				.set("ai", target => {
					const p = get.player();
					const h = get.info("xu_dangpo");
					const evalMove = (from, dest) => {
						const js = from.getCards("j").filter(jc => dest.canAddJudge(jc));
						const es = !dest.isMin() ? from.getCards("e").filter(ec => dest.canEquip(ec, false)) : [];
						if (!js.length && !es.length) return -999;
						const path = h.getClockwisePath(from, dest);
						let score = 0;
						for (const mid of path) {
							let dmg = get.damageEffect(mid, p, p, "fire");
							if (get.attitude(p, mid) > 0 && mid.hp <= 1) dmg -= 4;
							if (get.attitude(p, mid) < 0 && mid.hp <= 1) dmg += 2.5;
							score += dmg;
						}
						let bestCardDelta = -999;
						const attFrom = get.attitude(p, from);
						const attDest = get.attitude(p, dest);
						for (const jc of js) {
							const delta = get.effect(dest, jc, p, p) - get.effect(from, jc, p, p);
							const fallback = attFrom > 0 && attDest < 0 ? 3 : attFrom < 0 && attDest > 0 ? -3 : 0;
							const v = Number.isFinite(delta) && delta !== 0 ? delta : fallback;
							if (v > bestCardDelta) bestCardDelta = v;
						}
						for (const ec of es) {
							const val = get.equipValue(ec, dest) * (attDest > 0 ? 1 : attDest < 0 ? -1 : 0) * 0.45
								- get.equipValue(ec, from) * (attFrom > 0 ? 1 : attFrom < 0 ? -1 : 0) * 0.45;
							if (val > bestCardDelta) bestCardDelta = val;
						}
						if (bestCardDelta > -999) score += bestCardDelta;
						return score;
					};
					if (ui.selected.targets.length === 0) {
						let best = -5;
						game.countPlayer(dest => {
							if (dest === target) return;
							const sc = evalMove(target, dest);
							if (sc > best) best = sc;
						});
						return best;
					}
					return evalMove(ui.selected.targets[0], target);
				})
				.forResult();
			if (!tgtRes?.bool || !tgtRes.targets || tgtRes.targets.length < 2) return;
			const [from, to] = tgtRes.targets;
			const es = from.getCards("e").filter(c => !to.isMin() && to.canEquip(c, false));
			const js = from.getCards("j").filter(c => to.canAddJudge(c));
			if (!es.length && !js.length) return;
			let chosenCard = null;
			if (es.length + js.length === 1) {
				chosenCard = es[0] || js[0];
			} else {
				const dialogArgs = ["〖荡破〗：请选择要移动的牌"];
				if (es.length) {
					dialogArgs.push('<div class="text center">装备区</div>');
					dialogArgs.push([es, "vcard"]);
				}
				if (js.length) {
					dialogArgs.push('<div class="text center">判定区</div>');
					dialogArgs.push([js, "vcard"]);
				}
				const btnRes = await player
					.chooseButton(dialogArgs, true)
					.set("fromP", from)
					.set("toP", to)
					.set("ai", btn => {
						const ev = get.event();
						const p = get.player();
						const c = btn.link;
						const attFrom = get.attitude(p, ev.fromP);
						const attTo = get.attitude(p, ev.toP);
						if (get.position(c) === "j") {
							const delta = get.effect(ev.toP, c, p, p) - get.effect(ev.fromP, c, p, p);
							if (Number.isFinite(delta) && delta !== 0) return delta + 4;
							return attFrom > 0 && attTo < 0 ? 12 : -5;
						}
						const toScore = get.equipValue(c, ev.toP) * (attTo > 0 ? 1 : attTo < 0 ? -1 : 0);
						const fromScore = get.equipValue(c, ev.fromP) * (attFrom > 0 ? 1 : attFrom < 0 ? -1 : 0);
						return toScore - fromScore;
					})
					.forResult();
				if (!btnRes?.bool || !btnRes.links?.length) return;
				chosenCard = btnRes.links[0];
			}
			if (!chosenCard) return;
			const isEquip = from
				.getCards("e")
				.some(c => c === chosenCard || (chosenCard.cardid && c.cardid === chosenCard.cardid));
			if (isEquip) {
				await to.equip(chosenCard);
			} else {
				const judgeCards =
					get.itemtype(chosenCard) === "card"
						? chosenCard.isViewAsCard
							? chosenCard[chosenCard.cardSymbol]?.cards || [chosenCard]
							: [chosenCard]
						: Array.isArray(chosenCard.cards) && chosenCard.cards.length
							? chosenCard.cards
							: [chosenCard];
				await to.addJudge(chosenCard, judgeCards);
			}
			game.log(player, "发动了", "#g〖荡破〗", "，将", from, "的", chosenCard, "移动给了", to);
			const path = helper.getClockwisePath(from, to);
			for (const mid of path) {
				if (mid.isIn()) {
					await mid.damage(1, "fire", player);
				}
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_ruwo: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		group: ["xu_ruwo_reset"],
		marktext: "握",
		intro: {
			name: "入握",
			content(storage, player) {
				const pending = player.storage.xu_ruwo_pending;
				if (!Array.isArray(pending)) return "当前无待结算状态";
				if (!pending.length) return "已全部执行（重置时无未执行项）";
				const labelMap = { hidden: "隐匿", link: "横置", turn: "翻面" };
				return `武将牌重置时，令所有其他角色执行：${pending.map(k => labelMap[k] || k).join("、")}`;
			},
		},
		trigger: {
			player: "phaseBegin",
		},
		getAvailableOptions(player) {
			const opts = [];
			if (!player.isUnseen(0)) opts.push("hidden");
			opts.push("link", "turn");
			return opts;
		},
		async applyOption(target, opt) {
			if (opt === "hidden") {
				if (!target.isUnseen(0)) {
					if (!target.storage.xu_ruwo_savedRaw) {
						target.storage.xu_ruwo_savedRaw = {
							hasHp: "rawHp" in target.storage,
							hp: target.storage.rawHp,
							hasMax: "rawMaxHp" in target.storage,
							maxHp: target.storage.rawMaxHp,
						};
					}
					// 防止外部强行调用 showCharacter 时因身份局无 rawHp/rawMaxHp 把 hp 算成 NaN
					if (typeof target.storage.rawHp !== "number") {
						target.storage.rawHp = target.hp - target.maxHp + 1;
					}
					if (typeof target.storage.rawMaxHp !== "number") {
						target.storage.rawMaxHp = 1;
					}
					game.broadcastAll(t => t.classList.add("unseen"), target);
					target.storage.xu_ruwo_hidden_phase = target.phaseNumber;
					if (!target.hasSkill("xu_ruwo_hidden", null, null, false)) {
						await target.addSkill("xu_ruwo_hidden");
					}
					game.log(target, "进入了隐匿状态");
				}
			} else if (opt === "link") {
				await target.link();
			} else if (opt === "turn") {
				await target.turnOver();
			}
		},
		async triggerReset(player) {
			if (!Array.isArray(player.storage.xu_ruwo_pending)) return;
			const pending = player.storage.xu_ruwo_pending.slice();
			delete player.storage.xu_ruwo_pending;
			player.syncStorage("xu_ruwo_pending");
			player.unmarkSkill("xu_ruwo");
			if (!pending.length) return;
			const helper = get.info("xu_ruwo");
			const targets = game.filterPlayer(c => c !== player).sortBySeat(player);
			const labelMap = { hidden: "隐匿", link: "横置", turn: "翻面" };
			game.log(player, "的", "#g〖入握〗", "重置，令所有其他角色执行：", pending.map(k => labelMap[k]).join("、"));
			for (const t of targets) {
				if (!t.isIn()) continue;
				for (const opt of pending) {
					await helper.applyOption(t, opt);
				}
			}
		},
		prompt2: "随机执行隐匿、横置、翻面中的随机数量项（至少一项）并装备牌堆等量张装备；重置时令所有其他角色执行你未执行的项",
		check(event, player) {
			if (player.isTurnedOver()) return true;
			const emptySlots = [1, 2, 3, 4, 5].filter(i => !player.getEquip(i)).length;
			const enemies = game.countPlayer(c => c !== player && get.attitude(player, c) < 0);
			const friends = game.countPlayer(c => c !== player && get.attitude(player, c) > 0);
			if (player.isLinked()) return emptySlots >= 1 || enemies >= friends;
			if (emptySlots <= 0) return false;
			if (player.hp <= 1 && emptySlots <= 1) return false;
			if (emptySlots >= 2) return true;
			return enemies > friends;
		},
		filter(event, player) {
			return get.info("xu_ruwo").getAvailableOptions(player).length > 0;
		},
		async content(event, trigger, player) {
			const helper = get.info("xu_ruwo");
			const avail = helper.getAvailableOptions(player);
			if (!avail.length) return;
			const k = 1 + Math.floor(event.getRand("xu_ruwo_k") * avail.length);
			const pool = avail.slice();
			const chosen = [];
			for (let i = 0; i < k; i++) {
				const idx = Math.floor(event.getRand("xu_ruwo_pick_" + i) * pool.length);
				chosen.push(pool.splice(idx, 1)[0]);
			}
			const labelMap = {
				hidden: "隐匿",
				link: player.isLinked() ? "横置（解除）" : "横置",
				turn: player.isTurnedOver() ? "翻面（翻回）" : "翻面",
			};
			game.log(player, "的", "#g〖入握〗", `随机执行 ${k} 项：`, chosen.map(opt => labelMap[opt]).join("、"));
			// 先执行所选项，防止“已横置时同时抽中横置+隐匿”在途中提前触发重置
			delete player.storage.xu_ruwo_pending;
			for (const opt of chosen) {
				await helper.applyOption(player, opt);
			}
			// 覆盖为最新一次未执行的项（3项全抽中时为 []）
			const allKeys = ["hidden", "link", "turn"];
			player.storage.xu_ruwo_pending = allKeys.filter(opt => !chosen.includes(opt));
			player.syncStorage("xu_ruwo_pending");
			player.markSkill("xu_ruwo");
			// 若执行完毕后已处于重置状态（例如已横置时仅抽中横置解除），立即结算重置
			if (!player.isUnseen(0) && !player.isLinked() && !player.isTurnedOver()) {
				await helper.triggerReset(player);
			}
			// 从牌堆检索等量张装备并装备（不足则有多少装多少）
			for (let i = 0; i < chosen.length; i++) {
				const eq = get.cardPile2(c => get.type(c) === "equip");
				if (!eq) break;
				await player.equip(eq);
			}
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_ruwo_reset: {
		audio: "xu_ruwo",
		forced: true,
		locked: false,
		trigger: {
			player: ["linkAfter", "turnOverAfter", "showCharacterAfter"],
		},
		filter(event, player) {
			if (!Array.isArray(player.storage.xu_ruwo_pending)) return false;
			return !player.isUnseen(0) && !player.isLinked() && !player.isTurnedOver();
		},
		async content(event, trigger, player) {
			await get.info("xu_ruwo").triggerReset(player);
		},
	},
	xu_ruwo_hidden: {
		charlotte: true,
		forced: true,
		popup: false,
		priority: 10,
		hookTrigger: {
			block(event, player, name, skill) {
				// 阻止内核 _showHiddenCharacter 在当前回合 phaseBeginStart 等时机提前明置；
				// 改由本技能在受伤（damage）或下回合开始（phaseBegin）时安全明置
				return skill === "_showHiddenCharacter";
			},
		},
		trigger: {
			player: ["phaseBegin", "damage"],
		},
		filter(event, player, name) {
			if (!player.isUnseen(0)) return false;
			// 进入隐匿的当回合 phaseBegin 不立刻明置；受伤（damage）或后续回合 phaseBegin 才明置
			if (name === "phaseBegin") {
				return player.phaseNumber !== player.storage.xu_ruwo_hidden_phase;
			}
			return true;
		},
		async content(event, trigger, player) {
			const savedHp = player.hp;
			const savedMaxHp = player.maxHp;
			const savedRaw = player.storage.xu_ruwo_savedRaw;
			// 刷新为最新真实体力，防止隐匿期间扣血被还原
			player.storage.rawHp = savedHp - savedMaxHp + 1;
			player.storage.rawMaxHp = 1;
			await player.showCharacter(0);
			game.broadcastAll(
				(t, hp, maxHp) => {
					t.hp = hp;
					t.maxHp = maxHp;
					t.update();
				},
				player,
				savedHp,
				savedMaxHp
			);
			if (savedRaw) {
				if (savedRaw.hasHp) player.storage.rawHp = savedRaw.hp;
				else delete player.storage.rawHp;
				if (savedRaw.hasMax) player.storage.rawMaxHp = savedRaw.maxHp;
				else delete player.storage.rawMaxHp;
				delete player.storage.xu_ruwo_savedRaw;
			} else {
				delete player.storage.rawHp;
				delete player.storage.rawMaxHp;
			}
			delete player.storage.xu_ruwo_hidden_phase;
			player.removeSkill("xu_ruwo_hidden");
		},
	},
	xu_weiwo: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		group: ["xu_weiwo_track_zhuque", "xu_weiwo_track_bagua"],
		forced: true,
		locked: false,
		marktext: "畏",
		intro: {
			name: "畏我",
			content(storage, player) {
				const zq = Array.isArray(player.storage.xu_weiwo_zhuque) ? player.storage.xu_weiwo_zhuque : [];
				const bg = Array.isArray(player.storage.xu_weiwo_bagua) ? player.storage.xu_weiwo_bagua : [];
				const fmt = list =>
					list.length
						? list
								.map(c => `${get.translation(c.name)}[${get.translation(get.suit(c, false))}${get.number(c, false)}]`)
								.join("、")
						: "无";
				return `朱雀【杀】(${zq.length})：${fmt(zq)}<br>八卦判定(${bg.length})：${fmt(bg)}`;
			},
		},
		recordCard(player, key, card) {
			if (!card || get.itemtype(card) !== "card") return;
			if (!Array.isArray(player.storage[key])) {
				player.storage[key] = [];
			}
			if (!player.storage[key].some(c => c && c.cardid === card.cardid)) {
				player.storage[key].push(card);
				player.markSkill("xu_weiwo");
			}
		},
		trigger: {
			global: "washCard",
		},
		filter(event, player) {
			const zq = player.storage.xu_weiwo_zhuque || [];
			const bg = player.storage.xu_weiwo_bagua || [];
			return zq.length > 0 || bg.length > 0;
		},
		async content(event, trigger, player) {
			const zq = Array.isArray(player.storage.xu_weiwo_zhuque) ? player.storage.xu_weiwo_zhuque.slice() : [];
			const bg = Array.isArray(player.storage.xu_weiwo_bagua) ? player.storage.xu_weiwo_bagua.slice() : [];
			// 牌堆洗切后立即清空记录
			player.storage.xu_weiwo_zhuque = [];
			player.storage.xu_weiwo_bagua = [];
			player.markSkill("xu_weiwo");

			const seen = new Set();
			const queue = [];
			for (const c of zq) {
				if (c && get.itemtype(c) === "card" && !seen.has(`zq_${c.cardid}`)) {
					seen.add(`zq_${c.cardid}`);
					queue.push({ card: c, isZhuque: true });
				}
			}
			for (const c of bg) {
				if (c && get.itemtype(c) === "card" && !seen.has(`bg_${c.cardid}`)) {
					seen.add(`bg_${c.cardid}`);
					queue.push({ card: c, isZhuque: false });
				}
			}

			const inPhaseUse = player.isPhaseUsing();
			for (const item of queue) {
				if (!player.isIn()) break;
				const { card, isZhuque } = item;
				if (!card || get.itemtype(card) !== "card") continue;
				const vCard = isZhuque
					? { name: "sha", nature: "fire", suit: get.suit(card, false), number: get.number(card, false) }
					: { name: card.name, nature: card.nature, suit: get.suit(card, false), number: get.number(card, false) };
				const cInfo = get.info(vCard, player);
				// 跳过【闪】【无懈可击】等非主动时机牌
				if (!cInfo || cInfo.enable === false || cInfo.notarget) continue;
				const name = vCard.name;
				if (name === "shan" || name === "wuxie") continue;
				if (get.type(vCard) !== "equip" && !player.hasUseTarget(vCard, !inPhaseUse, false)) continue;
				await player
					.chooseUseTarget({
						card: vCard,
						cards: [card],
						addCount: inPhaseUse,
						nodistance: false,
						forced: false,
						prompt: isZhuque
							? `〖畏我〗：是否将【${get.translation(card)}】当作火【杀】使用？`
							: `〖畏我〗：是否使用八卦阵判定牌【${get.translation(card)}】？`,
					})
					.forResult();
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_weiwo_track_zhuque: {
		forced: true,
		popup: false,
		silent: true,
		trigger: {
			global: "zhuque_skillAfter",
		},
		async content(event, trigger, player) {
			const helper = get.info("xu_weiwo");
			const srcEvt = trigger._trigger || trigger.getParent?.("useCard");
			if (!srcEvt) return;
			const list = Array.isArray(srcEvt.cards) && srcEvt.cards.length ? srcEvt.cards : srcEvt.card ? [srcEvt.card] : [];
			for (const c of list) {
				if (c && get.itemtype(c) === "card") {
					helper.recordCard(player, "xu_weiwo_zhuque", c);
				}
			}
		},
	},
	xu_weiwo_track_bagua: {
		forced: true,
		popup: false,
		silent: true,
		trigger: {
			global: ["judge", "judgeEnd"],
		},
		filter(event) {
			return event.judgestr === "bagua" || event.getParent?.()?.name === "bagua_skill";
		},
		async content(event, trigger, player) {
			const helper = get.info("xu_weiwo");
			const c = event.triggername === "judge" ? trigger.player?.judging?.[0] : trigger.result?.card;
			if (c && get.itemtype(c) === "card") {
				helper.recordCard(player, "xu_weiwo_bagua", c);
			}
		},
	},
	// 虚袁术 - 枭屯 / 猜鼎
	xu_xiaotun: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		group: ["xu_xiaotun_age", "xu_xiaotun_first_round", "xu_xiaotun_unresp", "xu_xiaotun_draw3"],
		enable: "phaseUse",
		mark: true,
		marktext: "囤",
		intro: {
			name: "枭屯",
			content(storage, player) {
				const h = get.info("xu_xiaotun");
				const r1 = player.storage.xu_xiaotun_r1Cards || [];
				const hs = player.getCards("h");
				const ages = hs.map(c => h.getAge(player, c));
				const c1 = ages.filter(a => a === 1).length;
				const c2 = ages.filter(a => a === 2).length;
				const c3 = ages.filter(a => a === 3).length;
				const c4 = ages.filter(a => a >= 4).length;
				const summary = [`1轮(${c1}) 手牌上限+2`, `2轮(${c2}) 不可响应`, `3轮(${c3}) 失去摸3`];
				if (c4 > 0) summary.push(`≥4轮(${c4}) 无效果`);
				const parts = [summary.join("｜")];
				if (player.isUnderControl(true)) {
					if (!r1.length) {
						parts.push("可发动重铸：否（无首轮失去即时牌）");
					} else if (h.canRecastHand(player)) {
						parts.push(`可发动重铸：是（重铸 ${hs.length} 张）`);
					} else {
						parts.push("可发动重铸：否（需全部手牌≥1轮且至少2种不同轮次）");
					}
				}
				if (r1.length) {
					parts.push(`首轮失去即时牌：${r1.map(x => get.translation(x.name)).join("、")}`);
				} else {
					parts.push("首轮失去即时牌：无");
				}
				return parts.join("<br>");
			},
		},
		getAge(player, card) {
			if (!player || !card || !card.cardid) return 0;
			const map = player.storage.xu_xiaotun_ages;
			if (!map || typeof map !== "object") return 0;
			return map[card.cardid] || 0;
		},
		refreshCardTags(player) {
			const map = player.storage.xu_xiaotun_ages || {};
			for (const c of player.getCards("h")) {
				if (Array.isArray(c.gaintag)) {
					const stale = c.gaintag.filter(t => /^囤\d+$/.test(t));
					for (const st of stale) c.removeGaintag(st);
				}
				const age = map[c.cardid] || 0;
				if (age >= 1) {
					c.addGaintag(`囤${age}`);
				}
			}
		},
		canRecastHand(player) {
			const h = get.info("xu_xiaotun");
			const hs = player.getCards("h");
			if (hs.length < 2) return false;
			const ageSet = new Set();
			for (const c of hs) {
				const age = h.getAge(player, c);
				if (age < 1) return false;
				ageSet.add(age);
			}
			return ageSet.size >= 2;
		},
		mod: {
			maxHandcard(player, num) {
				const h = get.info("xu_xiaotun");
				const cnt = player.getCards("h", c => h.getAge(player, c) === 1).length;
				return num + cnt * 2;
			},
		},
		filter(event, player) {
			const r1 = player.storage.xu_xiaotun_r1Cards;
			if (!Array.isArray(r1) || !r1.length) return false;
			return get.info("xu_xiaotun").canRecastHand(player);
		},
		async content(event, trigger, player) {
			const h = get.info("xu_xiaotun");
			if (!h.canRecastHand(player)) return;
			const toRecast = player.getCards("h");
			if (!toRecast.length) return;
			await player.recast(toRecast);
			const r1 = Array.isArray(player.storage.xu_xiaotun_r1Cards) ? player.storage.xu_xiaotun_r1Cards : [];
			const usable = r1.filter(item => {
				const v = { name: item.name, nature: item.nature, isCard: true };
				if (!lib.card[item.name]) return false;
				return player.hasUseTarget(v, false, false);
			});
			if (!usable.length) return;
			const vcards = usable.map(item => [get.type(item.name), "", item.name, item.nature]);
			const pickRes = await player
				.chooseButton(["〖枭屯〗：选择视为使用首轮失去的一张即时牌", [vcards, "vcard"]], true)
				.set("ai", btn => {
					const name = btn.link[2];
					const nature = btn.link[3];
					const p = get.player();
					const vCard = { name, nature, isCard: true };
					let best = -999;
					if (get.info(vCard)?.selectTarget === -1) {
						best = get.effect(p, vCard, p, p);
					} else {
						game.countPlayer(cur => {
							if (p.canUse(vCard, cur, false, false)) {
								const e = get.effect(cur, vCard, p, p);
								if (e > best) best = e;
							}
						});
					}
					if (best === -999) return get.value(vCard, p);
					return best + get.value(vCard, p) * 0.15;
				})
				.forResult();
			if (!pickRes?.bool || !pickRes.links?.length) return;
			const picked = pickRes.links[0];
			const vCard = { name: picked[2], nature: picked[3], isCard: true };
			await player
				.chooseUseTarget({
					card: vCard,
					addCount: true,
					nodistance: false,
					forced: false,
					prompt: `〖枭屯〗：视为使用【${get.translation(vCard)}】`,
				})
				.forResult();
		},
		ai: {
			order(item, player) {
				if (!player) return 3.5;
				const h = get.info("xu_xiaotun");
				const hasAge3 = player.getCards("h").some(c => h.getAge(player, c) === 3);
				return hasAge3 ? 7.5 : 3.5;
			},
			result: {
				player(player) {
					const h = get.info("xu_xiaotun");
					if (!h.canRecastHand(player)) return 0;
					const allCards = player.getCards("h");
					const r1 = player.storage.xu_xiaotun_r1Cards || [];
					if (!allCards.length || !r1.length) return 0;
					let bestR1Val = 0;
					for (const item of r1) {
						const v = { name: item.name, nature: item.nature, isCard: true };
						if (!lib.card[item.name] || !player.hasUseTarget(v, false, false)) continue;
						let val = 0;
						if (get.info(v)?.selectTarget === -1) {
							const e = get.effect(player, v, player, player);
							const scale = Math.max(4, Math.abs(get.attitude(player, player)) || 6);
							val = (e / scale) * 3;
						} else {
							let top = -999;
							game.countPlayer(cur => {
								if (player.canUse(v, cur, false, false)) {
									const e = get.effect(cur, v, player, player);
									const scale = Math.max(4, Math.abs(get.attitude(player, cur)) || 6);
									const norm = (e / scale) * 3;
									if (norm > top) top = norm;
								}
							});
							val = top > -999 ? top : 0;
						}
						if (val > bestR1Val) bestR1Val = val;
					}
					if (bestR1Val <= 0) return 0;
					const r1Bonus = Math.min(10, bestR1Val);
					const age3Cnt = allCards.filter(c => h.getAge(player, c) === 3).length;
					const age2AttackCnt = allCards.filter(c => h.getAge(player, c) === 2 && (get.tag(c, "damage") || get.name(c) === "huogong")).length;
					const age1Cnt = allCards.filter(c => h.getAge(player, c) === 1).length;
					const curVal = allCards.reduce((sum, c) => {
						const n = get.name(c, player);
						let v = get.value(c, player);
						if (n === "wuxie") v += 1.5;
						else if (n === "tao" && player.hp < player.maxHp) v += 2;
						return sum + v;
					}, 0);
					const replaceDelta = allCards.length * 5.2 - curVal;
					const draw3Bonus = age3Cnt * 13.5;
					const unrespPenalty = age2AttackCnt * 1.5;
					const limitPenalty = allCards.length > player.hp ? age1Cnt * 1.0 : 0;
					const total = replaceDelta + draw3Bonus + r1Bonus - unrespPenalty - limitPenalty;
					return total > 0.5 ? Math.min(8, total * 0.3) : 0;
				},
			},
		},
	},
	xu_xiaotun_age: {
		forced: true,
		popup: false,
		silent: true,
		trigger: {
			global: "roundStart",
		},
		filter() {
			return game.roundNumber > 1;
		},
		async content(event, trigger, player) {
			const prev = player.storage.xu_xiaotun_ages || {};
			const next = {};
			for (const c of player.getCards("h")) {
				next[c.cardid] = (prev[c.cardid] || 0) + 1;
			}
			player.storage.xu_xiaotun_ages = next;
			get.info("xu_xiaotun").refreshCardTags(player);
			player.syncStorage("xu_xiaotun_ages");
			player.markSkill("xu_xiaotun");
		},
	},
	xu_xiaotun_first_round: {
		forced: true,
		popup: false,
		silent: true,
		trigger: {
			player: "loseAfter",
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			if (game.roundNumber !== 1) return false;
			const l = event.getl?.(player);
			return Boolean(l && Array.isArray(l.cards) && l.cards.length);
		},
		async content(event, trigger, player) {
			const l = trigger.getl(player);
			if (!l?.cards?.length) return;
			if (!Array.isArray(player.storage.xu_xiaotun_r1Cards)) {
				player.storage.xu_xiaotun_r1Cards = [];
			}
			const list = player.storage.xu_xiaotun_r1Cards;
			let changed = false;
			for (const c of l.cards) {
				if (!c) continue;
				const t = get.type(c);
				if (t !== "basic" && t !== "trick") continue;
				const name = c.name;
				const nature = c.nature || undefined;
				if (!list.some(x => x.name === name && x.nature === nature)) {
					list.push({ name, nature });
					changed = true;
				}
			}
			if (changed) {
				player.syncStorage("xu_xiaotun_r1Cards");
				player.markSkill("xu_xiaotun");
			}
		},
	},
	xu_xiaotun_unresp: {
		audio: "xu_xiaotun",
		forced: true,
		popup: false,
		trigger: {
			player: "useCard1",
		},
		filter(event, player) {
			const h = get.info("xu_xiaotun");
			const savedAges = event._xu_xiaotun_lostAges || {};
			const cards = event.cards || [];
			return cards.some(c => {
				if (!c) return false;
				const age = savedAges[c.cardid] || h.getAge(player, c);
				return age === 2;
			});
		},
		async content(event, trigger, player) {
			trigger.directHit.addArray(game.players);
			game.log(player, "的", "#g〖枭屯〗", "使", trigger.card, "不可响应");
		},
	},
	xu_xiaotun_draw3: {
		audio: "xu_xiaotun",
		forced: true,
		popup: true,
		trigger: {
			player: "loseAfter",
			global: "loseAsyncAfter",
		},
		filter(event, player) {
			const l = event.getl?.(player);
			if (!l?.hs?.length) return false;
			const map = player.storage.xu_xiaotun_ages || {};
			return l.hs.some(c => c && map[c.cardid]);
		},
		async content(event, trigger, player) {
			const l = trigger.getl(player);
			const map = player.storage.xu_xiaotun_ages || {};
			const useParent = trigger.getParent?.("useCard");
			let drawCount = 0;
			for (const c of l.hs) {
				if (!c || !c.cardid) continue;
				const age = map[c.cardid] || 0;
				if (age > 0) {
					if (useParent) {
						if (!useParent._xu_xiaotun_lostAges) useParent._xu_xiaotun_lostAges = {};
						useParent._xu_xiaotun_lostAges[c.cardid] = age;
					}
					if (age === 3) drawCount += 3;
					delete map[c.cardid];
					if (Array.isArray(c.gaintag)) {
						for (const st of c.gaintag.filter(t => /^囤\d+$/.test(t))) c.removeGaintag(st);
					}
				}
			}
			player.syncStorage("xu_xiaotun_ages");
			player.markSkill("xu_xiaotun");
			if (drawCount > 0 && player.isIn()) {
				await player.draw(drawCount);
			}
		},
	},
	xu_caiding: {
		audio: "ext:虚界/audio/sihaiguobian:2",
		limited: true,
		skillAnimation: true,
		animationColor: "wood",
		enable: "phaseUse",
		mark: true,
		marktext: "鼎",
		intro: {
			name: "猜鼎",
			content(storage, player) {
				const used = Boolean(player.storage.xu_caiding_used);
				const status = used ? "已发动" : "未发动";
				if (player.isUnderControl(true)) {
					const x = get.info("xu_caiding").getKillSum(player);
					return `状态：${status}<br>当前 X（其他角色手牌中的【杀】之和）：${x}`;
				}
				return `状态：${status}`;
			},
		},
		getKillSum(player) {
			let total = 0;
			game.countPlayer(cur => {
				if (cur !== player) {
					total += cur.countCards("h", c => get.name(c, cur) === "sha");
				}
			});
			return total;
		},
		filter(event, player) {
			if (player.storage.xu_caiding_used) return false;
			return get.info("xu_caiding").getKillSum(player) > 0;
		},
		async content(event, trigger, player) {
			player.storage.xu_caiding_used = true;
			player.awakenSkill("xu_caiding");
			player.syncStorage("xu_caiding_used");
			player.markSkill("xu_caiding");
			const x = get.info("xu_caiding").getKillSum(player);
			if (x <= 0) return;

			// 1. 自选重铸 X 张装备牌（"he"）
			const equipCount = player.countCards("he", c => get.type(c) === "equip");
			if (equipCount >= x) {
				const recastRes = await player
					.chooseCard("he", x, false, c => get.type(c) === "equip", `〖猜鼎〗：你可以重铸${x}张装备牌（取消则改为尝试弃置${x}张牌）`)
					.set("ai", c => {
						const p = get.player();
						const posPenalty = get.position(c) === "e" ? 0.6 : 0;
						return 15 - get.equipValue(c, p) - posPenalty;
					})
					.forResult();
				if (recastRes?.bool && recastRes.cards?.length === x) {
					await player.recast(recastRes.cards);
					return;
				}
			}
			// 2. 否则强制弃置 X 张牌（不够则落到第3项）
			if (player.countDiscardableCards(player, "he") >= x) {
				await player
					.chooseToDiscard("he", x, true, `〖猜鼎〗：请弃置${x}张牌`)
					.set("ai", c => {
						const p = get.player();
						const age = get.info("xu_xiaotun")?.getAge?.(p, c) || 0;
						const keepAge3 = age === 3 ? 6 : age === 2 ? 1.5 : 0;
						return 10 - get.value(c, p) - keepAge3;
					})
					.forResult();
				return;
			}
			// 3. 否则摸 X 张牌
			await player.draw(x);
		},
		ai: {
			order(item, player) {
				if (!player) return 6;
				const x = get.info("xu_caiding").getKillSum(player);
				const discCount = player.countDiscardableCards(player, "he");
				return discCount < x ? 8.5 : 4;
			},
			result: {
				player(player) {
					const x = get.info("xu_caiding").getKillSum(player);
					if (x <= 0) return 0;
					const discCount = player.countDiscardableCards(player, "he");
					if (discCount < x) return Math.min(8, x * 2.5);
					const equips = player
						.getCards("he", c => get.type(c) === "equip")
						.sort((a, b) => get.equipValue(a, player) - get.equipValue(b, player));
					if (equips.length >= x) {
						const avgVal = equips.slice(0, x).reduce((s, c) => s + get.equipValue(c, player), 0) / x;
						if (x >= 2 || avgVal <= 5.5 || (player.hp <= 2 && avgVal <= 6.5)) {
							return Math.max(1, (6.5 - avgVal) * x * 0.5);
						}
						return 0;
					}
					return -10;
				},
			},
		},
	},
};

const translate = {
	xu_sihaiguobian: "四海国变",
	xu_sihaiguobian_character_config: "四海国变",
	xu_han_caocao: "虚汉曹操",
	xu_han_caocao_prefix: "虚汉",
	xu_han_liubei: "虚汉刘备",
	xu_han_liubei_prefix: "虚汉",
	xu_han_zhangjiao: "虚汉张角",
	xu_han_zhangjiao_prefix: "虚汉",
	xu_han_zhangrang: "虚汉张让",
	xu_han_zhangrang_prefix: "虚汉",
	xu_han_dongzhuo: "虚汉董卓",
	xu_han_dongzhuo_prefix: "虚汉",
	xu_qun_yuanshao: "虚群袁绍",
	xu_qun_yuanshao_prefix: "虚群",
	xu_liubiao: "虚刘表",
	xu_liubiao_prefix: "虚",
	xu_liuyan: "虚刘焉",
	xu_liuyan_prefix: "虚",
	xu_liuyu: "虚刘虞",
	xu_liuyu_prefix: "虚",
	xu_han_fuwan: "虚汉伏完",
	xu_han_fuwan_prefix: "虚汉",
	xu_gongsunzan: "虚公孙瓒",
	xu_gongsunzan_prefix: "虚",
	xu_qun_zhugeliang: "虚群诸葛亮",
	xu_qun_zhugeliang_prefix: "虚群",
	xu_yuanshu: "虚袁术",
	xu_yuanshu_prefix: "虚",
	han: "汉",
	xu_yingjie: "应劫",
	xu_yingjie_info:
		"转换技，你可以：①使用【杀】后，视为使用一张【火攻】；②弃牌后，视为使用一张明牌【洞烛先机】；③出牌阶段，重铸中央区的【杀】。上述流程出现【闪】后，你移除该项。",
	xu_mingshi: "命世",
	xu_mingshi_info: "觉醒技，你删尽〖应劫〗后，将〖奇策〗、〖再起〗、〖制衡〗依次填入。",
	xu_entao: "恩韬",
	xu_entao_info: "你可以将一张手牌交给手牌数小于你的一名角色，视为使用一张基本牌；此法获得牌的角色可以交给你一张牌，替你使用一张基本牌。",
	xu_chidi: "赤帝",
	xu_chidi_info: "限定技，你进入濒死或你杀死一名反贼后，你可以回复所有体力并将每一点体力更换为一张火【杀】，如手牌般运用，如体力般增减。",
	xu_chidi_use: "赤帝",
	xu_chidi_use_info: "你可以将武将牌上的赤帝火【杀】如手牌般使用或打出，其数量与你的体力值同步增减。",
	xu_daxian: "大贤",
	xu_daxian_info: "非主公技，出牌阶段限一次，你可以令任意名手牌数之和都小于手牌数最大角色的角色各摸三张牌，并对后者使用手中的【杀】。",
	xu_daliang: "大良",
	xu_daliang_info: "非忠臣技，当主公需要使用【闪】时，你可以销毁牌堆中三张【闪】；若已经没有【闪】，则改为加入三张雷【杀】。",
	xu_dashi: "大师",
	xu_dashi_info: "非内奸技，死亡角色可以在你的出牌阶段使用你一张手牌，或者发动其武将牌上的技能。包含【桃】和【闪电】描述的技能效果翻倍",
	xu_juhuan: "举涣",
	xu_juhuan_info: "结束阶段，你可以摸反贼人数张牌，并分发忠臣人数张牌。你手中每一张【闪】都视为一个反贼，场上每一张装备牌都视为一个忠臣。",
	xu_zongji: "纵极",
	xu_zongji_info: "首轮你来安排除主公外的行动次序，忠臣每在一名反贼之前，主公摸两张牌；你与内奸每相隔一名角色，你摸两张牌。你死亡的下轮，杀死你的角色如此做。",
	xu_zongji_killer: "纵极",
	xu_zongji_killer_info: "下轮开始时，你安排除主公外的行动次序并结算〖纵极〗摸牌。",
	xu_yijin: "疑进",
	xu_yijin_info:
		"回合结束时，若本回合你使用牌少于上一个执行回合角色使用牌数，你摸三张牌；少于你上回合内使用牌数，你与上家交换位置。",
	xu_kuibao: "窥豹",
	xu_kuibao_info:
		"每轮限一次，你成为手牌数最大的角色后，可以令任意名角色各摸一张牌，然后弃置共 X 张牌（X 为本轮你放弃发动的次数），其可以失去 1 点体力避免参与弃置。",
	xu_wenba: "问霸",
	xu_wenba_info:
		"锁定技，前三轮你独自进行游戏，使用红桃牌后，主公登场；使用黑桃牌后，令一名反贼登场。若已登场，你获得其一张牌。",
	xu_weijia: "威加",
	xu_weijia_info: "轮次结束时，你可以令本轮最后执行回合的角色翻面；其下次翻回正面时，分配 2 点伤害。",
	xu_weijia_mark: "威加",
	xu_weijia_mark_info: "你下次翻回正面时，分配 2 点伤害。",
	xu_tuntu: "吞吐",
	xu_tuntu_info: "主公技，群势力角色登场后，使用牌堆一张武器牌。出牌阶段，你可以全部收回之，视为使用一张【万箭齐发】。",
	xu_kunning: "困宁",
	xu_kunning_info:
		"若你既不是装备区内牌最少，也不是最多的角色，摸牌阶段你多摸五张牌。回合开始时，你可以移动场上任意张牌令此值减少等量点。",
	xu_yongshu: "用术",
	xu_yongshu_info: "每回合限一次，当你成为牌的目标时，你可以令手牌数最小的角色摸两张牌并替代之。此法获得的装备牌可以对你使用。",
	xu_yunzhi: "运至",
	xu_yunzhi_info: "手牌数最大的角色反复变更过至少三次的回合结束时，你可以摸三张牌；若只在两名角色间变更，改为获得其共三张牌。",
	xu_tushe: "图射",
	xu_tushe_info: "限定技，出牌阶段，你可以获得弃牌堆一张锦囊牌。此阶段内，你失去与此牌同花色同点数的其他牌后，重置此技能。",
	xu_dangyi: "当义",
	xu_dangyi_info:
		"回合结束时，你可以令本回合最后一名失去牌的角色摸三张牌，然后其可以令前一名角色摸三张牌，可以如此传递，直到你摸牌。",
	xu_kuizhi: "魁致",
	xu_kuizhi_info:
		"锁定技，你使用的【杀】结算四次。主公，上个目标，你都可以减去一次；其余未选减的角色可以交给目标一张【闪】并摸两张牌。",
	xu_gushi: "蛊事",
	xu_gushi_info: "锁定技，你，手牌最多，体力最大的角色互相之间使用牌后，目标弃置一张牌。",
	xu_xuanzha: "旋诈",
	xu_xuanzha_info:
		"一个有【桃】进入弃牌堆的回合结束时，主公可以使用本回合进入弃牌堆的一张红色牌，然后你可以使用此红色牌两旁的黑色牌。",
	xu_qunqu: "群驱",
	xu_qunqu_e1: "武器区",
	xu_qunqu_e2: "防具区",
	xu_qunqu_e3: "+1马区",
	xu_qunqu_e4: "-1马区",
	xu_qunqu_e5: "宝物区",
	xu_qunqu_info: "锁定技，你装备区内的每张牌都为你提供一个额外手牌区。其他角色的装备因顶替而被弃置时，你获得并装备之。",
	xu_zhenxiang: "震翔",
	xu_zhenxiang_info:
		"出牌阶段限三次，若你没有手牌，你可以获得弃牌堆一张造成了至少 X 点伤害的【杀】或响应了 X 次的【闪】（X 为发动次数）。",
	xu_yicong: "义从",
	xu_yicong_info: "锁定技，游戏开始时，你装备两张坐骑牌。",
	xu_dangpo: "荡破",
	xu_dangpo_info: "回合结束时，你可以移动场上一张牌，并对路径上的角色各造成 1 点火焰伤害。",
	xu_ruwo: "入握",
	xu_ruwo_info: "回合开始时，你可以随机执行隐匿，横置，翻面中的随机数量项（至少一项）并装备牌堆等量张装备。你武将牌再重置时，令所有其他角色执行你未执行的项。",
	xu_ruwo_reset: "入握",
	xu_ruwo_hidden: "隐匿",
	xu_weiwo: "畏我",
	xu_weiwo_info: "牌堆洗切后，你可以使用【朱雀羽扇】附魔过的所有【杀】，【八卦阵】的所有判定牌。",
	xu_xiaotun: "枭屯",
	xu_xiaotun_info: "你每一张保存过至少一/二/三轮的手牌，提供额外 2 点手牌上限 / 不可响应 / 失去后摸三张牌。你可以重铸保存轮次均不相同的所有手牌，视为使用首轮你失去的一张即时牌。",
	xu_caiding: "猜鼎",
	xu_caiding_info: "限定技，出牌阶段，你可以重铸 X 张装备，否则弃置 X 张牌，否则摸 X 张牌（X 为其他角色手牌中的【杀】之和）。",
};

export const sihaiguobianData = {
	character,
	characterIntro,
	translate,
};

export function registerSihaiguobianPack() {
	// 清理旧测试包名残留
	if (Array.isArray(lib.config.characters) && lib.config.characters.includes("mode_extension_四海国变")) {
		lib.config.characters.remove("mode_extension_四海国变");
		game.saveConfig("characters", lib.config.characters);
	}
	if (Array.isArray(lib.config.all?.characters)) {
		lib.config.all.characters.remove("mode_extension_四海国变");
		lib.config.all.characters.remove("xu_sihaiguobian");
	}
	// 同步主包功能：自动前缀、组合前缀着色、默认原画/阵亡语音、同名武将换将表合并
	syncXujieCharacterPack(character, translate);
	game.import("character", function () {
		return {
			name: "xu_sihaiguobian",
			connect: true,
			character,
			characterSort,
			characterTitle,
			characterIntro,
			skill,
			translate,
			dynamicTranslate,
		};
	});
	lib.translate["xu_sihaiguobian_character_config"] = "四海国变";
	if (!lib.config.xu_sihaiguobian_v2_inited) {
		lib.config.characters.add("xu_sihaiguobian");
		game.saveConfig("characters", lib.config.characters);
		game.saveConfig("xu_sihaiguobian_v2_inited", true);
	}
}
