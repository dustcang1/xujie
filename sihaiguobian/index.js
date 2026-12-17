import { lib, game, ui, get, ai, _status } from "../../../noname.js";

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
	if (!Array.isArray(cards)) return false;
	return cards.some(c => c && get.name(c, false) === "shan");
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
		const next = game.createEvent("xuYingjieCleared", false, get.event());
		next.player = player;
		next.setContent("emptyEvent");
		await next;
	}
}

function getCentralShaCards(player) {
	const usedIds = player.storage.xu_yingjie_recasted_turn;
	const recastedSet =
		usedIds && usedIds.turn === game.turnCount && Array.isArray(usedIds.ids) ? usedIds.ids : [];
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
};

const characterSort = {
	xu_sihaiguobian: {
		xu_groupxu_han: ["xu_han_caocao", "xu_han_liubei", "xu_han_zhangjiao", "xu_han_zhangrang"],
	},
};

const characterTitle = {
	xu_han_caocao: "英龙纩天",
	xu_han_liubei: "枭雄所志",
	xu_han_zhangjiao: "予国为烬",
	xu_han_zhangrang: "阿天父",
};

const characterIntro = {
	xu_han_caocao: "设计：廷玉<br>“圆月身疮照不尽，沧海伏波魏武帝。”",
	xu_han_liubei: "设计：廷玉<br>“万世国足堪骋志，心疆西肇着昭烈。”",
	xu_han_zhangjiao: "设计：廷玉<br>“伪汉不以黎民为黎民，自当受天诛之天诛！”",
	xu_han_zhangrang: "设计：廷玉<br>“张让，赵忠垢乱天常，国所不容，请立杀之！”",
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
				if (!player.storage.xu_yingjie_recasted_turn || player.storage.xu_yingjie_recasted_turn.turn !== game.turnCount) {
					player.storage.xu_yingjie_recasted_turn = { turn: game.turnCount, ids: [] };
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
					.chooseCard("he", [1, Infinity], true, "应劫③·制衡：弃置任意张牌并摸等量张牌（弃置所有手牌则多摸一张）")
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
						const cards = Array.isArray(trigger.result) ? trigger.result : [];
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
			order: 7,
			result: {
				player(player) {
					const st = getYingjieState(player);
					if (st.phase === 0 && st.index === 2) return 1;
					if (st.phase === 1 && st.index === 0) return 1;
					if (st.phase === 1 && st.index === 2) return 1;
					return 0;
				},
			},
			threaten: 1.8,
		},
	},
	xu_mingshi: {
		audio: "olhuojie",
		juexingji: true,
		skillAnimation: true,
		animationColor: "fire",
		forced: true,
		locked: false,
		trigger: {
			player: "xuYingjieCleared",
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
					const ok = typeof filterFn === "function" ? filterFn(vcard) : player.hasUseTarget(vcard);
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
			await player.chooseUseTarget(vcard, true);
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

					const cardInfo = get.info(vcard);
					if (cardInfo?.selectTarget === -1) {
						const autoTargets = game.filterPlayer(t => player.canUse(vcard, t));
						if (autoTargets.length) {
							await player.useCard(vcard, autoTargets, false);
						}
						return;
					}
					const tgtRes = await receiver
						.chooseTarget(
							`恩韬：为${get.translation(player)}的【${chosenNature ? get.translation(chosenNature) : ""}${get.translation(chosenName)}】选择目标`,
							(card, p, target) => _status.event.ownerPlayer.canUse(_status.event.vcardRef, target),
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
						await player.useCard(vcard, tgtRes.targets, false);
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
