import { lib, game, ui, get, ai, _status } from "../../../noname.js";
export default {
	// 虚荀攸 - 飞辨
	xu_feibian: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		emojis: ["😀", "😂", "🤣", "😎", "🤔", "😏", "😈", "🤡", "😭", "😱", "🤯", "🥳", "🥶", "🫡", "👍", "🙏", "👀", "🔥", "⚡", "💀", "🎉", "🍵", "✨", "❤️"],
		aiLimitPerTurn: 2,
		getUsedCount(player) {
			const record = player.storage.xu_feibian_count;
			if (!record || record.phase !== game.phaseNumber) return 0;
			return record.count || 0;
		},
		addUsedCount(player) {
			const count = get.info("xu_feibian").getUsedCount(player) + 1;
			player.storage.xu_feibian_count = {
				phase: game.phaseNumber,
				count,
			};
			player.syncStorage("xu_feibian_count");
		},
		getCardList(event, player) {
			const filterCard = typeof event.filterCard === "function" ? event.filterCard : get.filter(event.filterCard);
			return get.inpileVCardList(info => {
				if (!info || !info[2]) return false;
				const type = get.type(info[2]);
				if (type !== "basic" && type !== "trick") return false;
				return filterCard({ name: info[2], nature: info[3], isCard: true }, player, event);
			});
		},
		onremove(player) {
			delete player.storage.xu_feibian_count;
			player.syncStorage("xu_feibian_count");
		},
		hiddenCard(player, name) {
			const info = get.info("xu_feibian");
			if (info.getUsedCount(player) >= info.aiLimitPerTurn) return false;
			const type = get.type(name);
			if (type !== "basic" && type !== "trick") return false;
			return lib.inpile.includes(name);
		},
		filter(event, player) {
			return true;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.info("xu_feibian").getCardList(event, player);
				const dialog = ui.create.dialog("飞辨：选择一张基本牌或普通锦囊牌视为使用，或发出一个随机emoji表情");
				dialog.add([[["xu_feibian_emoji", "发出随机emoji表情"]], "tdnodes"]);
				if (list.length) {
					dialog.add([list, "vcard"]);
				}
				return dialog;
			},
			filter(button, player) {
				if (button.link === "xu_feibian_emoji") return true;
				if (!Array.isArray(button.link) || !button.link[2]) return false;
				const evt = get.event().getParent();
				if (!evt || !evt.filterCard) return false;
				const filterCard = typeof evt.filterCard === "function" ? evt.filterCard : get.filter(evt.filterCard);
				return filterCard({ name: button.link[2], nature: button.link[3], isCard: true }, player, evt);
			},
			check(button) {
				if (button.link === "xu_feibian_emoji") return 0;
				const player = get.player();
				const info = get.info("xu_feibian");
				if (info.getUsedCount(player) >= info.aiLimitPerTurn) return 0;
				if (!Array.isArray(button.link) || !button.link[2]) return 0;
				const vcard = get.autoViewAs({ name: button.link[2], nature: button.link[3], isCard: true });
				return player.getUseValue(vcard);
			},
			backup(links, player) {
				if (links[0] === "xu_feibian_emoji") {
					return {
						audio: false,
						filterCard: () => false,
						selectCard: -1,
						manualConfirm: true,
						async precontent(event, trigger, player) {
							const info = get.info("xu_feibian");
							const emoji = info.emojis.randomGet();
							player.logSkill("xu_feibian");
							player.chat(emoji);
							info.addUsedCount(player);
							const parent = event.getParent();
							if (parent && typeof parent.restore === "function") {
								parent.restore();
							}
							event.result.cancel = true;
						},
					};
				}
				const cardName = links[0][2];
				const cardNature = links[0][3];
				return {
					audio: "xu_feibian",
					filterCard: () => false,
					selectCard: -1,
					popname: true,
					viewAs: { name: cardName, nature: cardNature, isCard: true },
					async precontent(event, trigger, player) {
						const card = event.result?.card;
						if (card?.name) {
							const msg = (card.nature ? get.translation(card.nature) : "") + get.translation(card.name);
							player.chat(msg);
						}
						get.info("xu_feibian").addUsedCount(player);
					},
				};
			},
			prompt(links, player) {
				if (links[0] === "xu_feibian_emoji") {
					return "飞辨：发出一个随机emoji表情";
				}
				const cardName = links[0][2];
				const cardNature = links[0][3];
				return "飞辨：发出【" + (cardNature ? get.translation(cardNature) : "") + get.translation(cardName) + "】消息并视为使用之";
			},
		},
		subSkill: {
			backup: {},
		},
		ai: {
			order(item, player) {
				const info = get.info("xu_feibian");
				if (info.getUsedCount(player) >= info.aiLimitPerTurn) return 0;
				return 4;
			},
			result: {
				player: 1,
			},
			save: true,
			respondSha: true,
			respondShan: true,
			skillTagFilter(player) {
				const info = get.info("xu_feibian");
				return info.getUsedCount(player) < info.aiLimitPerTurn;
			},
			threaten: 1.8,
		},
	},

	// 虚谋刘辨 - 天命 / 受制 / 真龙
	xu_tianming: {
		audio: "ext:虚界/audio:2",
		tagName: "eternal_visible_xu_tianming",
		isTianmingCard(card) {
			if (!card) return false;
			if (typeof card.hasGaintag === "function" && card.hasGaintag("eternal_visible_xu_tianming")) {
				return true;
			}
			return !!card.storage?.xu_tianming;
		},
		findTianmingCard(player) {
			const info = get.info("xu_tianming");
			const cached = player?.storage?.xu_tianming_card;
			if (cached && cached.parentNode) {
				return cached;
			}
			for (const p of game.players.concat(game.dead || [])) {
				const found = p.getCards("hej").find(c => info.isTianmingCard(c));
				if (found) return found;
			}
			const areas = [ui.cardPile, ui.discardPile, ui.special, ui.ordering];
			for (const area of areas) {
				if (!area?.childNodes?.length) continue;
				for (const node of area.childNodes) {
					if (info.isTianmingCard(node)) return node;
				}
			}
			return null;
		},
		markTianmingCard(player, card) {
			if (!card) return;
			if (player) {
				player.storage.xu_tianming_card = card;
			}
			game.broadcastAll(c => {
				c.storage.xu_tianming = true;
			}, card);
			const owner = get.owner(card);
			if (owner && get.position(card) === "h") {
				owner.addGaintag([card], "eternal_visible_xu_tianming");
			} else {
				game.broadcastAll(c => {
					if (typeof c.addGaintag === "function") {
						c.addGaintag("eternal_visible_xu_tianming");
					}
				}, card);
			}
			get.info("xu_shouzhi")?.updateMarks();
		},
		trigger: {
			global: "gameDrawAfter",
			player: "enterGame",
		},
		forced: true,
		locked: false,
		filter(event, player) {
			return !player.storage.xu_tianming_inited;
		},
		async content(event, trigger, player) {
			const info = get.info("xu_tianming");
			player.storage.xu_tianming_inited = true;
			let tao = player.getCards("h", { name: "tao" })[0];
			if (!tao) {
				tao = get.cardPile2(c => c.name === "tao") || get.discardPile(c => c.name === "tao");
				if (!tao) {
					tao = game.createCard2("tao", "heart", 1);
				}
				if (player.countCards("h") > 0) {
					const replaceCard = player.getCards("h").randomGet();
					await player.lose(replaceCard, ui.ordering);
					await game.cardsGotoPile([replaceCard], () => ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length)] || null);
				}
				await player.gain(tao, "draw");
			}
			info.markTianmingCard(player, tao);
			game.log(player, "的起始手牌", tao, "成为", "#g“天命”牌");
		},
		onremove(player) {
			const card = player.storage.xu_tianming_card;
			if (card) {
				game.broadcastAll(c => {
					if (c && c.parentNode === ui.special) {
						ui.discardPile.appendChild(c);
					}
				}, card);
			}
			delete player.storage.xu_tianming_card;
			delete player.storage.xu_tianming_inited;
		},
		group: ["xu_tianming_leave", "xu_tianming_remove", "xu_tianming_wash"],
		subSkill: {
			leave: {
				audio: "xu_tianming",
				trigger: {
					player: "loseAfter",
					global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				priority: 10,
				forced: true,
				locked: false,
				filter(event, player) {
					const evt = event.getl(player);
					if (!evt || !evt.hs?.length) return false;
					const info = get.info("xu_tianming");
					return evt.hs.some(c => info.isTianmingCard(c) && get.position(c) !== "c");
				},
				async content(event, trigger, player) {
					const info = get.info("xu_tianming");
					const evt = trigger.getl(player);
					if (!evt || !evt.hs?.length) return;
					const cards = evt.hs.filter(c => info.isTianmingCard(c) && get.position(c) !== "c");
					for (const card of cards) {
						if (get.owner(card) === player && get.position(card) === "h") continue;
						const owner = get.owner(card);
						if (owner) {
							await owner.lose(card, ui.ordering);
						}
						await game.cardsGotoPile([card], () => ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length)] || null);
						game.log(card, "因", "#g〖天命〗", "洗入了牌堆");
					}
				},
				sub: true,
				sourceSkill: "xu_tianming",
			},
			remove: {
				audio: "xu_tianming",
				trigger: {
					global: ["cardsDiscardAfter", "loseAfter", "loseAsyncAfter"],
				},
				priority: 5,
				forced: true,
				locked: false,
				filter(event, player) {
					const info = get.info("xu_tianming");
					const card = info.findTianmingCard(player);
					if (!card || get.position(card, true) !== "d") return false;
					if (event.getl?.(player)?.hs?.includes(card)) return false;
					return true;
				},
				async content(event, trigger, player) {
					const info = get.info("xu_tianming");
					const card = info.findTianmingCard(player);
					if (!card || get.position(card, true) !== "d") return;
					await game.cardsGotoSpecial([card]);
					game.log(card, "因", "#g〖天命〗", "被移出游戏");
				},
				sub: true,
				sourceSkill: "xu_tianming",
			},
			wash: {
				audio: "xu_tianming",
				trigger: {
					global: "washCard",
				},
				forced: true,
				locked: false,
				filter(event, player) {
					return !!get.info("xu_tianming").findTianmingCard(player);
				},
				async content(event, trigger, player) {
					const info = get.info("xu_tianming");
					const card = info.findTianmingCard(player);
					if (!card) return;
					if (!(get.owner(card) === player && get.position(card) === "h")) {
						await player.gain(card, "gain2");
					}
					info.markTianmingCard(player, card);
					game.log(player, "因", "#g〖天命〗", "将", card, "置入手牌区");
				},
				sub: true,
				sourceSkill: "xu_tianming",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_shouzhi: {
		audio: "ext:虚界/audio:2",
		// 固定三席位：[0: 体力值唯一最大者, 1: 有“天命”牌的角色, 2: 你]（不顺延，首尾不相连）
		getShouzhiRoles(owner) {
			let maxHpPlayer = null;
			if (game.players.length) {
				let maxHp = -Infinity;
				let maxPlayers = [];
				for (const p of game.players) {
					if (p.hp > maxHp) {
						maxHp = p.hp;
						maxPlayers = [p];
					} else if (p.hp === maxHp) {
						maxPlayers.push(p);
					}
				}
				if (maxPlayers.length === 1) {
					maxHpPlayer = maxPlayers[0];
				}
			}
			const tmInfo = get.info("xu_tianming");
			let tianmingPlayer = null;
			const tmCard = tmInfo?.findTianmingCard(owner);
			if (tmCard) {
				const cardOwner = get.owner(tmCard);
				if (cardOwner && cardOwner.isIn() && get.position(tmCard) === "h") {
					tianmingPlayer = cardOwner;
				}
			}
			if (!tianmingPlayer && tmInfo) {
				tianmingPlayer = game.findPlayer(p => p.hasCards("h", c => tmInfo.isTianmingCard(c))) || null;
			}
			const selfPlayer = owner && owner.isIn() ? owner : null;
			return [maxHpPlayer, tianmingPlayer, selfPlayer];
		},
		// 重复次数：占 2 个席位返回 1，占 3 个席位返回 2（可叠加生效）
		getDuplicateCount(owner, target) {
			if (!owner || !target) return 0;
			const roles = get.info("xu_shouzhi").getShouzhiRoles(owner);
			const cnt = roles.filter(p => p === target).length;
			return Math.max(0, cnt - 1);
		},
		// 获取固定下一者目标：首尾不相连（仅 0→1 与 1→2），不顺延，不能自己拿自己
		getNextTargets(owner, current) {
			if (!owner || !current) return [];
			const roles = get.info("xu_shouzhi").getShouzhiRoles(owner);
			const targets = [];
			for (let i = 0; i < 2; i++) {
				if (roles[i] === current) {
					const next = roles[i + 1];
					if (next && next.isIn() && next !== current && next.countCards("h") > 0) {
						targets.push(next);
					}
				}
			}
			return targets;
		},
		// 刷新场上非“受制”拥有者的“受制”身份标记，便于直观区分
		updateMarks() {
			const info = get.info("xu_shouzhi");
			if (!info) return;
			const owners = game.players.filter(p => p.hasSkill("xu_shouzhi"));
			const labelMap = new Map();
			for (const owner of owners) {
				const roles = info.getShouzhiRoles(owner);
				const slotNames = ["体力值唯一最大者", "有“天命”牌的角色"];
				for (let i = 0; i < 2; i++) {
					const target = roles[i];
					if (!target || !target.isIn() || target === owner) continue;
					if (!labelMap.has(target)) labelMap.set(target, []);
					const list = labelMap.get(target);
					if (!list.includes(slotNames[i])) list.push(slotNames[i]);
				}
			}
			for (const p of game.players.concat(game.dead || [])) {
				const nextLabels = p.isIn() ? labelMap.get(p) || [] : [];
				const prevLabels = Array.isArray(p.storage.xu_shouzhi_mark) ? p.storage.xu_shouzhi_mark : [];
				const changed = prevLabels.length !== nextLabels.length || prevLabels.some((v, idx) => v !== nextLabels[idx]);
				if (nextLabels.length) {
					if (changed || !p.marks?.xu_shouzhi_mark) {
						game.broadcastAll(
							(target, labels) => {
								target.storage.xu_shouzhi_mark = labels;
							},
							p,
							nextLabels
						);
						p.markSkill("xu_shouzhi_mark");
					}
				} else if (p.marks?.xu_shouzhi_mark || p.storage.xu_shouzhi_mark) {
					game.broadcastAll(target => {
						delete target.storage.xu_shouzhi_mark;
					}, p);
					p.unmarkSkill("xu_shouzhi_mark");
				}
			}
		},
		mark: true,
		marktext: "制",
		intro: {
			name: "受制",
			content(storage, player) {
				const roles = get.info("xu_shouzhi").getShouzhiRoles(player);
				return [
					`体力值唯一最大者：${roles[0] ? get.translation(roles[0]) : "无"}`,
					`有“天命”牌的角色：${roles[1] ? get.translation(roles[1]) : "无"}`,
					`你：${roles[2] ? get.translation(roles[2]) : "无"}`,
				].join("<br>");
			},
		},
		init(player) {
			get.info("xu_shouzhi").updateMarks();
		},
		onremove(player) {
			get.info("xu_shouzhi").updateMarks();
		},
		global: "xu_shouzhi_global",
		group: ["xu_shouzhi_draw", "xu_shouzhi_sync"],
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return get.info("xu_shouzhi").getNextTargets(player, event.player).length > 0;
		},
		async cost(event, trigger, player) {
			const targets = get.info("xu_shouzhi").getNextTargets(player, trigger.player);
			if (!targets.length) return;
			const target = targets[0];
			const result = await trigger.player
				.chooseBool({
					prompt: get.prompt("xu_shouzhi", target),
					prompt2: `是否获得${get.translation(target)}的一张手牌？`,
					ai() {
						const viewer = get.player();
						const aim = get.event().aim;
						return get.attitude(viewer, aim) <= 0;
					},
				})
				.set("aim", target)
				.forResult();
			if (result?.bool) {
				event.result = {
					bool: true,
					targets: [target],
				};
			}
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			if (!trigger.player?.isIn() || !target?.isIn() || !target.countCards("h")) return;
			const result = await trigger.player.gainPlayerCard(target, "h", true).forResult();
			if (result?.bool) {
				game.log(trigger.player, "因", "#g〖受制〗", "获得了", target, "的一张手牌");
			}
		},
		subSkill: {
			draw: {
				audio: "xu_shouzhi",
				trigger: {
					global: "phaseDrawBegin2",
				},
				forced: true,
				locked: false,
				filter(event, player) {
					if (event.numFixed) return false;
					return get.info("xu_shouzhi").getDuplicateCount(player, event.player) > 0;
				},
				async content(event, trigger, player) {
					const dup = get.info("xu_shouzhi").getDuplicateCount(player, trigger.player);
					if (dup > 0) {
						const addNum = dup * 2;
						trigger.num += addNum;
						game.log(trigger.player, "因", "#g〖受制〗", "额外摸", get.cnNumber(addNum), "张牌");
					}
				},
				sub: true,
				sourceSkill: "xu_shouzhi",
			},
			sync: {
				charlotte: true,
				silent: true,
				forced: true,
				locked: false,
				popup: false,
				trigger: {
					global: [
						"gameDrawAfter",
						"enterGame",
						"phaseBegin",
						"phaseEnd",
						"changeHpAfter",
						"damageEnd",
						"recoverEnd",
						"loseHpEnd",
						"loseMaxHpEnd",
						"gainMaxHpEnd",
						"dieAfter",
						"gainAfter",
						"loseAfter",
						"loseAsyncAfter",
						"cardsDiscardAfter",
						"equipAfter",
						"addJudgeAfter",
						"addToExpansionAfter",
						"washCard",
					],
				},
				async content(event, trigger, player) {
					get.info("xu_shouzhi").updateMarks();
				},
				sub: true,
				sourceSkill: "xu_shouzhi",
			},
			mark: {
				charlotte: true,
				marktext: "制",
				intro: {
					name: "受制",
					markcount(storage, player) {
						return Array.isArray(storage) && storage.length > 1 ? storage.length : undefined;
					},
					content(storage, player) {
						if (!Array.isArray(storage) || !storage.length) return "当前为“受制”角色";
						return "当前“受制”身份：" + storage.join("、");
					},
				},
				sub: true,
				sourceSkill: "xu_shouzhi",
			},
			global: {
				charlotte: true,
				mod: {
					maxHandcard(player, num) {
						const info = get.info("xu_shouzhi");
						if (!info) return;
						let bonus = 0;
						for (const owner of game.players) {
							if (owner.hasSkill("xu_shouzhi")) {
								bonus += info.getDuplicateCount(owner, player) * 2;
							}
						}
						if (bonus > 0) return num + bonus;
					},
				},
				ai: {
					viewHandcard: true,
					skillTagFilter(player, tag, arg) {
						if (!arg || player === arg) return false;
						const info = get.info("xu_shouzhi");
						if (!info) return false;
						return game.hasPlayer(owner => {
							if (!owner.hasSkill("xu_shouzhi")) return false;
							const roles = info.getShouzhiRoles(owner);
							return roles.includes(player) && roles.includes(arg);
						});
					},
				},
				sub: true,
				sourceSkill: "xu_shouzhi",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_zhenlong: {
		audio: "ext:虚界/audio:2",
		zhuSkill: true,
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			const szInfo = get.info("xu_shouzhi");
			if (!szInfo) return false;
			if (!szInfo.getShouzhiRoles(player).includes(event.player)) return false;
			return ui.cardPile.childNodes.length + ui.discardPile.childNodes.length > 0;
		},
		prompt2: "亮出牌堆顶三张牌，获得其中的“天命”牌并弃置其余牌",
		check(event, player) {
			const tmInfo = get.info("xu_tianming");
			if (!tmInfo) return false;
			return !player.hasCards("h", c => tmInfo.isTianmingCard(c));
		},
		async content(event, trigger, player) {
			const cards = get.cards(3);
			if (!cards.length) return;
			await game.cardsGotoOrdering(cards);
			await player.showCards(cards, `${get.translation(player)}发动了〖真龙〗`);
			const tmInfo = get.info("xu_tianming");
			const tmCards = cards.filter(c => tmInfo.isTianmingCard(c));
			const otherCards = cards.filter(c => !tmInfo.isTianmingCard(c));
			if (tmCards.length) {
				await player.gain(tmCards, "gain2");
				for (const card of tmCards) {
					tmInfo.markTianmingCard(player, card);
				}
			}
			if (otherCards.length) {
				await game.cardsDiscard(otherCards);
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	_xu_zhenlong_dying: {
		charlotte: true,
		superCharlotte: true,
		trigger: {
			player: "dying",
		},
		forced: true,
		locked: false,
		popup: false,
		filter(event, player) {
			if (player.hasSkill("xu_zhenlong")) return false;
			const names = [player.name, player.name1, player.name2].filter(Boolean);
			return names.some(name => name === "xu_liuxie" || lib.character[name]?.skills?.includes("xu_zhenlong"));
		},
		async content(event, trigger, player) {
			player.logSkill("xu_zhenlong");
			player.addSkill("xu_zhenlong");
			const tmInfo = get.info("xu_tianming");
			if (!tmInfo) return;
			const card = tmInfo.findTianmingCard(player);
			if (card && !(get.owner(card) === player && get.position(card) === "h")) {
				await player.gain(card, "gain2");
				tmInfo.markTianmingCard(player, card);
			}
		},
	},

	// 虚谋张角 - 疗民
	xu_liaomin: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		selectCard: -1,
		filterCard: () => false,
		popname: true,
		mark: true,
		marktext: "疗",
		intro: {
			name: "疗民",
			markcount() {
				const { taos, shas } = get.info("xu_liaomin").getDiscardStats();
				return `${taos.length}/${shas.length}`;
			},
			content() {
				const { taos, shas } = get.info("xu_liaomin").getDiscardStats();
				const canUse = taos.length < shas.length;
				return [
					`弃牌堆【桃】：${taos.length}张`,
					`弃牌堆【杀】：${shas.length}张`,
					`当前状态：${canUse ? `可发动（需洗回${taos.length}张【杀】）` : "不可发动"}`,
				].join("<br>");
			},
		},
		group: ["xu_liaomin_sync"],
		subSkill: {
			sync: {
				charlotte: true,
				silent: true,
				forced: true,
				locked: false,
				popup: false,
				trigger: {
					global: [
						"cardsDiscardAfter",
						"loseAfter",
						"loseAsyncAfter",
						"gainAfter",
						"cardsGotoPileAfter",
						"cardsGotoSpecialAfter",
						"washCard",
						"phaseBegin",
						"phaseEnd",
					],
				},
				async content(event, trigger, player) {
					player.markSkill("xu_liaomin");
				},
				sub: true,
				sourceSkill: "xu_liaomin",
			},
		},
		viewAs: {
			name: "tao",
			isCard: true,
		},
		getDiscardStats() {
			const taos = [];
			const shas = [];
			for (const c of Array.from(ui.discardPile.childNodes)) {
				if (c.name === "tao") {
					taos.push(c);
				} else if (c.name === "sha") {
					shas.push(c);
				}
			}
			return { taos, shas };
		},
		filter(event, player) {
			const { taos, shas } = get.info("xu_liaomin").getDiscardStats();
			if (taos.length >= shas.length) return false;
			const filterCard = typeof event.filterCard === "function" ? event.filterCard : get.filter(event.filterCard);
			return !!filterCard({ name: "tao", isCard: true }, player, event);
		},
		async precontent(event, trigger, player) {
			const { taos, shas } = get.info("xu_liaomin").getDiscardStats();
			const x = taos.length;
			if (x <= 0) return;
			if (shas.length < x) return;
			let chosen;
			if (shas.length === x) {
				chosen = shas;
			} else {
				const result = await player
					.chooseCardButton(shas, x, true, "疗民：选择" + get.cnNumber(x) + "张【杀】洗回牌堆")
					.set("ai", button => 6 - get.value(button.link))
					.forResult();
				chosen = result?.links?.length ? result.links : shas.randomGets(x);
			}
			if (!chosen || !chosen.length) return;
			await game.cardsGotoPile(chosen, () => ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length)] || null);
			game.log(player, "将", chosen, "洗入了牌堆");
		},
		hiddenCard(player, name) {
			if (name !== "tao") return false;
			const { taos, shas } = get.info("xu_liaomin").getDiscardStats();
			return taos.length < shas.length;
		},
		ai: {
			save: true,
			order: 4,
			skillTagFilter(player) {
				const { taos, shas } = get.info("xu_liaomin").getDiscardStats();
				return taos.length < shas.length;
			},
			threaten: 1.4,
		},
	},

	// 虚谋张角 - 覆汉
	xu_mfuhan: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "phaseEnd",
		},
		mark: true,
		marktext: "覆",
		intro: {
			name: "覆汉",
			markcount(storage, player) {
				return player.storage.xu_mfuhan_count || 0;
			},
			content(storage, player) {
				const x = player.storage.xu_mfuhan_count || 0;
				return `上次洗牌后已发动〖覆汉〗${x}次<br>下次发动亮出至少${x + 1}张【杀】时终止`;
			},
		},
		init(player) {
			if (typeof player.storage.xu_mfuhan_count !== "number") {
				player.storage.xu_mfuhan_count = 0;
				player.syncStorage("xu_mfuhan_count");
			}
			player.markSkill("xu_mfuhan");
		},
		filter(event, player) {
			return player.hasHistory("useCard") && ui.cardPile.childNodes.length + ui.discardPile.childNodes.length > 0;
		},
		prompt2: "亮出牌堆顶三张牌，使用其中的雷【杀】、【铁索连环】或【闪电】，亮出至少X+1张【杀】时终止（X为至上次洗牌前你发动“覆汉”的次数）",
		check(event, player) {
			const top = Array.from(ui.cardPile.childNodes).slice(0, 3);
			if (!top.length) return false;
			return top.some(c => c.name === "sha" || c.name === "tiesuo");
		},
		group: ["xu_mfuhan_wash"],
		subSkill: {
			wash: {
				charlotte: true,
				silent: true,
				forced: true,
				locked: false,
				popup: false,
				trigger: {
					global: "washCard",
				},
				async content(event, trigger, player) {
					player.storage.xu_mfuhan_count = 0;
					player.syncStorage("xu_mfuhan_count");
					player.markSkill("xu_mfuhan");
				},
				sub: true,
				sourceSkill: "xu_mfuhan",
			},
		},
		onremove(player) {
			delete player.storage.xu_mfuhan_count;
			player.unmarkSkill("xu_mfuhan");
		},
		async content(event, trigger, player) {
			const prev = player.storage.xu_mfuhan_count || 0;
			const x = prev + 1;
			player.storage.xu_mfuhan_count = prev + 1;
			player.syncStorage("xu_mfuhan_count");
			player.markSkill("xu_mfuhan");
			let shaCount = 0;
			let guard = 0;
			while (player.isIn() && guard < 100) {
				guard++;
				const cards = get.cards(3);
				if (!cards.length) break;
				await game.cardsGotoOrdering(cards);
				await player.showCards(cards, `${get.translation(player)}发动了〖覆汉〗`);
				shaCount += cards.filter(c => c.name === "sha").length;
				for (const c of cards) {
					const usable =
						(c.name === "sha" && (typeof c.hasNature === "function" ? c.hasNature("thunder") : get.nature(c) === "thunder")) ||
						c.name === "tiesuo" ||
						c.name === "shandian";
					if (!usable) continue;
					if (get.position(c, true) !== "o") continue;
					if (!player.hasUseTarget(c, null, false)) continue;
					await player.chooseUseTarget({ card: c, forced: true, addCount: false });
				}
				const left = cards.filter(c => get.position(c, true) === "o");
				if (left.length) await game.cardsDiscard(left);
				if (shaCount >= x) break;
			}
		},
		ai: {
			threaten: 1.6,
		},
	},

	// 虚孙皎 - 折续
	xu_zhexu: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		canTriggerThisTurn(player) {
			return player.storage.xu_zhexu_usedPhase !== game.phaseNumber;
		},
		hasUnconnectedHandcard(target) {
			return !!target && target.isIn() && target.hasCards("h", card => !get.is.connectedCard(card));
		},
		getLostPlayersThisTurn(player) {
			const record = player.storage.xu_zhexu_lost;
			if (!record || record.phase !== game.phaseNumber) return [];
			return record.players || [];
		},
		recordLostPlayers(player, lostPlayers) {
			if (!lostPlayers.length) return;
			let record = player.storage.xu_zhexu_lost;
			if (!record || record.phase !== game.phaseNumber) {
				record = { phase: game.phaseNumber, players: [] };
				player.storage.xu_zhexu_lost = record;
			}
			for (const p of lostPlayers) {
				if (p && !record.players.includes(p)) {
					record.players.push(p);
				}
			}
		},
		async doZhexu(player, target) {
			player.storage.xu_zhexu_usedPhase = game.phaseNumber;
			let roundRec = player.storage.xu_zhexu_round;
			if (!roundRec || roundRec.round !== game.roundNumber) {
				roundRec = { round: game.roundNumber, count: 0 };
				player.storage.xu_zhexu_round = roundRec;
			}
			roundRec.count++;
			const x = roundRec.count;
			await player.draw(x);
			if (!player.isIn() || !target?.isIn()) return;
			const myCards = player.getCards("h", card => !get.is.connectedCard(card));
			const targetCards = target.getCards("h", card => !get.is.connectedCard(card));
			if (!myCards.length || !targetCards.length) return;

			let myCard = myCards[0];
			if (myCards.length > 1) {
				const myRes = await player
					.chooseCard({
						position: "h",
						selectCard: 1,
						forced: true,
						prompt: "折续：选择你的一张未被连接的手牌进行连接",
						filterCard(card) {
							return !get.is.connectedCard(card);
						},
						ai(card) {
							return 6 - get.value(card);
						},
					})
					.forResult();
				if (myRes?.cards?.length) {
					myCard = myRes.cards[0];
				}
			}

			let targetCard = targetCards[0];
			if (targetCards.length > 1) {
				const targetRes = await player
					.choosePlayerCard({
						target,
						position: "h",
						forced: true,
						prompt: `折续：选择${get.translation(target)}的一张未被连接的手牌进行连接`,
						filterButton(button) {
							return !get.is.connectedCard(button.link);
						},
					})
					.forResult();
				if (targetRes?.links?.length) {
					targetCard = targetRes.links[0];
				} else if (targetRes?.cards?.length) {
					targetCard = targetRes.cards[0];
				}
			}

			if (myCard && get.owner(myCard) === player && get.position(myCard) === "h") {
				await player.connectCards({ cards: [myCard], source: player });
			}
			if (targetCard && get.owner(targetCard) === target && get.position(targetCard) === "h") {
				await target.connectCards({ cards: [targetCard], source: player });
			}
		},
		onremove(player) {
			delete player.storage.xu_zhexu_usedPhase;
			delete player.storage.xu_zhexu_round;
			delete player.storage.xu_zhexu_lost;
			delete player.storage.xu_zhexu_slashPhase;
		},
		filter(event, player) {
			const info = get.info("xu_zhexu");
			if (!info.canTriggerThisTurn(player)) return false;
			return game.hasPlayer(target => target !== player && info.hasUnconnectedHandcard(target));
		},
		filterTarget(card, player, target) {
			return target !== player && get.info("xu_zhexu").hasUnconnectedHandcard(target);
		},
		selectTarget: 1,
		async content(event, trigger, player) {
			await get.info("xu_zhexu").doZhexu(player, event.target);
		},
		group: ["xu_zhexu_trigger", "xu_zhexu_record", "xu_zhexu_lose"],
		subSkill: {
			trigger: {
				audio: "xu_zhexu",
				trigger: {
					global: ["gainAfter", "loseAsyncAfter"],
				},
				getIndex(event, player) {
					const info = get.info("xu_zhexu");
					if (!info.canTriggerThisTurn(player)) return [];
					return game
						.filterPlayer(target => {
							if (target === player || !info.hasUnconnectedHandcard(target)) return false;
							const gained = event.getg ? event.getg(target) : event.player === target ? event.cards : [];
							if (!gained || !gained.length) return false;
							const drawEvt = event.getParent("phaseDraw", true);
							return !drawEvt || drawEvt.player !== target;
						})
						.sortBySeat();
				},
				filter(event, player, triggername, target) {
					const info = get.info("xu_zhexu");
					return info.canTriggerThisTurn(player) && info.hasUnconnectedHandcard(target);
				},
				logTarget(event, player, triggername, target) {
					return target;
				},
				async cost(event, trigger, player) {
					const target = event.indexedData;
					const roundRec = player.storage.xu_zhexu_round;
					const nextX = roundRec && roundRec.round === game.roundNumber ? roundRec.count + 1 : 1;
					const result = await player
						.chooseBool({
							prompt: get.prompt("xu_zhexu", target),
							prompt2: `摸${get.cnNumber(nextX)}张牌，并连接你与${get.translation(target)}各一张未被连接的手牌`,
							ai() {
								return true;
							},
						})
						.forResult();
					if (result?.bool) {
						event.result = {
							bool: true,
							targets: [target],
						};
					}
				},
				async content(event, trigger, player) {
					const target = event.targets?.[0];
					if (!target) return;
					await get.info("xu_zhexu").doZhexu(player, target);
				},
				sub: true,
				sourceSkill: "xu_zhexu",
			},
			record: {
				charlotte: true,
				silent: true,
				forced: true,
				locked: false,
				popup: false,
				firstDo: true,
				priority: 100,
				trigger: {
					global: ["loseAfter", "loseAsyncAfter", "equipAfter", "addJudgeAfter", "addToExpansionAfter", "gainAfter"],
				},
				filter(event, player) {
					if (!event.getl) return false;
					return game.hasPlayer2(current => {
						const hs = event.getl(current)?.hs ?? [];
						return hs.some(card => get.is.connectedCard(card));
					});
				},
				async content(event, trigger, player) {
					const lostPlayers = game.filterPlayer2(current => {
						const hs = trigger.getl(current)?.hs ?? [];
						return hs.some(card => get.is.connectedCard(card));
					});
					const alreadyLost = get.info("xu_zhexu").getLostPlayersThisTurn(player).includes(player);
					get.info("xu_zhexu").recordLostPlayers(player, lostPlayers);
					if (!alreadyLost && lostPlayers.includes(player)) {
						trigger._xu_zhexu_first = player;
					}
				},
				sub: true,
				sourceSkill: "xu_zhexu",
			},
			lose: {
				audio: "xu_zhexu",
				forced: true,
				locked: false,
				lastDo: true,
				trigger: {
					player: "loseAfter",
					global: ["loseAsyncAfter", "equipAfter", "addJudgeAfter", "addToExpansionAfter", "gainAfter"],
				},
				filter(event, player) {
					if (player.storage.xu_zhexu_slashPhase === game.phaseNumber) return false;
					if (event._xu_zhexu_first !== player) return false;
					const lost = get.info("xu_zhexu").getLostPlayersThisTurn(player);
					return lost.some(
						t => t && t.isIn() && (t === player || player.canUse({ name: "sha", isCard: true }, t, false))
					);
				},
				async content(event, trigger, player) {
					player.storage.xu_zhexu_slashPhase = game.phaseNumber;
					const lost = get.info("xu_zhexu").getLostPlayersThisTurn(player);
					const candidates = lost.filter(
						t => t && t.isIn() && (t === player || player.canUse({ name: "sha", isCard: true }, t, false))
					);
					if (!candidates.length) return;
					const maxHand = Math.max(...candidates.map(t => t.countCards("h")));
					const topTargets = candidates.filter(t => t.countCards("h") === maxHand);
					let target = topTargets[0];
					if (topTargets.length > 1) {
						const res = await player
							.chooseTarget({
								forced: true,
								prompt: "折续：选择一名本回合失去连接牌且手牌数最多的角色，视为对其使用一张【杀】",
								filterTarget(card, p, t) {
									return get.event().topTargets.includes(t);
								},
								ai(t) {
									return get.effect(t, { name: "sha", isCard: true }, get.player(), get.player());
								},
							})
							.set("topTargets", topTargets)
							.forResult();
						if (res?.targets?.length) {
							target = res.targets[0];
						}
					}
					if (target && target.isIn()) {
						await player.useCard({ name: "sha", isCard: true }, target, false);
					}
				},
				sub: true,
				sourceSkill: "xu_zhexu",
			},
		},
		ai: {
			order: 7,
			result: {
				target(player, target) {
					return get.attitude(player, target) < 0 ? -1 : 0.5;
				},
			},
			threaten: 1.5,
		},
	},
	xu_zhuanxie: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		filter(event, player) {
			return player.hasUseTarget({ name: "shunshou", isCard: true });
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseTarget(
					get.prompt("xu_zhuanxie"),
					"视为使用一张【顺手牵羊】并重铸获得牌",
					(card, player, target) => player.canUse({ name: "shunshou", isCard: true }, target)
				)
				.set("ai", target => {
					const p = _status.event.player;
					return get.effect(target, { name: "shunshou", isCard: true }, p, p);
				})
				.forResult();
			event.result = {
				bool: result.bool,
				targets: result.targets,
			};
		},
		async content(event, trigger, player) {
			let targets = event.targets;
			if (!targets?.length) {
				if (!player.hasUseTarget({ name: "shunshou", isCard: true })) return;
				const res = await player
					.chooseTarget(
						get.prompt("xu_zhuanxie"),
						"视为使用一张【顺手牵羊】并重铸获得牌",
						(card, player, target) => player.canUse({ name: "shunshou", isCard: true }, target)
					)
					.set("ai", target => {
						const p = _status.event.player;
						return get.effect(target, { name: "shunshou", isCard: true }, p, p);
					})
					.forResult();
				if (!res?.bool || !res.targets?.length) return;
				targets = res.targets;
			}
			const useNext = player.useCard({ name: "shunshou", isCard: true }, targets, false);
			await useNext;
			if (!player.isIn()) return;
			const gainedCards = player
				.getHistory("gain", evt => evt.getParent("useCard") === useNext)
				.flatMap(evt => evt.cards)
				.unique();
			const toRecast = gainedCards.filter(c => player.getCards("h").includes(c));
			if (!toRecast.length) return;
			const oldCard = toRecast[0];
			const oldType = get.type(oldCard, "trick");
			const recastNext = player.recast(toRecast);
			await recastNext;
			if (!player.isIn()) return;
			const newCards = player
				.getHistory("gain", evt => evt.getParent("recast") === recastNext)
				.flatMap(evt => evt.cards)
				.unique();
			const newCard = newCards[0];
			if (newCard && get.type(newCard, "trick") === oldType) {
				if (player.getCards("h").includes(newCard)) {
					await player.showCards(newCard, `${get.translation(player)}发动了〖转挟〗`);
				}
				await player.draw();
			} else if (get.position(oldCard, true) === "d") {
				await game.cardsGotoPile([oldCard], "insert");
				game.log(player, "将", oldCard, "置于牌堆顶");
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_xiajian: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		filter(event, player) {
			return (
				ui.cardPile.childNodes.length + ui.discardPile.childNodes.length > 0 &&
				game.hasPlayer(current => current !== player)
			);
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseBool(get.prompt("xu_xiajian"), "亮出牌堆顶一张牌并令一名其他角色视为使用")
				.set("ai", () => {
					const p = _status.event.player;
					// 只要场上有友方或其他可操控角色，通常发动收益为正；仅在自己濒死且无友方时保守
					const hasAlly = game.hasPlayer(t => t !== p && get.attitude(p, t) > 0);
					return hasAlly || p.hp >= 2;
				})
				.forResult();
			event.result = {
				bool: result.bool,
			};
		},
		async content(event, trigger, player) {
			const cards = get.cards(1);
			if (!cards.length) return;
			const card = cards[0];
			await game.cardsGotoOrdering(cards);
			await player.showCards(cards, `${get.translation(player)}发动了〖狎谏〗`);
			if (get.type(card) === "delay") {
				const res = await player
					.chooseTarget(
						"狎谏：选择一名其他角色，与其各摸一张牌，然后手牌较多方发动一次〖转挟〗",
						true,
						(c, p, target) => target !== p
					)
					.set("ai", target => {
						const p = _status.event.player;
						const att = get.attitude(p, target);
						const myHand = p.countCards("h");
						const hisHand = target.countCards("h");
						if (att > 0) return att + (myHand >= hisHand ? 2 : 1);
						return myHand > hisHand ? 0.5 : -2;
					})
					.forResult();
				await game.cardsDiscard(cards);
				if (!res?.bool || !res.targets?.length) return;
				const target = res.targets[0];
				await player.draw();
				if (target.isIn()) {
					await target.draw();
				}
				let morePlayer = null;
				if (player.isIn() && target.isIn()) {
					const pNum = player.countCards("h");
					const tNum = target.countCards("h");
					if (pNum > tNum) morePlayer = player;
					else if (tNum > pNum) morePlayer = target;
				}
				if (morePlayer && morePlayer.hasUseTarget({ name: "shunshou", isCard: true })) {
					const zxRes = await morePlayer
						.chooseTarget(
							get.prompt("xu_zhuanxie"),
							"视为使用一张【顺手牵羊】并重铸获得牌",
							(c, p, t) => p.canUse({ name: "shunshou", isCard: true }, t)
						)
						.set("ai", t => {
							const p = _status.event.player;
							return get.effect(t, { name: "shunshou", isCard: true }, p, p);
						})
						.forResult();
					if (zxRes?.bool && zxRes.targets?.length) {
						await morePlayer.useSkill("xu_zhuanxie", zxRes.targets);
					}
				}
			} else {
				const vcard = { name: card.name, nature: card.nature, isCard: true };
				const canUse =
					get.type(card) !== "equip" &&
					game.hasPlayer(current => current !== player && current.hasUseTarget(vcard, true, false));
				if (!canUse) {
					await game.cardsDiscard(cards);
					return;
				}
				const res = await player
					.chooseTarget(
						`狎谏：令一名其他角色视为使用${get.translation(vcard)}`,
						true,
						(c, p, target) => target !== p && target.hasUseTarget(get.event().vcard, true, false)
					)
					.set("vcard", vcard)
					.set("ai", target => {
						const p = _status.event.player;
						const vc = _status.event.vcard;
						const att = get.attitude(p, target);
						const val = get.value(vc, target);
						return att * (val > 0 ? val : 1);
					})
					.forResult();
				await game.cardsDiscard(cards);
				if (res?.bool && res.targets?.length) {
					const target = res.targets[0];
					if (target.isIn() && target.hasUseTarget(vcard, true, false)) {
						await target.chooseUseTarget({
							card: vcard,
							forced: true,
							addCount: false,
						});
					}
				}
			}
		},
		ai: {
			threaten: 1.4,
		},
	},

	// 虚程昱 - 衡察 / 伏袭
	xu_hengcha: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseUseBegin",
		},
		getItems(player) {
			if (!Array.isArray(player.storage.xu_hengcha)) {
				player.storage.xu_hengcha = ["guohe", "juedou", "sha"];
			}
			return player.storage.xu_hengcha;
		},
		init(player) {
			if (!Array.isArray(player.storage.xu_hengcha)) {
				player.storage.xu_hengcha = ["guohe", "juedou", "sha"];
				player.syncStorage("xu_hengcha");
			}
			game.broadcastAll(() => {
				if (!lib.card.chuqibuyi) {
					lib.card.chuqibuyi = {
						audio: true,
						enable: true,
						type: "trick",
						fullskin: true,
						filterTarget(card, player, target) {
							return target !== player && target.countCards("h") > 0;
						},
						async content(event, trigger, player) {
							const { target, card } = event;
							if (player.isDead() || !target.countCards("h")) return;
							const result = await player.choosePlayerCard(target, "h", true).forResult();
							if (!result?.bool || !result.cards?.length) return;
							await target.showCards(result.cards);
							if (get.suit(card) !== get.suit(result.cards[0])) {
								await target.damage();
							}
						},
						ai: {
							basic: {
								order: 5,
								useful: 2,
								value: 6,
							},
							result: {
								target: -1.5,
							},
						},
					};
				}
				if (!lib.translate.chuqibuyi) lib.translate.chuqibuyi = "出其不意";
				if (!lib.translate.chuqibuyi_info) {
					lib.translate.chuqibuyi_info = "出牌阶段，对一名有手牌的其他角色使用。你展示其一张手牌，若此牌与【出其不意】的花色不同，则你对其造成1点伤害。";
				}
			});
		},
		filter(event, player) {
			const items = get.info("xu_hengcha").getItems(player);
			const pool = items.length ? items : ["chuqibuyi"];
			return game.hasPlayer(target => target !== player && pool.some(name => player.canUse({ name, isCard: true }, target, false, false)));
		},
		async cost(event, trigger, player) {
			const items = get.info("xu_hengcha").getItems(player);
			const pool = items.length ? items.slice() : ["chuqibuyi"];
			const tip = items.length ? items.map(n => `【${get.translation(n)}】`).join(" / ") : "【出其不意】";
			const result = await player
				.chooseTarget(
					get.prompt("xu_hengcha"),
					`观看一名其他角色的手牌并视为对其使用一张：${tip}`,
					(card, p, target) => {
						const curPool = _status.event.pool;
						return target !== p && curPool.some(name => p.canUse({ name, isCard: true }, target, false, false));
					}
				)
				.set("pool", pool)
				.set("ai", target => {
					const p = _status.event.player;
					const curPool = _status.event.pool;
					const scores = curPool
						.filter(name => p.canUse({ name, isCard: true }, target, false, false))
						.map(name => get.effect(target, { name, isCard: true }, p, p));
					return scores.length ? Math.max(...scores) : 0;
				})
				.forResult();
			event.result = {
				bool: result.bool,
				targets: result.targets,
			};
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (!target || !target.isIn()) return;
			if (target.countCards("h") > 0) {
				await player.viewHandcards(target);
			}
			const items = get.info("xu_hengcha").getItems(player);
			const pool = items.length ? items : ["chuqibuyi"];
			const usable = pool.filter(name => player.canUse({ name, isCard: true }, target, false, false));
			if (!usable.length) return;
			let chosenName = usable[0];
			if (usable.length > 1) {
				const list = usable.map(name => [get.type(name), "", name]);
				const res = await player
					.chooseButton([`衡察：选择对${get.translation(target)}视为使用的牌`, [list, "vcard"]], true)
					.set("targetx", target)
					.set("ai", button => {
						const p = _status.event.player;
						const t = _status.event.targetx;
						return get.effect(t, { name: button.link[2], isCard: true }, p, p);
					})
					.forResult();
				if (res?.bool && res.links?.length) {
					chosenName = res.links[0][2];
				}
			}
			await player.useCard({ name: chosenName, isCard: true }, target, false);
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_fuxi: {
		audio: "ext:虚界/audio:2",
		marktext: "伏",
		intro: {
			name: "伏袭",
			markcount(storage, player) {
				const rec = player.storage.xu_fuxi_used;
				if (!rec || rec.round !== game.roundNumber || !rec.used?.length) return 0;
				return rec.used.length;
			},
			content(storage, player) {
				const rec = player.storage.xu_fuxi_used;
				const used = rec && rec.round === game.roundNumber && Array.isArray(rec.used) ? rec.used : [];
				if (!used.length) return "本轮尚未使用过〖伏袭〗牌";
				return `本轮已使用：${used.map(n => `【${get.translation(n)}】`).join("、")}`;
			},
		},
		trigger: {
			player: "phaseEnd",
		},
		init(player) {
			if (!Array.isArray(player.storage.xu_fuxi)) {
				player.storage.xu_fuxi = [];
				player.syncStorage("xu_fuxi");
			}
		},
		onremove(player) {
			delete player.storage.xu_fuxi_used;
			player.unmarkSkill("xu_fuxi");
		},
		filter(event, player) {
			if (!player.hasSkill("xu_hengcha")) return false;
			return get.info("xu_hengcha").getItems(player).length > 0;
		},
		async cost(event, trigger, player) {
			const items = get.info("xu_hengcha").getItems(player);
			const list = items.map(name => [get.type(name), "", name]);
			const result = await player
				.chooseButton(["伏袭：是否将〖衡察〗的一项移入〖伏袭〗末尾？", [list, "vcard"]])
				.set("ai", button => {
					const name = button.link[2];
					if (name === "guohe") return 3;
					if (name === "sha") return 2;
					return 1.5;
				})
				.forResult();
			if (result?.bool && result.links?.length) {
				event.result = {
					bool: true,
					cost_data: result.links[0][2],
				};
			}
		},
		async content(event, trigger, player) {
			const name = event.cost_data;
			if (!name) return;
			const hc = get.info("xu_hengcha").getItems(player);
			if (!hc.includes(name)) return;
			hc.remove(name);
			if (!Array.isArray(player.storage.xu_fuxi)) {
				player.storage.xu_fuxi = [];
			}
			player.storage.xu_fuxi.push(name);
			player.syncStorage("xu_hengcha");
			player.syncStorage("xu_fuxi");
			game.log(player, "将〖衡察〗中的", `#y【${get.translation(name)}】`, "移入了〖伏袭〗末尾");
		},
		group: ["xu_fuxi_use", "xu_fuxi_clear"],
		subSkill: {
			clear: {
				trigger: {
					global: "roundStart",
				},
				forced: true,
				silent: true,
				charlotte: true,
				async content(event, trigger, player) {
					delete player.storage.xu_fuxi_used;
					player.syncStorage("xu_fuxi_used");
					player.unmarkSkill("xu_fuxi");
				},
				sub: true,
				sourceSkill: "xu_fuxi",
			},
			use: {
				audio: "xu_fuxi",
				trigger: {
					global: "phaseJieshuBegin",
				},
				getUnused(player) {
					const items = Array.isArray(player.storage.xu_fuxi) ? player.storage.xu_fuxi : [];
					const rec = player.storage.xu_fuxi_used;
					const used = rec && rec.round === game.roundNumber ? rec.used : [];
					return items.filter(name => !used.includes(name));
				},
				filter(event, player) {
					if (!event.player || event.player === player || !event.player.isIn()) return false;
					const unused = get.info("xu_fuxi_use").getUnused(player);
					return unused.some(name => player.canUse({ name, isCard: true }, event.player, false, false));
				},
				async cost(event, trigger, player) {
					const target = trigger.player;
					const unused = get.info("xu_fuxi_use").getUnused(player);
					const usable = unused.filter(name => player.canUse({ name, isCard: true }, target, false, false));
					if (!usable.length) return;
					const list = usable.map(name => [get.type(name), "", name]);
					const result = await player
						.chooseButton([`伏袭：是否对${get.translation(target)}视为使用一张牌？`, [list, "vcard"]])
						.set("targetx", target)
						.set("ai", button => {
							const p = _status.event.player;
							const t = _status.event.targetx;
							return get.effect(t, { name: button.link[2], isCard: true }, p, p);
						})
						.forResult();
					if (result?.bool && result.links?.length) {
						event.result = {
							bool: true,
							targets: [target],
							cost_data: result.links[0][2],
						};
					}
				},
				async content(event, trigger, player) {
					const target = event.targets[0];
					const name = event.cost_data;
					if (!target || !target.isIn() || !name) return;
					if (!player.storage.xu_fuxi_used || player.storage.xu_fuxi_used.round !== game.roundNumber) {
						player.storage.xu_fuxi_used = { round: game.roundNumber, used: [] };
					}
					player.storage.xu_fuxi_used.used.add(name);
					player.syncStorage("xu_fuxi_used");
					player.markSkill("xu_fuxi");
					await player.useCard({ name, isCard: true }, target, false);
				},
				sub: true,
				sourceSkill: "xu_fuxi",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},

	// ===================== 虚曹丕（Kim御马设计）=====================
	// 不侠：出牌阶段限两次，可与一名角色区域（手牌/装备）内的牌拼点
	xu_buxia: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 2,
		filter(event, player) {
			if (!player.countCards("h")) return false;
			return game.hasPlayer(current => current !== player && current.countCards("he") > 0);
		},
		selectTarget: 1,
		filterTarget(card, player, target) {
			return target !== player && target.countCards("he") > 0;
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const choose = await player
				.choosePlayerCard(target, "he", true, "不侠：选择" + get.translation(target) + "区域内的一张牌进行拼点")
				.forResult();
			if (!choose?.bool || !choose.links?.length) return;
			const theirCard = choose.links[0];
			// 固定目标的拼点牌为所选牌，自己正常出拼点牌
			const compare = await player
				.chooseToCompare(target)
				.set("fixedResult", { [target.playerid]: theirCard })
				.forResult();
			if (!compare || compare.cancelled) return;
			const win = compare.bool;
			game.log(player, "拼点", win ? "#g获胜" : "#y失败");
			if (win) {
				await player.gain(theirCard, "gain2");
				target.addTempSkill("xu_buxia_sha", { global: "phaseAfter" });
				game.log(target, "的手牌本回合均视为【杀】");
			} else {
				if (player.countCards("h")) {
					await player.showCards(player.getCards("h"), get.translation(player) + "明置了手牌");
				}
				const result = await player
					.chooseControl(["红色", "黑色"])
					.set("prompt", "不侠：选择你的手牌本回合视为的颜色")
					.set("ai", () => "红色")
					.forResult();
				if (!result?.control) return;
				player.storage.xu_buxia_color = result.control == "红色" ? "red" : "black";
				player.syncStorage("xu_buxia_color");
				player.addTempSkill("xu_buxia_color", { global: "phaseAfter" });
				game.log(player, "的手牌本回合均视为", result.control);
			}
		},
		ai: {
			order: 8,
			result: {
				target(player, target) {
					return get.attitude(player, target) > 0 ? 0 : -1.5;
				},
			},
		},
		subSkill: {
			// 其手牌本回合均视为【杀】
			sha: {
				charlotte: true,
				silent: true,
				popup: false,
				mod: {
					cardname(card, player) {
						if (get.position(card) == "h") return "sha";
					},
				},
				sub: true,
				sourceSkill: "xu_buxia",
			},
			// 我方手牌本回合视为一种颜色（颜色值存在 storage.xu_buxia_color）
			color: {
				charlotte: true,
				silent: true,
				popup: false,
				mod: {
					// 引擎没有 cardcolor 钩子，用 cardsuit 把花色改成对应颜色；只在不剑的决斗结算流程中生效
					cardsuit(card, player) {
						if (!player.storage.xu_bujian_duel) return;
						const color = player.storage.xu_buxia_color;
						if (!color) return;
						if (get.position(card) != "h") return;
						if (lib.color[color] && lib.color[color].includes(card.suit)) return;
						return color == "red" ? "heart" : "spade";
					},
				},
				onremove(player) {
					delete player.storage.xu_buxia_color;
				},
				sub: true,
				sourceSkill: "xu_buxia",
			},
		},
	},

	// 不剑：你使用延时牌时，改为令一名角色视为对你使用一张你可出【闪】的【决斗】
	xu_bujian: {
		audio: "ext:虚界/audio:2",
		// 一条响应记录对应的实体牌（trigger.card 可能是虚拟牌，真正能 gain 的是 trigger.cards）
		recordCards(record) {
			if (record && Array.isArray(record.cards) && record.cards.length) return record.cards;
			if (record && record.card && Array.isArray(record.card.cards) && record.card.cards.length) return record.card.cards;
			return record && record.card ? [record.card] : [];
		},
		// 一次性收回双方已落地的响应牌
		async regain(player) {
			const records = player.storage.xu_bujian_cards || [];
			const groups = new Map();
			for (const record of records.slice(0)) {
				const cards = get.info("xu_bujian").recordCards(record);
				if (cards.every(card => get.position(card) == "h")) continue;
				records.splice(records.indexOf(record), 1);
				if (!groups.has(record.owner)) groups.set(record.owner, []);
				groups.get(record.owner).push(...cards);
			}
			for (const [owner, cards] of groups) {
				const list = cards.filter(card => ["d", "o"].includes(get.position(card, true)));
				if (owner?.isIn() && list.length) await owner.gain(list, "gain2");
			}
		},
		trigger: { player: "useCard" },
		filter(event, player) {
			if (!event.card || get.type(event.card) != "delay") return false;
			return game.hasPlayer(target => target !== player && target.canUse({ name: "juedou", isCard: true }, player, false, false));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(
					"不剑：令一名角色视为对你使用一张你可出【闪】的【决斗】",
					true,
					(card, player2, target) => target !== player2 && target.canUse({ name: "juedou", isCard: true }, player2, false, false)
				)
				.set("ai", target => -get.attitude(get.player(), target))
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			if (!target) return;
			// 原延时牌不再结算
			trigger.cancel();
			game.log(player, "发动〖不剑〗，令", target, "视为对其使用【决斗】");
			await get.info("xu_bujian").duel(player, target);
		},
		// 决斗的内容事件
		duelEvent(trigger) {
			if (!trigger) return null;
			if (trigger.name == "juedou") return trigger;
			if (typeof trigger.getParent == "function") {
				return trigger.getParent("juedou", true) || trigger.getParent("useCard", true) || trigger.parent;
			}
			return trigger.parent;
		},
		// 决斗流程：真的使用一张【决斗】，只是我方可以用【闪】响应
		async duel(player, target) {
			player.storage.xu_bujian_cards = [];
			player.storage.xu_bujian_duel = true;
			player.addSkill("xu_bujian_duel");
			try {
				if (target.isIn() && target.canUse({ name: "juedou", isCard: true }, player, false, false)) {
					await target.useCard({ name: "juedou", isCard: true }, player, "noai");
				}
			} finally {
				player.removeSkill("xu_bujian_duel");
				delete player.storage.xu_bujian_duel;
				delete player.storage.xu_bujian_stop;
				delete player.storage.xu_bujian_last_my;
				delete player.storage.xu_bujian_last_theirs;
				delete player.storage.xu_bujian_cards;
			}
		},
		ai: {
			threaten: 1.3,
		},
		subSkill: {
			// 决斗期间：轮到你响应时可打出【杀】或【闪】，并记录双方响应牌
			duel: {
				charlotte: true,
				silent: true,
				popup: false,
				sub: true,
				sourceSkill: "xu_bujian",
				trigger: { global: ["respond", "loseAfter", "loseAsyncAfter"], target: ["juedou"] },
				filter(event, player, triggername) {
					if (!player.storage.xu_bujian_duel) return false;
					if (triggername == "respond") {
						const use = event.getParent("useCard");
						return !!use && !!use.card && use.card.name == "juedou";
					}
					if (triggername == "loseAfter" || triggername == "loseAsyncAfter") {
						// 只有选择收回之后才收牌，正常对拼的牌照常弃置
						if (!player.storage.xu_bujian_stop) return false;
						const records = player.storage.xu_bujian_cards || [];
						return records.some(record => get.info("xu_bujian").recordCards(record).some(card => ["d", "o"].includes(get.position(card))));
					}
					if (player.storage.xu_bujian_stop) return !!event.card && event.card.name == "juedou";
					return event.turn == player && !!event.card && event.card.name == "juedou";
				},
				async content(event, trigger, player) {
					const triggername = event.triggername;
					if (triggername == "respond") {
						if (!player.storage.xu_bujian_cards) player.storage.xu_bujian_cards = [];
						const records = player.storage.xu_bujian_cards;
						records.push({ owner: trigger.player, card: trigger.card, cards: (trigger.cards || []).slice(0) });
						// 颜色在响应时取：手牌若被不侠统一过颜色，按该颜色算
						const owner = trigger.player;
						const color = owner.storage.xu_buxia_color || get.color(trigger.card, owner);
						if (owner == player) {
							player.storage.xu_bujian_last_my = { card: trigger.card, color: color };
						} else {
							player.storage.xu_bujian_last_theirs = { card: trigger.card, color: color };
						}
						const mine = player.storage.xu_bujian_last_my,
							theirs = player.storage.xu_bujian_last_theirs;
						if (mine && theirs) {
							delete player.storage.xu_bujian_last_my;
							delete player.storage.xu_bujian_last_theirs;
							if (mine.color == theirs.color) {
								const choice = await player
									.chooseBool("不剑：双方响应牌颜色相同，是否摸一张牌？", "取消则收回响应牌并终止结算")
									.set("bujianCount", (player.storage.xu_bujian_cards || []).length)
									.set("ai", () => {
										const evt = _status.event;
										const p = evt.player;
										const shaLeft = p.countCards("h", c => get.name(c, p) === "sha");
										const banked = evt.bujianCount || 0;
										// 若已攒下>=3张响应牌，或手里已无【杀】继续拼决斗，取消收回响应牌并终止决斗更赚
										if (banked >= 3) return false;
										if (shaLeft === 0 && p.hp <= 2) return false;
										return true;
									})
									.forResult();
								if (choice?.bool) {
									await player.draw(1);
									game.log(player, "发动〖不剑〗，双方响应牌颜色相同，摸一张牌");
								} else {
									player.storage.xu_bujian_stop = true;
									await get.info("xu_bujian").regain(player);
									game.log(player, "收回双方响应牌并终止【决斗】");
								}
							}
						}
						return;
					}
					// 选择收回后，响应牌一进弃牌堆就收回
					if (triggername == "loseAfter" || triggername == "loseAsyncAfter") {
						if (!player.storage.xu_bujian_stop) return;
						await get.info("xu_bujian").regain(player);
						return;
					}
					if (player.storage.xu_bujian_stop) {
						// 终止：收完剩余响应牌，并跳过后续响应
						await get.info("xu_bujian").regain(player);
						const use = get.info("xu_bujian").duelEvent(trigger);
						if (use) use.directHit = true;
						return;
					}
					// 轮到你：打出【杀】或【闪】响应
					const canRespond = player.countCards("hs", card => card.name == "sha" || card.name == "shan") > 0;
					if (!canRespond) return;
					const result = await player
						.chooseToRespond("不剑：打出一张【杀】或【闪】响应【决斗】")
						.set("filterCard", (card, player) => (get.name(card) == "sha" || get.name(card) == "shan") && lib.filter.cardRespondable(card, player))
						.set("ai", card => 1 + get.value(card))
						.forResult();
					if (!result?.bool || !result.cards?.length) return;
					// 本轮不再需要【杀】：写在决斗的内容事件上
					const useEvent = get.info("xu_bujian").duelEvent(trigger);
					if (useEvent && useEvent.shaReq) useEvent.shaReq[player.playerid] = 0;
					if (trigger.shaReq) trigger.shaReq[player.playerid] = 0;
				},
			},
		},
	},

	// 鬼艺：每回合每种牌名限一次，你失去即时牌后，本回合可将一张牌当任意基本牌
	xu_guiyi: {
		audio: "ext:虚界/audio:2",
		group: ["xu_guiyi_use", "xu_guiyi_reset"],
		trigger: { player: "loseAfter", global: "loseAsyncAfter" },
		forced: true,
		locked: false,
		filter(event, player, triggername) {
			if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
			if (player.storage.xu_guiyi_charge) return false;
			return get.info("xu_guiyi").newNames(event, player).length > 0;
		},
		async content(event, trigger, player) {
			const names = get.info("xu_guiyi").newNames(trigger, player);
			if (!names.length) return;
			player.storage.xu_guiyi_names = (player.storage.xu_guiyi_names || []).concat(names);
			player.storage.xu_guiyi_charge = 1;
			player.syncStorage("xu_guiyi_charge");
			player.addTip("xu_guiyi", "鬼艺 可发动");
			game.log(player, "发动〖鬼艺〗，本回合可将一张牌当任意基本牌使用或打出");
		},
		// 本次失去的牌中：即时牌、且本回合尚未触发过的牌名
		newNames(event, player) {
			if (!event || !event.getl) return [];
			const evt = event.getl(player);
			if (!evt) return [];
			const used = player.storage.xu_guiyi_names || [];
			const cards = get.info("xu_guiyi").lostCards(evt);
			const names = [];
			for (const card of cards) {
				const type = get.type(card);
				if (type != "basic" && type != "trick") continue;
				if (used.includes(card.name) || names.includes(card.name)) continue;
				names.push(card.name);
			}
			return names;
		},
		lostCards(evt) {
			let cards = [];
			if (Array.isArray(evt.cards)) cards = cards.concat(evt.cards);
			for (const key of ["hs", "es", "js"]) {
				if (Array.isArray(evt[key])) cards = cards.concat(evt[key]);
			}
			return cards.unique();
		},
		ai: {
			threaten: 1.3,
		},
		subSkill: {
			// 把一张牌当任意基本牌使用或打出
			use: {
				audio: "xu_guiyi",
				enable: ["chooseToUse", "chooseToRespond"],
				makeVCard(info) {
					return { name: info[2], nature: info[3] || "", isCard: true, xu_guiyi: true };
				},
				getList() {
					return get.inpileVCardList(info => info[0] == "basic");
				},
				filter(event, player) {
					if (!(player.storage.xu_guiyi_charge > 0)) return false;
					if (!player.countCards("hes")) return false;
					const info = get.info("xu_guiyi_use");
					return info.getList().some(cardInfo => event.filterCard(info.makeVCard(cardInfo), player, event));
				},
				chooseButton: {
					dialog(event, player) {
						const info = get.info("xu_guiyi_use");
						const list = info.getList().filter(cardInfo => event.filterCard(info.makeVCard(cardInfo), player, event));
						return ui.create.dialog("鬼艺：将一张牌当任意基本牌使用或打出", [list, "vcard"]);
					},
					filter(button, player) {
						const info = get.info("xu_guiyi_use");
						const parent = _status.event.getParent();
						if (!parent || typeof parent.filterCard != "function") return false;
						return parent.filterCard(info.makeVCard(button.link), player, parent);
					},
					check(button) {
						const player = get.player();
						const card = { name: button.link[2], nature: button.link[3], isCard: true };
						if (_status.event.getParent().type != "phase") return 1;
						return player.getUseValue(card);
					},
					backup(links, player) {
						return {
							audio: "xu_guiyi",
							selectCard: 1,
							position: "hes",
							filterCard: () => true,
							check(card) {
								return 7 - get.value(card);
							},
							viewAs: { name: links[0][2], nature: links[0][3], xu_guiyi: true },
							popname: true,
							async precontent(event, trigger, player) {
								// 使用后进入冷却：清空启动状态并移除提示
								player.storage.xu_guiyi_charge = 0;
								player.syncStorage("xu_guiyi_charge");
								player.removeTip("xu_guiyi");
							},
						};
					},
					prompt(links) {
						return "鬼艺：将一张牌当【" + get.translation(links[0][2]) + "】使用或打出";
					},
				},
				hiddenCard(player, name) {
					return player.storage.xu_guiyi_charge > 0 && get.type(name) == "basic" && player.countCards("hes") > 0;
				},
				// 无视次数与距离（只对鬼艺转化的牌生效）
				mod: {
					cardUsable(card, player, num) {
						if (card && (card.xu_guiyi || card.skill == "xu_guiyi_use_backup")) return Infinity;
					},
					targetInRange(card, player, target) {
						if (card && (card.xu_guiyi || card.skill == "xu_guiyi_use_backup")) return true;
					},
				},
				ai: {
					order: 10,
					respondSha: true,
					respondShan: true,
					save: true,
					skillTagFilter(player) {
						return player.storage.xu_guiyi_charge > 0 && player.countCards("hes") > 0;
					},
					result: { player: 1 },
				},
				sub: true,
				sourceSkill: "xu_guiyi",
			},
			// 每回合重置
			reset: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: { global: "phaseBefore" },
				async content(event, trigger, player) {
					delete player.storage.xu_guiyi_names;
					player.storage.xu_guiyi_charge = 0;
					player.syncStorage("xu_guiyi_charge");
					player.removeTip("xu_guiyi");
				},
				sub: true,
				sourceSkill: "xu_guiyi",
			},
		},
	},

	// 虚涂逖 - 治逆 / 盈丰
	xu_zhini: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		filter(event, player) {
			return game.hasPlayer(current => current !== player && current.countCards("h", card => get.name(card) == "sha") > 0);
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseTarget(
					get.prompt("xu_zhini"),
					"令一名有【杀】的其他角色抉择：1.弃置所有【杀】并各摸等量张牌；2.对你使用所有【杀】后你对其视为使用等量张【杀】",
					(card, p, target) => target !== p && target.countCards("h", c => get.name(c) == "sha") > 0
				)
				.set("ai", target => {
					const p = _status.event.player;
					const att = get.attitude(p, target);
					const n = target.countCards("h", c => get.name(c) == "sha");
					if (att > 0) return n * 1.5;
					return n * (p.hp >= 2 ? 1.2 : 0.4);
				})
				.forResult();
			event.result = {
				bool: result.bool,
				targets: result.targets,
			};
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			if (!target || !target.isIn()) return;
			const initShas = target.getCards("h", card => get.name(card) == "sha");
			if (!initShas.length) return;
			const canUseAnySha = initShas.some(card => target.canUse(card, player, false, false));
			let choice = 0;
			if (canUseAnySha) {
				const res = await target
					.chooseControlList(
						`治逆：${get.translation(player)}令你选择一项`,
						[
							`弃置你所有【杀】，与${get.translation(player)}一同摸等量张牌`,
							`对${get.translation(player)}使用你所有【杀】，这些【杀】均结算后，其对你视为使用等量张【杀】`,
						],
						true
					)
					.set("sourcex", player)
					.set("ai", () => {
						const t = _status.event.player;
						const src = _status.event.sourcex;
						if (get.attitude(t, src) > 0) return 0;
						const n = t.countCards("h", c => get.name(c) == "sha" && t.canUse(c, src, false, false));
						if (src.hp <= n && t.hp > n) return 1;
						return 0;
					})
					.forResult();
				choice = res?.index ?? 0;
			}
			if (choice === 0) {
				const shas = target.getCards("h", card => get.name(card) == "sha");
				const n = shas.length;
				if (!n) return;
				await target.discard(shas);
				if (target.isIn()) await target.draw(n);
				if (player.isIn()) await player.draw(n);
			} else {
				let usedCount = 0;
				let guard = 0;
				while (target.isIn() && player.isIn() && guard < 30) {
					guard++;
					const sha = target.getCards("h", card => get.name(card) == "sha" && target.canUse(card, player, false, false))[0];
					if (!sha) break;
					await target.useCard(sha, player, false);
					usedCount++;
				}
				for (let i = 0; i < usedCount; i++) {
					if (!player.isIn() || !target.isIn()) break;
					const vsha = { name: "sha", isCard: true };
					if (!player.canUse(vsha, target, false, false)) break;
					await player.useCard(vsha, target, false);
				}
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_yingfeng: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		mark: true,
		marktext: "丰",
		intro: {
			name: "盈丰",
			markcount(storage, player) {
				const players = game.filterPlayer();
				if (!players.length) return 0;
				return Math.max(...players.map(p => p.countCards("h")));
			},
			content(storage, player) {
				const players = game.filterPlayer();
				if (!players.length) return "当前无存活角色";
				const maxHand = Math.max(...players.map(p => p.countCards("h")));
				const tops = players.filter(p => p.countCards("h") === maxHand);
				return `当前手牌最多：${tops.map(p => get.translation(p)).join("、")}（${maxHand}张）`;
			},
		},
		onremove(player) {
			delete player.storage.xu_yingfeng_used;
			player.unmarkSkill("xu_yingfeng");
		},
		group: ["xu_yingfeng_draw", "xu_yingfeng_clear", "xu_yingfeng_sync"],
		getUsed(player) {
			const rec = player.storage.xu_yingfeng_used;
			if (!rec || rec.round !== game.roundNumber || !Array.isArray(rec.names)) return [];
			return rec.names;
		},
		getNames(player, event) {
			if (player.countCards("h") <= player.getHandcardLimit()) return [];
			if (player.countCards("hes") < 2) return [];
			const used = get.info("xu_yingfeng").getUsed(player);
			const list = [];
			for (const name of lib.inpile) {
				const type = get.type(name);
				if (type != "basic" && type != "trick") continue;
				if (used.includes(name)) continue;
				const vcard = { name, isCard: true };
				if (typeof event.filterCard == "function" && !event.filterCard(vcard, player, event)) continue;
				if (event.type == "phase" && !player.hasUseTarget(vcard)) continue;
				if (!list.includes(name)) list.push(name);
			}
			return list;
		},
		hiddenCard(player, name) {
			if (player.countCards("h") <= player.getHandcardLimit()) return false;
			if (player.countCards("hes") < 2) return false;
			const type = get.type(name);
			if (type != "basic" && type != "trick") return false;
			return !get.info("xu_yingfeng").getUsed(player).includes(name);
		},
		filter(event, player) {
			return get.info("xu_yingfeng").getNames(player, event).length > 0;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get
					.info("xu_yingfeng")
					.getNames(player, event)
					.map(name => [get.type(name), "", name]);
				return ui.create.dialog("盈丰：将两张牌当任意即时牌使用", [list, "vcard"]);
			},
			filter(button, player) {
				const name = button.link[2];
				const parent = _status.event.getParent();
				if (!parent || typeof parent.filterCard != "function") return false;
				const vcard = { name, isCard: true };
				if (!parent.filterCard(vcard, player, parent)) return false;
				if (parent.type == "phase" && !player.hasUseTarget(vcard)) return false;
				return true;
			},
			check(button) {
				const player = get.player();
				const parent = _status.event.getParent();
				if (!parent || parent.type != "phase") return 1;
				return player.getUseValue({ name: button.link[2], isCard: true });
			},
			backup(links, player) {
				return {
					audio: "xu_yingfeng",
					selectCard: 2,
					position: "hes",
					filterCard: true,
					check(card) {
						return 6 - get.value(card);
					},
					viewAs: { name: links[0][2] },
					popname: true,
					async precontent(event, trigger, player) {
						const name = event.result?.card?.name;
						if (!name) return;
						if (!player.storage.xu_yingfeng_used || player.storage.xu_yingfeng_used.round !== game.roundNumber) {
							player.storage.xu_yingfeng_used = { round: game.roundNumber, names: [] };
						}
						player.storage.xu_yingfeng_used.names.add(name);
						player.syncStorage("xu_yingfeng_used");
					},
				};
			},
			prompt(links) {
				return "盈丰：将两张牌当【" + get.translation(links[0][2]) + "】使用";
			},
		},
		subSkill: {
			draw: {
				audio: "xu_yingfeng",
				trigger: {
					player: "phaseDrawBegin2",
				},
				filter(event, player) {
					return !event.numFixed;
				},
				async cost(event, trigger, player) {
					const maxHand = Math.max(...game.filterPlayer().map(p => p.countCards("h")));
					const targetNum = maxHand + 1;
					const need = targetNum - player.countCards("h");
					const result = await player
						.chooseBool(
							get.prompt("xu_yingfeng"),
							`改为将手牌摸至${targetNum}张（摸${need}张）？`
						)
						.set("need", need)
						.set("baseNum", trigger.num)
						.set("ai", () => _status.event.need > _status.event.baseNum)
						.forResult();
					event.result = result;
				},
				async content(event, trigger, player) {
					trigger.changeToZero();
					const maxHand = Math.max(...game.filterPlayer().map(p => p.countCards("h")));
					const need = maxHand + 1 - player.countCards("h");
					if (need > 0) {
						await player.draw(need);
					}
				},
				sub: true,
				sourceSkill: "xu_yingfeng",
			},
			clear: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					global: "roundStart",
				},
				async content(event, trigger, player) {
					delete player.storage.xu_yingfeng_used;
					player.syncStorage("xu_yingfeng_used");
				},
				sub: true,
				sourceSkill: "xu_yingfeng",
			},
			sync: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				locked: false,
				trigger: {
					global: ["gainAfter", "loseAfter", "loseAsyncAfter", "phaseBegin", "phaseDrawBegin", "phaseEnd", "dieAfter"],
				},
				async content(event, trigger, player) {
					player.markSkill("xu_yingfeng");
				},
				sub: true,
				sourceSkill: "xu_yingfeng",
			},
		},
		ai: {
			order: 6,
			save: true,
			respondShan: true,
			respondSha: true,
			skillTagFilter(player, tag) {
				if (player.countCards("h") <= player.getHandcardLimit()) return false;
				if (player.countCards("hes") < 2) return false;
				const used = get.info("xu_yingfeng").getUsed(player);
				if (tag == "save") return !used.includes("tao");
				if (tag == "respondShan") return !used.includes("shan");
				if (tag == "respondSha") return !used.includes("sha");
				return true;
			},
			result: {
				player: 1,
			},
			threaten: 1.6,
		},
	},

	// 虚新神张角 - 邀离 / 点施 / 挽苍
	xu_yaoli: {
		audio: "ext:虚界/audio:2",
		locked: true,
		forced: true,
		initGroup: "shen",
		mark: true,
		marktext: "离",
		intro: {
			name: "邀离",
			markcount(storage, player) {
				if (player.group !== "shen") return 0;
				return get.info("xu_yaoli").getItems(player).length;
			},
			content(storage, player) {
				const texts = {
					1: "1.不可被使用牌",
					2: "2.不可失去体力",
					3: "3.不可受到伤害",
					4: "4.不可使用手牌",
				};
				if (player.group !== "shen") return "当前势力不再为神，〖邀离〗未生效";
				const items = get.info("xu_yaoli").getItems(player);
				if (!items.length) return "〖邀离〗所有项均已删去";
				return "当前生效项：<br>" + items.map(id => texts[id]).join("<br>");
			},
		},
		getItems(player) {
			if (!Array.isArray(player.storage.xu_yaoli)) {
				player.storage.xu_yaoli = [1, 2, 3, 4];
			}
			return player.storage.xu_yaoli;
		},
		hasItem(player, id) {
			return player.group === "shen" && get.info("xu_yaoli").getItems(player).includes(id);
		},
		init(player) {
			player._groupChosen = "kami";
			if (!Array.isArray(player.storage.xu_yaoli)) {
				player.storage.xu_yaoli = [1, 2, 3, 4];
				player.syncStorage("xu_yaoli");
			}
			player.markSkill("xu_yaoli");
		},
		onremove(player) {
			delete player.storage.xu_yaoli;
			player.unmarkSkill("xu_yaoli");
		},
		mod: {
			targetEnabled(card, player, target) {
				if (get.info("xu_yaoli").hasItem(target, 1)) return false;
			},
			cardEnabled(card, player) {
				if (get.info("xu_yaoli").hasItem(player, 4) && get.position(card) == "h") return false;
			},
			wuxieEnabled(card, player, target, current) {
				if (get.info("xu_yaoli").hasItem(current, 4) && !current.countCards("s", "wuxie")) return false;
			},
			wuxieJudgeEnabled(card, target, current) {
				if (get.info("xu_yaoli").hasItem(current, 4) && !current.countCards("s", "wuxie")) return false;
			},
		},
		trigger: {
			player: ["loseHpBefore", "damageBefore"],
		},
		filter(event, player) {
			if (event.name === "loseHp" && get.info("xu_yaoli").hasItem(player, 2)) return true;
			if (event.name === "damage" && get.info("xu_yaoli").hasItem(player, 3)) return true;
			return false;
		},
		async content(event, trigger, player) {
			trigger.cancel();
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_dianshi: {
		audio: "ext:虚界/audio:2",
		locked: true,
		zhuanhuanji: true,
		trigger: {
			global: [
				"loseAfter",
				"loseAsyncAfter",
				"cardsDiscardAfter",
				"equipAfter",
				"addJudgeAfter",
				"addToExpansionAfter",
				"gainAfter",
				"changeHpAfter",
			],
		},
		getTargets(player) {
			if (!Array.isArray(player.storage.xu_dianshi_targets)) {
				player.storage.xu_dianshi_targets = [];
			}
			return player.storage.xu_dianshi_targets;
		},
		getIndex(event, player, triggername) {
			const isYin = !!player.storage.xu_dianshi;
			if (triggername === "changeHpAfter") {
				if (!isYin) return [];
				const target = event.player;
				if (!target || target === player || !target.isIn()) return [];
				if (event.originalHp !== 0 && target.hp === 0) return [target];
				return [];
			}
			if (isYin) return [];
			if (!event.getl) return [];
			return game
				.filterPlayer(current => {
					if (current === player || !current.isIn()) return false;
					const hs = event.getl(current)?.hs ?? [];
					return hs.length > 0 && current.countCards("h") === 0;
				})
				.sortBySeat();
		},
		filter(event, player, triggername, target) {
			if (!target || target === player || !target.isIn()) return false;
			const isYin = !!player.storage.xu_dianshi;
			if (triggername === "changeHpAfter" && !isYin) return false;
			if (triggername !== "changeHpAfter" && isYin) return false;
			const used = get.info("xu_dianshi").getTargets(player);
			if (used.includes(target.playerid)) return false;
			const items = player.hasSkill("xu_yaoli") ? get.info("xu_yaoli").getItems(player) : [];
			if (items.length > 0) return true;
			return player.group === "shen";
		},
		logTarget(event, player, triggername, target) {
			return target;
		},
		async cost(event, trigger, player) {
			const target = event.indexedData;
			if (!target || !target.isIn()) return;
			const isYin = !!player.storage.xu_dianshi;
			const items = player.hasSkill("xu_yaoli") ? get.info("xu_yaoli").getItems(player) : [];
			if (items.length > 0) {
				event.result = {
					bool: true,
					targets: [target],
					cost_data: { mode: "remove", isYin },
				};
				return;
			}
			if (player.group !== "shen") return;
			const groups = ["wei", "shu", "wu", "qun"];
			const res = await player
				.chooseControl(...groups, "cancel2")
				.set(
					"prompt",
					`点施：是否将势力由神改为其他势力，对${get.translation(target)}发动〖点施〗（将其${isYin ? "体力" : "手牌"}调整至上限）？`
				)
				.set("targetx", target)
				.set("ai", () => {
					const p = _status.event.player;
					const t = _status.event.targetx;
					if (get.attitude(p, t) > 0) return "qun";
					return "cancel2";
				})
				.forResult();
			if (res?.control && res.control !== "cancel2") {
				event.result = {
					bool: true,
					targets: [target],
					cost_data: { mode: "group", group: res.control, isYin },
				};
			}
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			const data = event.cost_data;
			if (!target || !target.isIn() || !data) return;
			const used = get.info("xu_dianshi").getTargets(player);
			used.add(target.playerid);
			player.syncStorage("xu_dianshi_targets");
			player.changeZhuanhuanji("xu_dianshi");
			player.syncStorage("xu_dianshi");
			if (data.mode === "remove") {
				const items = get.info("xu_yaoli").getItems(player);
				const removed = items.shift();
				player.syncStorage("xu_yaoli");
				player.markSkill("xu_yaoli");
				if (removed) {
					game.log(player, "删去了〖邀离〗第", get.cnNumber(removed), "项");
				}
			} else if (data.mode === "group" && data.group) {
				await player.changeGroup(data.group);
				if (player.hasSkill("xu_yaoli")) player.markSkill("xu_yaoli");
			}
			if (target.isIn()) {
				if (data.isYin) {
					if (target.hp < target.maxHp) {
						await target.recover(target.maxHp - target.hp);
					}
				} else {
					const need = target.getHandcardLimit() - target.countCards("h");
					if (need > 0) {
						await target.draw(need);
					}
				}
			}
			if (player.hasSkill("xu_wancang")) {
				get.info("xu_wancang").syncJijiu(player);
				player.markSkill("xu_wancang");
			}
		},
		onremove(player) {
			delete player.storage.xu_dianshi;
			delete player.storage.xu_dianshi_targets;
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_wancang: {
		audio: "ext:虚界/audio:2",
		derivation: ["xu_wancang_jijiu"],
		mark: true,
		marktext: "苍",
		intro: {
			name: "挽苍",
			markcount(storage, player) {
				const ids = Array.isArray(player.storage.xu_dianshi_targets) ? player.storage.xu_dianshi_targets : [];
				if (player.group === "shen") return ids.length;
				const rec = player.storage.xu_wancang_turn;
				const used = rec && rec.phase === game.phaseNumber ? rec.count : 0;
				return Math.max(0, ids.length - used);
			},
			content(storage, player) {
				const ids = Array.isArray(player.storage.xu_dianshi_targets) ? player.storage.xu_dianshi_targets : [];
				const names = ids
					.map(id => game.findPlayer2(p => p.playerid === id))
					.filter(Boolean)
					.map(p => get.translation(p));
				const listStr = names.length ? names.join("、") : "无";
				if (player.group === "shen") {
					return `已点施角色（${ids.length}名）：${listStr}<br>状态：当前仍为神势力，未激活`;
				}
				const rec = player.storage.xu_wancang_turn;
				const used = rec && rec.phase === game.phaseNumber ? rec.count : 0;
				return `已点施角色（${ids.length}名）：${listStr}<br>状态：已激活，本回合已摸 ${used}/${ids.length} 张`;
			},
		},
		syncJijiu(player) {
			if (player.group === "shen" || !player.isIn()) return;
			const ids = Array.isArray(player.storage.xu_dianshi_targets) ? player.storage.xu_dianshi_targets : [];
			for (const id of ids) {
				const target = game.findPlayer(p => p.playerid === id);
				if (!target || target === player || !target.isIn()) continue;
				if (!target.hasSkill("xu_wancang_jijiu") && !target.awakenedSkills.includes("xu_wancang_jijiu")) {
					target.storage.xu_wancang_jijiu_owner = player.playerid;
					target.syncStorage("xu_wancang_jijiu_owner");
					target.addSkill("xu_wancang_jijiu");
				}
			}
		},
		clearJijiu(player) {
			for (const target of game.filterPlayer2()) {
				if (target.storage.xu_wancang_jijiu_owner === player.playerid) {
					target.removeSkill("xu_wancang_jijiu");
					delete target.storage.xu_wancang_jijiu_owner;
					target.syncStorage("xu_wancang_jijiu_owner");
				}
			}
		},
		init(player) {
			player.markSkill("xu_wancang");
			get.info("xu_wancang").syncJijiu(player);
		},
		onremove(player) {
			get.info("xu_wancang").clearJijiu(player);
			delete player.storage.xu_wancang_turn;
			player.unmarkSkill("xu_wancang");
		},
		trigger: {
			player: "useCard",
		},
		forced: true,
		locked: false,
		filter(event, player) {
			if (player.group === "shen") return false;
			const ids = Array.isArray(player.storage.xu_dianshi_targets) ? player.storage.xu_dianshi_targets : [];
			if (!ids.length) return false;
			const rec = player.storage.xu_wancang_turn;
			const used = rec && rec.phase === game.phaseNumber ? rec.count : 0;
			return used < ids.length;
		},
		async content(event, trigger, player) {
			let rec = player.storage.xu_wancang_turn;
			if (!rec || rec.phase !== game.phaseNumber) {
				rec = { phase: game.phaseNumber, count: 0 };
				player.storage.xu_wancang_turn = rec;
			}
			rec.count++;
			player.syncStorage("xu_wancang_turn");
			player.markSkill("xu_wancang");
			await player.draw();
		},
		group: ["xu_wancang_grant", "xu_wancang_clear", "xu_wancang_die"],
		subSkill: {
			grant: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					player: "changeGroupAfter",
				},
				async content(event, trigger, player) {
					if (player.group !== "shen") {
						get.info("xu_wancang").syncJijiu(player);
					} else {
						get.info("xu_wancang").clearJijiu(player);
					}
					player.markSkill("xu_wancang");
				},
				sub: true,
				sourceSkill: "xu_wancang",
			},
			clear: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					global: "phaseBefore",
				},
				async content(event, trigger, player) {
					delete player.storage.xu_wancang_turn;
					player.markSkill("xu_wancang");
				},
				sub: true,
				sourceSkill: "xu_wancang",
			},
			die: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					player: "dieAfter",
				},
				async content(event, trigger, player) {
					get.info("xu_wancang").clearJijiu(player);
				},
				sub: true,
				sourceSkill: "xu_wancang",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_wancang_jijiu: {
		audio: "ext:虚界/audio:2",
		limited: true,
		skillAnimation: true,
		animationColor: "fire",
		enable: "chooseToUse",
		filter(event, player) {
			if (_status.currentPhase == player) return false;
			if (event.type != "dying") return false;
			const owner = game.findPlayer(p => p.playerid === player.storage.xu_wancang_jijiu_owner);
			if (!owner || !owner.isIn() || event.dying != owner) return false;
			if (!player.countCards("hes", { color: "red" })) return false;
			return event.filterCard({ name: "tao" }, player, event);
		},
		filterCard: { color: "red" },
		position: "hes",
		viewAs: { name: "tao" },
		prompt: "急救（限定技）：将一张红色牌当【桃】对虚新神张角使用",
		check(card) {
			return 15 - get.value(card);
		},
		async precontent(event, trigger, player) {
			player.awakenSkill("xu_wancang_jijiu");
		},
		ai: {
			save: true,
			order: 9,
			skillTagFilter(player, tag, arg) {
				if (_status.currentPhase == player) return false;
				const owner = game.findPlayer(p => p.playerid === player.storage.xu_wancang_jijiu_owner);
				if (!owner || !owner.isIn()) return false;
				if (arg && arg !== owner) return false;
				return player.countCards("hes", { color: "red" }) > 0;
			},
			threaten: 1.2,
		},
	},

	// 虚新诸葛诞 - 斩竿 / 拾旗
	xu_zhangan: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "useCard",
		},
		filter(event, player) {
			if (!event.player || event.player === player || !event.player.isIn()) return false;
			if (!event.card || !get.tag(event.card, "damage")) return false;
			return player.canCompare(event.player);
		},
		async cost(event, trigger, player) {
			const target = trigger.player;
			const result = await player
				.chooseBool(
					get.prompt("xu_zhangan", target),
					`与${get.translation(target)}拼点：赢则${get.translation(trigger.card)}无效且你获得之；没赢则此牌结算后其可对你使用一张【杀】`
				)
				.set("targetx", target)
				.set("ai", () => {
					const p = _status.event.player;
					const t = _status.event.targetx;
					if (get.attitude(p, t) >= 0) return false;
					const maxNum = Math.max(0, ...p.getCards("h").map(c => get.number(c)));
					return maxNum >= 8 || p.hp <= 2;
				})
				.forResult();
			event.result = {
				bool: result?.bool,
				targets: [target],
			};
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			if (!target || !target.isIn() || !player.canCompare(target)) return;
			const res = await player.chooseToCompare(target).forResult();
			if (!res || res.cancelled) return;
			if (!Array.isArray(player.storage.xu_zhangan_cards)) {
				player.storage.xu_zhangan_cards = [];
			}
			// 记录拼点中失去的伤害牌
			for (const c of [res.player, res.target]) {
				if (c && get.tag(c, "damage")) {
					player.storage.xu_zhangan_cards.add(c);
				}
			}
			if (res.bool) {
				trigger.targets.length = 0;
				trigger.all_excluded = true;
				if (Array.isArray(trigger.cards) && trigger.cards.length) {
					const gainable = trigger.cards.filter(c => get.position(c, true) !== "h" || get.owner(c) !== player);
					if (gainable.length) {
						await player.gain(gainable, "gain2");
					}
				}
			} else {
				// 没赢：原伤害牌也计入因〖斩竿〗而失去的伤害牌（结算进弃牌堆后可由〖拾旗〗回收）
				if (Array.isArray(trigger.cards) && trigger.cards.length) {
					for (const c of trigger.cards) {
						if (c && get.tag(c, "damage")) {
							player.storage.xu_zhangan_cards.add(c);
						}
					}
				}
				if (!Array.isArray(trigger._xu_zhangan_pending)) {
					trigger._xu_zhangan_pending = [];
				}
				trigger._xu_zhangan_pending.add(player);
			}
			if (player.hasSkill("xu_shiqi")) {
				player.markSkill("xu_shiqi");
			}
		},
		group: ["xu_zhangan_after"],
		subSkill: {
			after: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					global: "useCardAfter",
				},
				filter(event, player) {
					if (!Array.isArray(event._xu_zhangan_pending) || !event._xu_zhangan_pending.includes(player)) return false;
					const attacker = event.player;
					if (!attacker || !attacker.isIn() || !player.isIn()) return false;
					const hasSha =
						attacker.hasCard(card => get.name(card) === "sha" && attacker.canUse(card, player, false, false), "hs") ||
						attacker.hasSkillTag("respondSha");
					return hasSha;
				},
				async content(event, trigger, player) {
					const attacker = trigger.player;
					if (!attacker || !attacker.isIn() || !player.isIn()) return;
					const next = attacker.chooseToUse(
						function (card, player2, evt) {
							if (get.name(card) != "sha") return false;
							return lib.filter.filterCard.apply(this, arguments);
						},
						`斩竿：是否对${get.translation(player)}使用一张【杀】（无距离限制）？`
					);
					next.set("targetRequired", true);
					next.set("complexSelect", true);
					next.set("filterTarget", function (card, player2, target) {
						if (target != _status.event.sourcex) return false;
						return lib.filter.targetEnabled.apply(this, arguments);
					});
					next.set("sourcex", player);
					next.set("addCount", false);
					await next;
				},
				sub: true,
				sourceSkill: "xu_zhangan",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_shiqi: {
		audio: "ext:虚界/audio:2",
		limited: true,
		skillAnimation: true,
		animationColor: "fire",
		enable: "phaseUse",
		mark: true,
		marktext: "旗",
		intro: {
			name: "拾旗",
			markcount(storage, player) {
				return get.info("xu_shiqi").getRecoverableCards(player).length;
			},
			content(storage, player) {
				const cards = get.info("xu_shiqi").getRecoverableCards(player);
				const slashers = get.info("xu_shiqi").getSlashers(player);
				const cardText = cards.length ? cards.map(c => get.translation(c)).join("、") : "无";
				const targetText = slashers.length ? slashers.map(p => get.translation(p)).join("、") : "无";
				return `弃牌堆可获伤害牌（${cards.length}张）：${cardText}<br>对你使用过【杀】的角色（${slashers.length}名）：${targetText}`;
			},
		},
		getRecoverableCards(player) {
			const list = Array.isArray(player.storage.xu_zhangan_cards) ? player.storage.xu_zhangan_cards : [];
			return list.filter(c => c && get.position(c, true) === "d").unique();
		},
		getSlashers(player) {
			const ids = Array.isArray(player.storage.xu_shiqi_slashers) ? player.storage.xu_shiqi_slashers : [];
			return ids
				.map(id => game.findPlayer(p => p.playerid === id))
				.filter(p => p && p !== player && p.isIn())
				.sortBySeat();
		},
		init(player) {
			player.markSkill("xu_shiqi");
		},
		onremove(player) {
			delete player.storage.xu_shiqi_slashers;
			delete player.storage.xu_zhangan_cards;
			player.unmarkSkill("xu_shiqi");
		},
		filter(event, player) {
			if (!player.hasSkill("xu_zhangan")) return false;
			const info = get.info("xu_shiqi");
			return info.getRecoverableCards(player).length > 0 && info.getSlashers(player).length > 0;
		},
		async content(event, trigger, player) {
			player.awakenSkill("xu_shiqi");
			await player.removeSkill("xu_zhangan");
			const cards = get.info("xu_shiqi").getRecoverableCards(player);
			if (cards.length) {
				await player.gain(cards, "gain2");
			}
			const slashers = get.info("xu_shiqi").getSlashers(player);
			if (!slashers.length || !player.isIn()) {
				player.markSkill("xu_shiqi");
				return;
			}
			let left = cards.filter(c => player.getCards("h").includes(c));
			let guard = 0;
			while (left.length && player.isIn() && guard < 40) {
				guard++;
				const aliveSlashers = slashers.filter(t => t.isIn());
				if (!aliveSlashers.length) break;
				left = left.filter(c => player.getCards("h").includes(c));
				const usable = left.filter(c => aliveSlashers.some(t => player.canUse(c, t, false, false)));
				if (!usable.length) break;
				const res = await player
					.chooseCard("h", `拾旗：选择要对${aliveSlashers.map(p => get.translation(p)).join("、")}使用的牌（可点取消结束）`, card => {
						return _status.event.usableCards.includes(card);
					})
					.set("usableCards", usable)
					.set("targetList", aliveSlashers)
					.set("ai", card => {
						const p = _status.event.player;
						const list = _status.event.targetList;
						let score = 0;
						for (const t of list) {
							if (p.canUse(card, t, false, false)) {
								score += get.effect(t, card, p, p);
							}
						}
						return score;
					})
					.forResult();
				if (!res?.bool || !res.cards?.length) break;
				const chosen = res.cards[0];
				left.remove(chosen);
				const targets = aliveSlashers.filter(t => t.isIn() && player.canUse(chosen, t, false, false));
				if (targets.length) {
					await player.useCard(chosen, targets, false);
				}
			}
			player.markSkill("xu_shiqi");
		},
		group: ["xu_shiqi_record", "xu_shiqi_sync"],
		subSkill: {
			record: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					target: "useCardToTargeted",
				},
				filter(event, player) {
					return !!event.card && event.card.name === "sha" && !!event.player && event.player !== player;
				},
				async content(event, trigger, player) {
					if (!Array.isArray(player.storage.xu_shiqi_slashers)) {
						player.storage.xu_shiqi_slashers = [];
					}
					player.storage.xu_shiqi_slashers.add(trigger.player.playerid);
					player.syncStorage("xu_shiqi_slashers");
					player.markSkill("xu_shiqi");
				},
				sub: true,
				sourceSkill: "xu_shiqi",
			},
			sync: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				trigger: {
					global: ["cardsDiscardAfter", "loseAfter", "loseAsyncAfter", "gainAfter", "washCard", "dieAfter"],
				},
				async content(event, trigger, player) {
					player.markSkill("xu_shiqi");
				},
				sub: true,
				sourceSkill: "xu_shiqi",
			},
		},
		ai: {
			order: 4,
			result: {
				player(player) {
					const cards = get.info("xu_shiqi").getRecoverableCards(player);
					const slashers = get.info("xu_shiqi").getSlashers(player);
					if (cards.length < 2 || !slashers.length) return 0;
					const enemyCount = slashers.filter(t => get.attitude(player, t) < 0).length;
					return enemyCount > 0 ? enemyCount * cards.length : 0;
				},
			},
			threaten: 1.5,
		},
	},
	xu_zaoxian: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return event.player === player.next && player.countCards("he", card => player.canRecast(card)) >= 3;
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseCard("he", 3, (card, player) => player.canRecast(card))
				.set("prompt", get.prompt("xu_zaoxian"))
				.set("prompt2", "重铸三张牌并向前移动一个座次（期间获得或失去装备牌时终止）")
				.set("ai", card => {
					const val = get.value(card);
					return get.type(card) == "equip" ? 3.5 - val : 6.5 - val;
				})
				.forResult();
			event.result = {
				bool: Boolean(result.bool && result.cards?.length === 3),
				cards: result.cards || [],
			};
		},
		async content(event, trigger, player) {
			let cards = event.cards;
			let loopGuard = 0;
			while (cards?.length === 3 && player.isAlive() && loopGuard < 20) {
				loopGuard++;
				const nextPlayer = player.next;
				if (nextPlayer && nextPlayer !== player) {
					game.swapSeat(player, nextPlayer);
					game.log(player, "向前移动了一个座次（与", nextPlayer, "互换座次）");
					if (player.hasSkill("xu_jixi")) player.markSkill("xu_jixi");
					await game.delayx(0.5);
				}
				const hadEquipInput = cards.some(c => get.type(c) == "equip");
				const gainBefore = player.getHistory("gain").length;
				const loseBefore = player.getHistory("lose").length;
				await player.recast(cards);
				if (player.isDead()) break;
				const newGains = player.getHistory("gain").slice(gainBefore);
				const newLoses = player.getHistory("lose").slice(loseBefore);
				const gainedEquip = newGains.some(evt => (evt.cards || evt.cards2 || []).some(c => get.type(c) == "equip"));
				const lostEquip = newLoses.some(evt => (evt.cards2 || evt.cards || []).some(c => get.type(c) == "equip"));
				if (hadEquipInput || gainedEquip || lostEquip) {
					game.log(player, "于", "#g〖凿险〗", "期间获得或失去了装备牌，流程终止");
					break;
				}
				if (player.countCards("he", card => player.canRecast(card)) < 3) break;
				const nextRes = await player
					.chooseCard("he", 3, (card, player) => player.canRecast(card))
					.set("prompt", "凿险：是否继续重铸三张牌并向前移动一个座次？")
					.set("ai", card => {
						const val = get.value(card);
						return get.type(card) == "equip" ? 2 - val : 5.5 - val;
					})
					.forResult();
				if (!nextRes.bool || nextRes.cards?.length !== 3) break;
				cards = nextRes.cards;
			}
		},
		ai: {
			threaten: 1.4,
		},
	},
	xu_jixi: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "phaseEnd",
		},
		mark: true,
		marktext: "袭",
		getJixiTargets(player) {
			const lastSeat = player.storage.xu_jixi_seat;
			if (typeof lastSeat !== "number" || lastSeat <= 0) return [];
			const seats = game.filterPlayer().sort((a, b) => a.getSeatNum() - b.getSeatNum());
			const n = seats.length;
			if (n <= 1) return [];
			const curSeat = player.getSeatNum();
			const startSeat = Math.min(lastSeat, n);
			const res = [];
			if (startSeat === curSeat) {
				for (let step = 1; step < n; step++) {
					const s = ((curSeat - 1 + step) % n) + 1;
					const p = seats.find(t => t.getSeatNum() === s);
					if (p && p !== player) res.push(p);
				}
				return res;
			}
			let s = startSeat;
			for (let guard = 0; guard < n; guard++) {
				const p = seats.find(t => t.getSeatNum() === s);
				if (p && p !== player) res.push(p);
				if (s === curSeat) break;
				s = (s % n) + 1;
			}
			return res;
		},
		intro: {
			markcount(storage, player) {
				if (typeof player.storage.xu_jixi_seat !== "number") return 0;
				return get.info("xu_jixi").getJixiTargets(player).length;
			},
			content(storage, player) {
				const lastSeat = player.storage.xu_jixi_seat;
				if (typeof lastSeat !== "number") return "尚未执行过自己的回合，暂不可发动〖急袭〗";
				const curSeat = player.getSeatNum();
				const targets = get.info("xu_jixi").getJixiTargets(player);
				const names = targets.length ? targets.map(t => get.translation(t)).join("、") : "无";
				const extra = targets.length === 1 ? "<br>（仅一名角色，获牌后可再对其造成1点伤害）" : "";
				return `上回合座次：第${lastSeat}号位<br>当前座次：第${curSeat}号位<br>逆时针目标（${targets.length}名）：${names}${extra}`;
			},
		},
		onremove(player) {
			delete player.storage.xu_jixi_seat;
			player.unmarkSkill("xu_jixi");
		},
		filter(event, player) {
			if (event.player !== player.previous) return false;
			const targets = get.info("xu_jixi").getJixiTargets(player);
			if (!targets.length) return false;
			return targets.length === 1 || targets.some(t => t.countGainableCards(player, "he") > 0);
		},
		check(event, player) {
			const targets = get.info("xu_jixi").getJixiTargets(player);
			let score = 0;
			for (const t of targets) {
				if (t.countGainableCards(player, "he") > 0) {
					score += get.effect(t, { name: "shunshou_copy2" }, player, player);
				}
			}
			if (targets.length === 1) {
				score += Math.max(0, get.damageEffect(targets[0], player, player));
			}
			return score > 0;
		},
		async content(event, trigger, player) {
			const targets = get.info("xu_jixi").getJixiTargets(player);
			if (!targets.length) return;
			player.line(targets, "green");
			for (const target of targets) {
				if (target.isAlive() && target.countGainableCards(player, "he") > 0) {
					await player.gainPlayerCard(target, "he", true);
				}
			}
			if (targets.length === 1 && targets[0].isAlive()) {
				const onlyTarget = targets[0];
				const res = await player
					.chooseBool(`急袭：是否对${get.translation(onlyTarget)}造成1点伤害？`)
					.set("target", onlyTarget)
					.set("ai", () => get.damageEffect(get.event().target, get.player(), get.player()) > 0)
					.forResult();
				if (res.bool) {
					await onlyTarget.damage(player);
				}
			}
		},
		group: ["xu_jixi_record", "xu_jixi_sync"],
		subSkill: {
			record: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					player: "phaseBegin",
				},
				async content(event, trigger, player) {
					player.storage.xu_jixi_seat = player.getSeatNum();
					player.syncStorage("xu_jixi_seat");
					player.markSkill("xu_jixi");
				},
				sub: true,
				sourceSkill: "xu_jixi",
			},
			sync: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					global: ["phaseAfter", "dieAfter"],
				},
				async content(event, trigger, player) {
					player.markSkill("xu_jixi");
				},
				sub: true,
				sourceSkill: "xu_jixi",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},

	// 虚庞统 - 颖谋 / 寻机
	xu_yingmou: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		mark: true,
		marktext: "谋",
		getSlots(player) {
			if (!Array.isArray(player.storage.xu_yingmou) || player.storage.xu_yingmou.length !== 3) {
				player.storage.xu_yingmou = ["shunshou", "huogong", "guohe"];
			}
			return player.storage.xu_yingmou;
		},
		getUniqueNames(player) {
			const slots = get.info("xu_yingmou").getSlots(player);
			return slots.slice().unique();
		},
		canTargetUseName(target, name) {
			if (!target || !target.isIn()) return false;
			const vcard = { name, isCard: true };
			const checkUsable = name === "sha" && target.isPhaseUsing();
			if (checkUsable && !lib.filter.cardUsable(vcard, target)) return false;
			return target.hasUseTarget(vcard, checkUsable, true);
		},
		intro: {
			name: "颖谋",
			markcount(storage, player) {
				const slots = get.info("xu_yingmou").getSlots(player);
				const shaCount = slots.filter(n => n === "sha").length;
				return `${3 - shaCount}/3`;
			},
			content(storage, player) {
				const defaults = ["shunshou", "huogong", "guohe"];
				const slots = get.info("xu_yingmou").getSlots(player);
				return slots
					.map((name, idx) => {
						const changed = name !== defaults[idx] ? "（已改名）" : "";
						return `${idx + 1}.【${get.translation(name)}】${changed}`;
					})
					.join("<br>");
			},
		},
		init(player) {
			if (!Array.isArray(player.storage.xu_yingmou) || player.storage.xu_yingmou.length !== 3) {
				player.storage.xu_yingmou = ["shunshou", "huogong", "guohe"];
				player.syncStorage("xu_yingmou");
			}
			player.markSkill("xu_yingmou");
		},
		onremove(player) {
			delete player.storage.xu_yingmou;
			player.unmarkSkill("xu_yingmou");
		},
		filter(event, player) {
			const info = get.info("xu_yingmou");
			const names = info.getUniqueNames(player);
			return game.hasPlayer(target => names.some(name => info.canTargetUseName(target, name)));
		},
		selectTarget: 1,
		filterTarget(card, player, target) {
			const info = get.info("xu_yingmou");
			const names = info.getUniqueNames(player);
			return names.some(name => info.canTargetUseName(target, name));
		},
		async content(event, trigger, player) {
			const target = event.target;
			if (!target || !target.isIn()) return;
			const info = get.info("xu_yingmou");
			const names = info.getUniqueNames(player);
			const usable = names.filter(name => info.canTargetUseName(target, name));
			if (!usable.length) return;
			let chosenName = usable[0];
			if (usable.length > 1) {
				const list = usable.map(name => [get.type(name), "", name]);
				const res = await target
					.chooseButton(["颖谋：选择一张牌视为使用", [list, "vcard"]], true)
					.set("ai", button => {
						const p = _status.event.player;
						const name = button.link[2];
						if (name === "huogong" && p.countCards("h") === 0) return -1;
						return p.getUseValue({ name, isCard: true });
					})
					.forResult();
				if (res?.bool && res.links?.length) {
					chosenName = res.links[0][2];
				}
			}
			const vcard = {
				name: chosenName,
				isCard: true,
				storage: {
					xu_yingmou: true,
					xu_yingmou_owner: player.playerid,
				},
			};
			await target.chooseUseTarget({
				card: vcard,
				forced: true,
				addCount: chosenName === "sha" && target.isPhaseUsing(),
			});
		},
		group: ["xu_yingmou_record", "xu_yingmou_draw"],
		subSkill: {
			record: {
				charlotte: true,
				silent: true,
				popup: false,
				forced: true,
				firstDo: true,
				trigger: {
					global: ["loseAfter", "loseAsyncAfter"],
				},
				filter(event, player) {
					if (event.name === "lose" && event.getParent("loseAsync", true)) return false;
					if (event.type !== "discard" && !event.getParent("discard", true)) return false;
					const useEvt = event.getParent("useCard", true);
					if (!useEvt || !useEvt.card?.storage?.xu_yingmou) return false;
					if (useEvt.card.storage.xu_yingmou_owner !== player.playerid) return false;
					// 排除伤害结算期间（如卖血技能）引发的间接弃牌
					let cur = event;
					while (cur && cur !== useEvt) {
						if (cur.name === "damage") return false;
						cur = cur.getParent?.();
					}
					if (useEvt._xu_yingmou_red) return false;
					const cards = event.cards || event.cards2 || [];
					return cards.some(c => get.color(c) === "red");
				},
				async content(event, trigger, player) {
					const useEvt = trigger.getParent("useCard", true);
					if (useEvt) {
						useEvt._xu_yingmou_red = true;
					}
				},
				sub: true,
				sourceSkill: "xu_yingmou",
			},
			draw: {
				charlotte: true,
				forced: true,
				locked: false,
				trigger: {
					global: "useCardAfter",
				},
				filter(event, player) {
					if (!event._xu_yingmou_red) return false;
					if (!event.card?.storage?.xu_yingmou) return false;
					if (event.card.storage.xu_yingmou_owner !== player.playerid) return false;
					return !!event.player && event.player.isIn();
				},
				async content(event, trigger, player) {
					await trigger.player.draw(2);
				},
				sub: true,
				sourceSkill: "xu_yingmou",
			},
		},
		ai: {
			order: 7,
			result: {
				target(player, target) {
					const info = get.info("xu_yingmou");
					const names = info.getUniqueNames(player).filter(name => info.canTargetUseName(target, name) && !(name === "huogong" && target.countCards("h") === 0));
					if (!names.length) return 0;
					const best = Math.max(...names.map(name => target.getUseValue({ name, isCard: true })));
					return best > 0 ? 1.5 : 0;
				},
			},
			threaten: 1.6,
		},
	},
	xu_xunji: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: ["loseAfter", "loseAsyncAfter", "equipAfter", "addJudgeAfter", "addToExpansionAfter", "gainAfter"],
		},
		onremove(player) {
			delete player.storage.xu_xunji_trick;
			player.syncStorage("xu_xunji_trick");
		},
		getCandidateSlots(player, target) {
			if (!player.hasSkill("xu_yingmou")) return [];
			if (!target || target === player || !target.isIn()) return [];
			const slots = get.info("xu_yingmou").getSlots(player);
			const nonSha = [];
			for (let i = 0; i < slots.length; i++) {
				if (slots[i] !== "sha") nonSha.push({ index: i, name: slots[i] });
			}
			// 存在未改为【杀】的牌名时，只能从中选择；全部改为【杀】后方可选【杀】
			const uniqueNonSha = nonSha.filter((item, idx, arr) => arr.findIndex(x => x.name === item.name) === idx);
			const pool = uniqueNonSha.length ? uniqueNonSha : [{ index: 0, name: "sha" }];
			return pool.filter(item => {
				const vcard = { name: item.name, isCard: true };
				const checkUsable = item.name === "sha" && player.isPhaseUsing();
				if (checkUsable && !lib.filter.cardUsable(vcard, player)) return false;
				return player.canUse(vcard, target, false, checkUsable);
			});
		},
		getIndex(event, player, triggername) {
			if (!player.hasSkill("xu_yingmou")) return [];
			return game
				.filterPlayer(current => {
					if (current === player || !current.isIn()) return false;
					if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
					if (triggername === "gainAfter" && event.getParent("loseAsync", true)) return false;
					if (current.countCards("h") !== 1) return false;
					let lostCount = 0;
					let gainCount = 0;
					if (triggername === "gainAfter") {
						gainCount = event.getg ? event.getg(current).length : event.player === current ? event.cards?.length || 0 : 0;
					} else {
						lostCount = event.getl?.(current)?.hs?.length || 0;
						gainCount = event.getg?.(current)?.length || 0;
					}
					if (lostCount === 0 && gainCount === 0) return false;
					const beforeCount = 1 - gainCount + lostCount;
					return beforeCount !== 1;
				})
				.sortBySeat();
		},
		filter(event, player, triggername, target) {
			return get.info("xu_xunji").getCandidateSlots(player, target).length > 0;
		},
		logTarget(event, player, triggername, target) {
			return target;
		},
		async cost(event, trigger, player) {
			const target = event.indexedData;
			const candidates = get.info("xu_xunji").getCandidateSlots(player, target);
			if (!candidates.length) return;
			const list = candidates.map(item => [get.type(item.name), "", item.name]);
			const res = await player
				.chooseButton([`寻机：是否对${get.translation(target)}视为使用一张牌？`, [list, "vcard"]])
				.set("targetx", target)
				.set("ai", button => {
					const p = _status.event.player;
					const t = _status.event.targetx;
					const name = button.link[2];
					if (name === "huogong" && p.countCards("h") === 0) return -1;
					return get.effect(t, { name, isCard: true }, p, p);
				})
				.forResult();
			if (res?.bool && res.links?.length) {
				const chosenName = res.links[0][2];
				const matched = candidates.find(item => item.name === chosenName);
				if (matched) {
					event.result = {
						bool: true,
						targets: [target],
						cost_data: matched,
					};
				}
			}
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			const chosen = event.cost_data;
			if (!target || !target.isIn() || !chosen?.name) return;
			const vcard = {
				name: chosen.name,
				isCard: true,
				storage: {
					xu_yingmou: true,
					xu_yingmou_owner: player.playerid,
				},
			};
			// 无视距离；出牌阶段内【杀】遵循使用次数规则，回合外/非出牌阶段无次数限制
			const checkUsable = chosen.name === "sha" && player.isPhaseUsing();
			if (player.canUse(vcard, target, false, checkUsable)) {
				if (checkUsable) {
					await player.useCard(vcard, target);
				} else {
					await player.useCard(vcard, target, false);
				}
			}
			// 结算后将〖颖谋〗对应槽位永久改为【杀】（完全体全为【杀】后改为随机普通锦囊牌）
			if (player.hasSkill("xu_yingmou")) {
				const slots = get.info("xu_yingmou").getSlots(player);
				const idx = typeof chosen.index === "number" && slots[chosen.index] === chosen.name ? chosen.index : slots.indexOf(chosen.name);
				if (idx !== -1 && slots[idx]) {
					const oldName = slots[idx];
					const isFull = lib.config.extension_虚界_xu_pangtong == "false";
					const isTrickMode = isFull && !!player.storage.xu_xunji_trick;
					let newName = "sha";
					if (isTrickMode) {
						const tricks = lib.inpile.filter(n => get.type(n) === "trick");
						if (tricks.length) {
							const randIdx = Math.floor(get.event().getRand() * tricks.length);
							newName = tricks[randIdx] || tricks[0];
						} else {
							newName = "shunshou";
						}
					}
					slots[idx] = newName;
					player.syncStorage("xu_yingmou");
					player.markSkill("xu_yingmou");
					game.log(player, "将〖颖谋〗中的", `#y【${get.translation(oldName)}】`, "改为了", `#y【${get.translation(newName)}】`);
					if (isFull && !player.storage.xu_xunji_trick && slots.every(n => n === "sha")) {
						player.storage.xu_xunji_trick = true;
						player.syncStorage("xu_xunji_trick");
						game.log(player, "的", "#g〖寻机〗", "中的【杀】改为了", "#y随机普通锦囊牌");
					}
				}
			}
		},
		ai: {
			threaten: 1.7,
		},
	},

	// 虚凌统 - 回旋
	xu_huixuan: {
		audio: ["ext:虚界/audio/xu_xuanfeng1.mp3", "ext:虚界/audio/xu_xuanfeng2.mp3"],
		trigger: {
			player: "phaseJieshuBegin",
		},
		mark: true,
		marktext: "旋",
		zoneName(zone, isMuniu = false) {
			if (zone === "h") return "手牌区";
			if (zone === "e") return "装备区";
			if (zone === "j") return "判定区";
			if (zone === "s") return isMuniu ? "木牛区" : "武将牌上";
			return "无";
		},
		canReturnToZone(player, card, zone) {
			if (!player || !player.isIn() || !card) return false;
			if (get.position(card, true) !== "d") return false;
			if (zone === "h") return true;
			if (zone === "e") return player.canEquip(card, true);
			if (zone === "j") return player.canAddJudge(card);
			if (zone === "s") return true;
			return false;
		},
		getRecoverableEntries(player) {
			const lastZone = new Map();
			const muniuCards = new Set();
			game.getGlobalHistory("cardMove", evt => {
				// 1. 先处理 player 的失去：对 lose 事件直接读取 evt 自身（避免顶替装备等 getlx === false 被 getl() 过滤）
				const l = evt.name === "lose" ? (evt.player === player ? evt : null) : evt.getl?.(player);
				if (l) {
					const toNonDiscard = evt.position === ui.cardPile || evt.position === ui.special;
					const gaintagMap = l.gaintag_map || evt.gaintag_map || {};
					const recordZone = (cards, zone) => {
						if (!Array.isArray(cards)) return;
						for (const c of cards) {
							if (toNonDiscard) {
								lastZone.delete(c);
								muniuCards.delete(c);
							} else {
								lastZone.set(c, zone);
								const tags = gaintagMap[c.cardid];
								const fromMuniu =
									(Array.isArray(tags) && tags.includes("muniu")) ||
									c.hasGaintag?.("muniu") ||
									evt.getParent?.("muniu_skill", true) ||
									evt.getParent?.()?.name === "muniu" ||
									evt.getParent?.()?.card?.name === "muniu";
								if (zone === "s" && fromMuniu) {
									muniuCards.add(c);
								} else if (zone !== "s") {
									muniuCards.delete(c);
								}
							}
						}
					};
					recordZone(l.hs, "h");
					recordZone(l.es, "e");
					recordZone(l.js, "j");
					recordZone(l.ss, "s");
				}
				// 2. 再处理本事件内被任意角色获得的牌（必须放在失去之后，防止同事件 give/gain 先删后加导致他人拿走再弃置被误算）
				if (evt.getg) {
					for (const p of game.filterPlayer2()) {
						const gained = evt.getg(p) || [];
						for (const c of gained) {
							lastZone.delete(c);
							muniuCards.delete(c);
						}
					}
				}
				// 3. 牌被置入牌堆或特殊区时清除记录
				if (evt.name === "cardsGotoPile" || evt.position === ui.cardPile || evt.name === "addToExpansion" || evt.position === ui.special) {
					const cards = evt.cards || [];
					for (const c of cards) {
						lastZone.delete(c);
						muniuCards.delete(c);
					}
				}
			});
			const info = get.info("xu_huixuan");
			const entries = [];
			for (const [card, zone] of lastZone.entries()) {
				if (info.canReturnToZone(player, card, zone)) {
					entries.push({ card, zone, isMuniu: zone === "s" && muniuCards.has(card) });
				}
			}
			return entries;
		},
		intro: {
			name: "回旋",
			markcount(storage, player) {
				const z = player.storage.xu_huixuan_zone;
				if (z === "h") return "手";
				if (z === "e") return "装";
				if (z === "j") return "判";
				if (z === "s") return "特";
				return 0;
			},
			content(storage, player) {
				const z = player.storage.xu_huixuan_zone;
				const label = get.info("xu_huixuan").zoneName(z, !!player.storage.xu_huixuan_muniu);
				return `上次置入区域：${label}`;
			},
		},
		init(player) {
			player.markSkill("xu_huixuan");
		},
		onremove(player) {
			delete player.storage.xu_huixuan_zone;
			delete player.storage.xu_huixuan_muniu;
			player.syncStorage("xu_huixuan_zone");
			player.syncStorage("xu_huixuan_muniu");
			player.unmarkSkill("xu_huixuan");
		},
		filter(event, player) {
			return get.info("xu_huixuan").getRecoverableEntries(player).length > 0;
		},
		async cost(event, trigger, player) {
			const info = get.info("xu_huixuan");
			const entries = info.getRecoverableEntries(player);
			if (!entries.length) return;
			const prevZone = player.storage.xu_huixuan_zone;
			const dialogArgs = ["回旋：是否将一张本回合进入弃牌堆的牌置回原区域？"];
			const groups = [
				{ zone: "h", isMuniu: false },
				{ zone: "e", isMuniu: false },
				{ zone: "j", isMuniu: false },
				{ zone: "s", isMuniu: true },
				{ zone: "s", isMuniu: false },
			];
			for (const g of groups) {
				const groupCards = entries
					.filter(item => item.zone === g.zone && Boolean(item.isMuniu) === g.isMuniu)
					.map(item => item.card);
				if (groupCards.length) {
					dialogArgs.push(`原区域：${info.zoneName(g.zone, g.isMuniu)}`);
					dialogArgs.push(groupCards);
				}
			}
			const entryZones = Object.fromEntries(entries.map(item => [item.card.cardid, item.zone]));
			const res = await player
				.chooseButton(dialogArgs, 1, false)
				.set("entryZones", entryZones)
				.set("prevZ", prevZone)
				.set("ai", button => {
					const p = _status.event.player;
					const card = button.link;
					const zone = _status.event.entryZones?.[card.cardid];
					const prev = _status.event.prevZ;
					let score = zone === "j" ? -3 : get.value(card, p);
					if (get.type(card) !== "basic") {
						const bestDmg = Math.max(0, ...game.filterPlayer().map(t => get.damageEffect(t, p, p)));
						score += bestDmg * 3;
					}
					if (prev && zone && prev !== zone) {
						const hasHandTarget = game.hasPlayer(t => t !== p && get.attitude(p, t) < 0 && t.countCards("h") > 2);
						if (hasHandTarget) score += 3;
					}
					return score;
				})
				.forResult();
			if (res?.bool && res.links?.length) {
				const chosenCard = res.links[0];
				const matched = entries.find(item => item.card === chosenCard);
				if (matched) {
					event.result = {
						bool: true,
						cards: [matched.card],
						cost_data: matched,
					};
				}
			}
		},
		async content(event, trigger, player) {
			const data = event.cost_data || event.result?.cost_data;
			const card = data?.card;
			const zone = data?.zone;
			const isMuniu = Boolean(data?.isMuniu);
			if (!card || !zone) return;
			const info = get.info("xu_huixuan");
			if (!info.canReturnToZone(player, card, zone)) return;

			const isNonBasic = get.type(card) !== "basic";
			const prevZone = player.storage.xu_huixuan_zone;
			const zoneChanged = Boolean(prevZone && prevZone !== zone);

			if (zone === "h") {
				await player.gain(card, "gain2");
			} else if (zone === "e") {
				await player.equip(card);
			} else if (zone === "j") {
				await player.addJudge(card);
			} else if (zone === "s") {
				const muniu = player.getVCards?.("e", i => i.name === "muniu")?.[0];
				if (isMuniu && muniu) {
					await player.loseToSpecial([card], "muniu");
					if (!card._selfDestroyed && card.hasGaintag?.("muniu") && get.position(card) === "s") {
						muniu.storages ??= [];
						if (!muniu.storages.includes(card)) muniu.storages.push(card);
						game.broadcast(
							(muniu2, cards) => {
								muniu2.storages = cards;
							},
							muniu,
							muniu.storages
						);
						player.updateMarks();
					}
				} else {
					await player.addToExpansion(card, "giveAuto");
				}
			}

			player.storage.xu_huixuan_zone = zone;
			player.storage.xu_huixuan_muniu = isMuniu;
			player.syncStorage("xu_huixuan_zone");
			player.syncStorage("xu_huixuan_muniu");
			player.markSkill("xu_huixuan");
			game.log(player, "将", card, "置回了", `#y${info.zoneName(zone, isMuniu)}`);

			if (isNonBasic && player.isIn()) {
				const dmgRes = await player
					.chooseTarget("回旋：是否分配1点伤害？", (c, p, target) => target.isIn())
					.set("ai", target => {
						const p = _status.event.player;
						return get.damageEffect(target, p, p);
					})
					.forResult();
				if (dmgRes?.bool && dmgRes.targets?.length) {
					const dmgTarget = dmgRes.targets[0];
					if (dmgTarget.isIn()) {
						player.line(dmgTarget, "fire");
						await dmgTarget.damage(player);
					}
				}
			}

			if (zoneChanged && player.isIn() && game.hasPlayer(t => t !== player && t.countCards("h") !== 1)) {
				const handRes = await player
					.chooseTarget(
						"回旋：是否令一名其他角色将手牌调整至1？",
						(c, p, target) => target !== p && target.countCards("h") !== 1
					)
					.set("ai", target => {
						const p = _status.event.player;
						const att = get.attitude(p, target);
						const h = target.countCards("h");
						if (att < 0 && h > 1) return (h - 1) * 2;
						if (att > 0 && h === 0) return 2.5;
						return -1;
					})
					.forResult();
				if (handRes?.bool && handRes.targets?.length) {
					const adjTarget = handRes.targets[0];
					if (adjTarget.isIn()) {
						player.line(adjTarget, "green");
						const curH = adjTarget.countCards("h");
						if (curH > 1) {
							await adjTarget.chooseToDiscard("h", curH - 1, true);
						} else if (curH < 1) {
							await adjTarget.draw(1);
						}
					}
				}
			}
		},
		ai: {
			threaten: 1.6,
		},
	},
	// 虚宴曹操 - 论雄
	xu_lunxiong: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		marktext: "雄",
		intro: {
			name: "论雄（雄）",
			markcount(storage, player) {
				const list = player.getStorage("xu_lunxiong_xiong");
				return Array.isArray(list) ? list.length : 0;
			},
			content(storage, player) {
				const list = player.getStorage("xu_lunxiong_xiong");
				if (!Array.isArray(list) || !list.length) return "当前无“雄”目标";
				const roundRec = player.storage.xu_lunxiong_round_hit;
				const hitIds = roundRec && roundRec.round === game.roundNumber ? roundRec.targets : [];
				const detail = list
					.map(id => {
						const p = game.findPlayer(cur => cur.playerid === id);
						if (!p) return null;
						const status = hitIds.includes(id) ? "本轮已触发加伤" : "本轮首伤+1待触发";
						return `${get.translation(p)}（${status}）`;
					})
					.filter(Boolean);
				return detail.length ? detail.join("<br>") : "当前无“雄”目标";
			},
		},
		grantXiong(player, targets) {
			const valid = (targets || []).filter(t => t && t.isIn() && t !== player);
			if (!valid.length) return;
			if (!Array.isArray(player.storage.xu_lunxiong_xiong)) {
				player.storage.xu_lunxiong_xiong = [];
			}
			for (const t of valid) {
				player.storage.xu_lunxiong_xiong.add(t.playerid);
				if (!Array.isArray(t.storage.xu_lunxiong_owners)) {
					t.storage.xu_lunxiong_owners = [];
				}
				t.storage.xu_lunxiong_owners.add(player.playerid);
				t.syncStorage("xu_lunxiong_owners");
				if (!t.hasSkill("xu_lunxiong_mark")) {
					t.addSkill("xu_lunxiong_mark");
				}
				t.markSkill("xu_lunxiong_mark");
			}
			player.syncStorage("xu_lunxiong_xiong");
			player.markSkill("xu_lunxiong");
			game.log(valid, "获得了", player, "的", "#g“雄”");
		},
		clearXiong(player) {
			const hadAny = Array.isArray(player.storage.xu_lunxiong_xiong) && player.storage.xu_lunxiong_xiong.length > 0;
			delete player.storage.xu_lunxiong_xiong;
			delete player.storage.xu_lunxiong_round_hit;
			player.syncStorage("xu_lunxiong_xiong");
			player.syncStorage("xu_lunxiong_round_hit");
			player.unmarkSkill("xu_lunxiong");
			const allPlayers = game.filterPlayer2 ? game.filterPlayer2() : game.players.slice();
			for (const cur of allPlayers) {
				if (Array.isArray(cur.storage?.xu_lunxiong_owners) && cur.storage.xu_lunxiong_owners.includes(player.playerid)) {
					cur.storage.xu_lunxiong_owners.remove(player.playerid);
					if (!cur.storage.xu_lunxiong_owners.length) {
						delete cur.storage.xu_lunxiong_owners;
						cur.syncStorage("xu_lunxiong_owners");
						cur.unmarkSkill("xu_lunxiong_mark");
						cur.removeSkill("xu_lunxiong_mark");
					} else {
						cur.syncStorage("xu_lunxiong_owners");
						cur.markSkill("xu_lunxiong_mark");
					}
				}
			}
			if (hadAny) {
				game.log(player, "的", "#g“雄”", "效果已结束");
			}
		},
		onremove(player) {
			get.info("xu_lunxiong").clearXiong(player);
			player.removeGaintag("xu_lunxiong_limit");
		},
		filter(event, player) {
			return game.hasPlayer(target => target !== player && player.canCompare(target));
		},
		selectTarget: 1,
		filterTarget(card, player, target) {
			return target !== player && player.canCompare(target);
		},
		async content(event, trigger, player) {
			const selected = [];
			const winners = [];
			let allWon = true;
			let compareCount = 0;
			let currentTarget = event.target;

			while (currentTarget && currentTarget.isIn() && player.isIn()) {
				selected.add(currentTarget);
				if (!player.canCompare(currentTarget)) {
					allWon = false;
					break;
				}
				const pCards = player.getCards("h");
				const tCards = currentTarget.getCards("h");
				if (!pCards.length || !tCards.length) {
					allWon = false;
					break;
				}
				const pCard = pCards[Math.floor(get.event().getRand(`xu_lunxiong_p_${compareCount}`) * pCards.length)];
				const tCard = tCards[Math.floor(get.event().getRand(`xu_lunxiong_t_${compareCount}`) * tCards.length)];
				const res = await player
					.chooseToCompare(currentTarget)
					.set("fixedResult", {
						[player.playerid]: pCard,
						[currentTarget.playerid]: tCard,
					})
					.forResult();
				if (!res || res.cancelled) {
					allWon = false;
					break;
				}
				compareCount++;
				if (res.bool) {
					// 曹操赢
				} else {
					allWon = false;
					if (res.winner && res.winner !== player) {
						winners.add(res.winner);
					}
				}
				// 拼点结算后你获得其拼点牌
				const targetCard = res.target;
				if (targetCard && get.owner(targetCard) !== player && ["o", "d", "h"].includes(get.position(targetCard, true))) {
					await player.gain(targetCard, "gain2");
				}
				if (!player.isIn()) break;
				const hasNext = game.hasPlayer(t => t !== player && !selected.includes(t) && player.canCompare(t));
				if (!hasNext) break;

				const nextRes = await player
					.chooseTarget("论雄：是否继续选择一名未选择过的其他角色拼点？", (card, player, target) => {
						const selectedList = _status.event.selectedTargets || [];
						return target !== player && !selectedList.includes(target) && player.canCompare(target);
					})
					.set("selectedTargets", selected.slice())
					.set("ai", target => {
						const p = _status.event.player;
						const att = get.attitude(p, target);
						const hs = p.getCards("h");
						if (!hs.length || att >= 0) return -1;
						const maxNum = Math.max(...hs.map(c => get.number(c)));
						return maxNum >= 8 ? 5 - att : 2 - att;
					})
					.forResult();
				if (nextRes?.bool && nextRes.targets?.length) {
					currentTarget = nextRes.targets[0];
				} else {
					currentTarget = null;
				}
			}

			// 本流程中所有赢的其他角色获得“雄”直到你的下回合开始
			if (player.isIn() && winners.length) {
				get.info("xu_lunxiong").grantXiong(player, winners);
			}

			// 若你以此法与所有其他角色拼点且均赢，你摸三张牌（本回合不计入手牌上限）
			if (player.isIn()) {
				const otherPlayers = game.filterPlayer(t => t !== player && t.isIn());
				if (otherPlayers.length > 0 && allWon && compareCount === selected.length && otherPlayers.every(t => selected.includes(t))) {
					const drawnRes = await player.draw(3).forResult();
					const drawnCards = Array.isArray(drawnRes) ? drawnRes : drawnRes?.cards || [];
					if (drawnCards.length) {
						player.addGaintag(drawnCards, "xu_lunxiong_limit");
					}
				}
			}
		},
		mod: {
			targetInRange(card, player, target) {
				if (!target || player === target) return;
				const list = player.getStorage("xu_lunxiong_xiong");
				if (Array.isArray(list) && list.includes(target.playerid)) return true;
			},
			ignoredHandcard(card, player) {
				if (card.hasGaintag("xu_lunxiong_limit")) return true;
			},
		},
		group: ["xu_lunxiong_damage", "xu_lunxiong_clear_xiong", "xu_lunxiong_clear_limit"],
		subSkill: {
			damage: {
				audio: "xu_lunxiong",
				trigger: {
					global: "damageBegin3",
				},
				forced: true,
				filter(event, player) {
					const target = event.player;
					if (!target || !target.isIn() || event.num <= 0) return false;
					const list = player.getStorage("xu_lunxiong_xiong");
					return Array.isArray(list) && list.includes(target.playerid);
				},
				logTarget(event) {
					return event.player;
				},
				async content(event, trigger, player) {
					const target = trigger.player;
					if (!target || !target.isIn()) return;
					let rec = player.storage.xu_lunxiong_round_hit;
					if (!rec || rec.round !== game.roundNumber) {
						rec = { round: game.roundNumber, targets: [] };
					}
					const isFirstThisRound = !rec.targets.includes(target.playerid);
					if (isFirstThisRound) {
						rec.targets.push(target.playerid);
						player.storage.xu_lunxiong_round_hit = rec;
						player.syncStorage("xu_lunxiong_round_hit");
						player.markSkill("xu_lunxiong");
					}
					if (target.countGainableCards(player, "he") > 0) {
						await player.gainPlayerCard(target, "he", true);
					}
					if (isFirstThisRound) {
						trigger.num++;
						game.log(player, "的", "#g“雄”", "令", target, "受到的伤害+1");
					}
				},
				sub: true,
				sourceSkill: "xu_lunxiong",
			},
			clear_xiong: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				forceDie: true,
				trigger: {
					player: ["phaseBegin", "dieAfter"],
					global: "dieAfter",
				},
				filter(event, player, triggername) {
					const list = player.getStorage("xu_lunxiong_xiong");
					if (!Array.isArray(list) || !list.length) return false;
					if (event.player === player) return true;
					return triggername === "dieAfter" && event.player && list.includes(event.player.playerid);
				},
				async content(event, trigger, player) {
					if (trigger.player === player) {
						get.info("xu_lunxiong").clearXiong(player);
						return;
					}
					const dead = trigger.player;
					if (dead && Array.isArray(player.storage.xu_lunxiong_xiong)) {
						player.storage.xu_lunxiong_xiong.remove(dead.playerid);
						if (!player.storage.xu_lunxiong_xiong.length) {
							delete player.storage.xu_lunxiong_xiong;
							player.syncStorage("xu_lunxiong_xiong");
							player.unmarkSkill("xu_lunxiong");
						} else {
							player.syncStorage("xu_lunxiong_xiong");
							player.markSkill("xu_lunxiong");
						}
					}
				},
				sub: true,
				sourceSkill: "xu_lunxiong",
			},
			clear_limit: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					player: "phaseAfter",
				},
				async content(event, trigger, player) {
					player.removeGaintag("xu_lunxiong_limit");
				},
				sub: true,
				sourceSkill: "xu_lunxiong",
			},
			limit: {
				name: "论雄",
				sub: true,
				sourceSkill: "xu_lunxiong",
			},
		},
		ai: {
			order: 8,
			result: {
				target(player, target) {
					if (player === target || !player.canCompare(target)) return 0;
					const hs = player.getCards("h");
					if (!hs.length) return 0;
					const att = get.attitude(player, target);
					if (att >= 0) return -2;
					const maxNum = Math.max(...hs.map(c => get.number(c)));
					return maxNum >= 8 ? 5 : 3;
				},
			},
			threaten: 1.8,
		},
	},
	xu_lunxiong_mark: {
		charlotte: true,
		mark: true,
		marktext: "雄",
		intro: {
			name: "雄",
			content(storage, player) {
				const owners = Array.isArray(player.storage?.xu_lunxiong_owners) ? player.storage.xu_lunxiong_owners : [];
				const names = owners
					.map(id => game.findPlayer(p => p.playerid === id))
					.filter(Boolean)
					.map(p => get.translation(p));
				const ownerStr = names.length ? names.join("、") : "虚宴曹操";
				return `${ownerStr}对你使用牌无距离限制；当你受到伤害时，${ownerStr}获得你一张牌，若为本轮首次，此伤害+1。`;
			},
		},
	},
	// 虚魏华存 - 登斋 / 入靖 / 存神 / 传清
	xu_dengzhai: {
		audio: "ext:虚界/audio:3",
		priority: 1,
		locked: true,
		forced: true,
		mark: true,
		marktext: "斋",
		zoneNames: {
			h: "手牌区",
			e: "装备区",
			j: "判定区",
			x: "武将牌上区域",
			s: "特殊区域",
		},
		intro: {
			name: "登斋",
			content(storage, player) {
				const rec = player.storage.xu_dengzhai || {};
				const names = get.info("xu_dengzhai").zoneNames;
				const colorMap = { red: "红色", black: "黑色" };
				return Object.keys(names)
					.map(z => `${names[z]}：${colorMap[rec[z]] || "无"}`)
					.join("<br>");
			},
		},
		init(player) {
			if (!player.storage.xu_dengzhai || typeof player.storage.xu_dengzhai !== "object") {
				player.storage.xu_dengzhai = {};
			}
			player.markSkill("xu_dengzhai");
		},
		onremove(player) {
			delete player.storage.xu_dengzhai;
			player.syncStorage("xu_dengzhai");
			player.unmarkSkill("xu_dengzhai");
		},
		getEnteredByZone(event, player, triggername) {
			const result = [];
			if (!event || !player) return result;
			if (triggername === "gainAfter") {
				if (event.player === player && Array.isArray(event.cards) && event.cards.length) {
					result.push({ zone: "h", cards: event.cards.slice() });
				}
			} else if (triggername === "equipAfter") {
				if (event.player === player) {
					const cs =
						event.card && get.itemtype(event.card) === "card"
							? [event.card]
							: Array.isArray(event.cards) && event.cards.length
								? event.cards.slice()
								: event.card
									? [event.card]
									: [];
					if (cs.length) result.push({ zone: "e", cards: cs });
				}
			} else if (triggername === "addJudgeAfter") {
				if (event.player === player) {
					const cs = event.card ? [event.card] : Array.isArray(event.cards) ? event.cards.slice() : [];
					if (cs.length) result.push({ zone: "j", cards: cs });
				}
			} else if (triggername === "addToExpansionAfter") {
				if (event.player === player && Array.isArray(event.cards) && event.cards.length) {
					result.push({ zone: "x", cards: event.cards.slice() });
				}
			} else if (triggername === "xuVirtualZoneEnter") {
				if (event.player === player && event.zone && Array.isArray(event.cards) && event.cards.length) {
					result.push({ zone: event.zone, cards: event.cards.slice() });
				}
			} else if (triggername === "loseAfter" || triggername === "loseAsyncAfter") {
				if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return result;
				if (event.xu_destroying || event.getParent()?.xu_destroying) return result;
				const l = event.getl?.(player);
				if (l && Array.isArray(l.ss) && l.ss.length) {
					result.push({ zone: "s", cards: l.ss.slice() });
				}
			}
			return result;
		},
		trigger: {
			global: ["gainAfter", "equipAfter", "addJudgeAfter", "addToExpansionAfter", "loseAfter", "loseAsyncAfter", "xuVirtualZoneEnter"],
		},
		filter(event, player, triggername) {
			const entries = get.info("xu_dengzhai").getEnteredByZone(event, player, triggername);
			return entries.length > 0;
		},
		async content(event, trigger, player) {
			const info = get.info("xu_dengzhai");
			const entries = info.getEnteredByZone(trigger, player, event.triggername);
			if (!entries.length) return;
			if (!player.storage.xu_dengzhai || typeof player.storage.xu_dengzhai !== "object") {
				player.storage.xu_dengzhai = {};
			}
			const rec = player.storage.xu_dengzhai;
			let stateChanged = false;
			const triggersToResolve = [];

			const entryCardsByZone = new Map();
			const resolvedZones = new Set();
			for (const { zone, cards } of entries) {
				let prevColor = rec[zone] || null;
				let lastColor = null;
				let colorDiff = false;
				for (const card of cards) {
					const color = get.color(card, player);
					if (color !== "red" && color !== "black") continue;
					if (prevColor && prevColor !== color) {
						colorDiff = true;
					}
					prevColor = color;
					lastColor = color;
				}
				if (!lastColor) continue;
				if (!entryCardsByZone.has(zone)) entryCardsByZone.set(zone, []);
				entryCardsByZone.get(zone).addArray(cards);
				if (colorDiff && !resolvedZones.has(zone)) {
					resolvedZones.add(zone);
					triggersToResolve.push(zone);
				}
				if (rec[zone] !== lastColor) {
					rec[zone] = lastColor;
					stateChanged = true;
				}
			}

			if (stateChanged) {
				player.syncStorage("xu_dengzhai");
				player.markSkill("xu_dengzhai");
			}

			for (const zone of triggersToResolve) {
				if (!player.isIn()) break;
				const zoneCards =
					zone === "s" && entryCardsByZone.has("s") ? entryCardsByZone.get("s") : player.getCards(zone);
				if (!zoneCards.length) continue;
				const suits = zoneCards.map(c => get.suit(c, player)).filter(Boolean).unique();
				if (!suits.length) continue;

				let chosenSuit = suits[0];
				if (suits.length > 1) {
					const zoneLabel = info.zoneNames[zone] || zone;
					const res = await player
						.chooseControl(...suits)
						.set("prompt", `登斋：选择要销毁${zoneLabel}内的一种花色`)
						.set("targetZone", zone)
						.set("ai", () => {
							const evt = _status.event;
							const p = evt.player;
							const z = evt.targetZone;
							const controls = evt.controls || [];
							const all = p.getCards(z);
							let bestSuit = controls[0];
							let bestScore = Infinity;
							for (const s of controls) {
								const matched = all.filter(c => get.suit(c, p) === s);
								let score = 0;
								for (const c of matched) {
									if (z === "j" || get.name(c, p) === "du") score -= 5;
									else score += get.value(c, p) || 1;
								}
								if (score < bestScore) {
									bestScore = score;
									bestSuit = s;
								}
							}
							return bestSuit;
						})
						.forResult();
					if (res?.control && suits.includes(res.control)) {
						chosenSuit = res.control;
					}
				}

				const toDestroy = zoneCards.filter(c => get.suit(c, player) === chosenSuit);
				if (!toDestroy.length) continue;

				if (zone !== "s") {
					await player.lose(toDestroy, ui.special).set("getlx", false).set("xu_destroying", true);
				}
				for (const c of toDestroy) {
					if (typeof c.selfDestroy === "function") {
						c.selfDestroy(event);
					} else {
						c._selfDestroyed = true;
						c.fix();
						c.delete();
						game.log(c, "被销毁了");
					}
				}
				game.log(player, "通过", "#g〖登斋〗", "销毁了", info.zoneNames[zone] || zone, "内所有", `#y${get.translation(chosenSuit)}`, "牌");
			}
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_rujing: {
		audio: "ext:虚界/audio:3",
		locked: true,
		enable: ["chooseToUse", "chooseToRespond"],
		position: "ej",
		marktext: "靖",
		intro: {
			name: "入靖（本轮已用）",
			markcount(storage, player) {
				return get.info("xu_rujing").getUsedNames(player).length;
			},
			content(storage, player) {
				const names = get.info("xu_rujing").getUsedNames(player);
				if (!names.length) return "本轮尚未从装备区/判定区使用或打出牌";
				return "本轮已使用/打出：" + names.map(n => `【${get.translation(n)}】`).join("、");
			},
		},
		getUsedNames(player) {
			const rec = player.storage.xu_rujing_used;
			if (!rec || rec.round !== game.roundNumber || !Array.isArray(rec.names)) return [];
			return rec.names;
		},
		recordUsedName(player, name) {
			if (!name) return;
			if (!player.storage.xu_rujing_used || player.storage.xu_rujing_used.round !== game.roundNumber) {
				player.storage.xu_rujing_used = { round: game.roundNumber, names: [] };
			}
			player.storage.xu_rujing_used.names.add(name);
			player.syncStorage("xu_rujing_used");
			player.markSkill("xu_rujing");
		},
		onremove(player) {
			delete player.storage.xu_rujing_used;
			player.syncStorage("xu_rujing_used");
			player.unmarkSkill("xu_rujing");
		},
		filter(event, player) {
			const used = get.info("xu_rujing").getUsedNames(player);
			return player.getCards("ej").some(card => {
				if (get.type(card) === "equip") return false;
				const name = get.name(card, player);
				if (used.includes(name)) return false;
				const origFilter = event._backup ? event._backup.filterCard : event.filterCard;
				if (typeof origFilter === "function") {
					const vcard = {
						name,
						nature: get.nature(card, player),
						suit: get.suit(card, player),
						number: get.number(card, player),
						isCard: true,
					};
					return origFilter.call(event, vcard, player, event);
				}
				return true;
			});
		},
		filterCard(card, player) {
			if (get.type(card) === "equip") return false;
			const name = get.name(card, player);
			const used = get.info("xu_rujing").getUsedNames(player);
			if (used.includes(name)) return false;
			const evt = _status.event;
			const origFilter = evt?._backup ? evt._backup.filterCard : evt?.filterCard;
			if (typeof origFilter === "function") {
				const vcard = {
					name,
					nature: get.nature(card, player),
					suit: get.suit(card, player),
					number: get.number(card, player),
					isCard: true,
				};
				return origFilter.call(evt, vcard, player, evt);
			}
			return true;
		},
		viewAs(cards, player) {
			if (!cards || !cards.length) return null;
			const card = cards[0];
			return {
				name: get.name(card, player),
				nature: get.nature(card, player),
				suit: get.suit(card, player),
				number: get.number(card, player),
				isCard: true,
			};
		},
		onuse(result, player) {
			if (result?.card?.name) {
				get.info("xu_rujing").recordUsedName(player, result.card.name);
			}
		},
		onrespond(result, player) {
			if (result?.card?.name) {
				get.info("xu_rujing").recordUsedName(player, result.card.name);
			}
		},
		hiddenCard(player, name) {
			const used = get.info("xu_rujing").getUsedNames(player);
			if (used.includes(name)) return false;
			return player.getCards("ej").some(c => get.type(c, null, false) !== "equip" && get.name(c, false) === name);
		},
		getMaxEquipSlots(player) {
			let maxEquipSlots = 0;
			for (let i = 1; i <= 5; i++) {
				if (!player.isDisabled(i)) maxEquipSlots++;
			}
			return maxEquipSlots;
		},
		willAutoReplaceEquip(player, card) {
			if (!card || get.type(card) !== "equip") return false;
			const subtypes = typeof get.subtypes === "function" ? get.subtypes(card, false) : [get.subtype(card)].filter(Boolean);
			if (!subtypes.length) return false;
			return subtypes.some(sub => player.getEquips(sub).length > 0);
		},
		async ensureEquipCapacity(player, incomingCard) {
			if (!player || !player.isIn()) return false;
			const info = get.info("xu_rujing");
			const maxEquipSlots = info.getMaxEquipSlots(player);
			if (maxEquipSlots <= 0) return false;
			if (info.willAutoReplaceEquip(player, incomingCard)) return true;
			const currentCount = player.countCards("e");
			if (currentCount < maxEquipSlots) return true;
			const needRemove = currentCount - maxEquipSlots + 1;
			const repRes = await player
				.chooseCard("e", needRemove, true, `入靖：装备区已达上限（${maxEquipSlots}），请选择${get.cnNumber(needRemove)}张装备区内的牌顶替`)
				.set("ai", card => 10 - (get.value(card, _status.event.player) || 0))
				.forResult();
			if (repRes?.bool && repRes.cards?.length) {
				await player.loseToDiscardpile(repRes.cards);
				return true;
			}
			return false;
		},
		group: ["xu_rujing_record", "xu_rujing_equip_limit", "xu_rujing_cycle", "xu_rujing_judge_guard", "xu_rujing_round_clear"],
		subSkill: {
			equip_limit: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					player: "equipBefore",
				},
				filter(event, player) {
					const info = get.info("xu_rujing");
					const maxEquipSlots = info.getMaxEquipSlots(player);
					if (maxEquipSlots <= 0) return true;
					if (info.willAutoReplaceEquip(player, event.card)) return false;
					return player.countCards("e") >= maxEquipSlots;
				},
				async content(event, trigger, player) {
					const ok = await get.info("xu_rujing").ensureEquipCapacity(player, trigger.card);
					if (!ok) {
						trigger.cancel();
					}
				},
				sub: true,
				sourceSkill: "xu_rujing",
			},
			record: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				firstDo: true,
				trigger: {
					global: ["loseAfter", "loseAsyncAfter"],
				},
				filter(event, player, triggername) {
					if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
					if (event.xu_destroying || event.getParent()?.xu_destroying) return false;
					if (event.position !== ui.ordering) return false;
					const l = event.getl?.(player);
					return Boolean(l && (l.hs?.length || l.es?.length || l.js?.length));
				},
				async content(event, trigger, player) {
					const l = trigger.getl?.(player);
					if (!l) return;
					for (const c of l.hs || []) {
						c._xu_rujing_from = { playerid: player.playerid, zone: "h" };
					}
					for (const c of l.es || []) {
						c._xu_rujing_from = { playerid: player.playerid, zone: "e" };
					}
					for (const c of l.js || []) {
						c._xu_rujing_from = { playerid: player.playerid, zone: "j" };
					}
				},
				sub: true,
				sourceSkill: "xu_rujing",
			},
			cycle: {
				audio: "xu_rujing",
				forced: true,
				trigger: {
					global: ["orderingDiscardBefore", "cardsDiscardBefore"],
				},
				getCycleCards(event, player, triggername) {
					const pool =
						triggername === "orderingDiscardBefore"
							? event.relatedEvent?.orderingCards || []
							: event.cards || [];
					return pool.filter(
						card =>
							card &&
							get.position(card, true) === "o" &&
							card._xu_rujing_from?.playerid === player.playerid &&
							["h", "e", "j"].includes(card._xu_rujing_from.zone)
					);
				},
				filter(event, player, triggername) {
					return get.info("xu_rujing_cycle").getCycleCards(event, player, triggername).length > 0;
				},
				async content(event, trigger, player) {
					const matched = get.info("xu_rujing_cycle").getCycleCards(trigger, player, event.triggername);
					if (!matched.length) return;
					const pool =
						event.triggername === "orderingDiscardBefore"
							? trigger.relatedEvent?.orderingCards
							: trigger.cards;
					const toH = [];
					const toE = [];
					const toJ = [];
					// 先收集再统一从待弃牌数组中剔除，避免遍历过程中改动正在被引擎遍历的数组
					if (Array.isArray(pool)) {
						for (const c of matched.slice()) pool.remove(c);
					}
					for (const c of matched) {
						const prevZone = c._xu_rujing_from.zone;
						delete c._xu_rujing_from;
						delete c._xu_rujing_judge;
						if (prevZone === "h") toE.push(c);
						else if (prevZone === "e") toJ.push(c);
						else if (prevZone === "j") toH.push(c);
					}
					if (toE.length && player.isIn()) {
						for (const c of toE) {
							if (!player.isIn()) break;
							const isRealEquip = get.type(c) === "equip" && player.canEquip(c, true);
							const canPut = await get.info("xu_rujing").ensureEquipCapacity(player, isRealEquip ? c : null);
							if (!canPut) {
								await game.cardsDiscard([c]);
								continue;
							}
							if (isRealEquip) {
								await player.equip(c);
							} else {
								player.addVirtualEquip(get.autoViewAs(c, void 0, false), [c]);
								game.log(player, "将", c, "置入了装备区");
								const next = game.createEvent("xuVirtualZoneEnter", false, get.event());
								next.player = player;
								next.zone = "e";
								next.cards = [c];
								next.setContent("emptyEvent");
								await next;
							}
						}
					}
					if (toJ.length && player.isIn()) {
						for (const c of toJ) {
							player.addVirtualJudge(get.autoViewAs(c, void 0, false), [c]);
							c._xu_rujing_judge = true;
							game.log(player, "将", c, "置入了判定区");
							const next = game.createEvent("xuVirtualZoneEnter", false, get.event());
							next.player = player;
							next.zone = "j";
							next.cards = [c];
							next.setContent("emptyEvent");
							await next;
						}
					}
					if (toH.length && player.isIn()) {
						await player.gain(toH, "gain2");
					}
				},
				sub: true,
				sourceSkill: "xu_rujing",
			},
			judge_guard: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				firstDo: true,
				trigger: {
					player: "phaseJudge",
				},
				filter(event, player) {
					// 仅处理由〖入靖〗放入判定区、且不是延时锦囊的牌
					const card = event.card;
					if (!card || !card._xu_rujing_judge) return false;
					return get.type(card) !== "delay";
				},
				async content(event, trigger, player) {
					const card = trigger.card;
					if (card) delete card._xu_rujing_judge;
					// nojudge 跳过判定，cancelled 跳过该牌本身的结算（引擎每张牌前会重置 cancelled）
					trigger.nojudge = true;
					trigger.cancelled = true;
				},
				sub: true,
				sourceSkill: "xu_rujing",
			},
			round_clear: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					global: "roundStart",
				},
				async content(event, trigger, player) {
					delete player.storage.xu_rujing_used;
					player.syncStorage("xu_rujing_used");
					player.unmarkSkill("xu_rujing");
				},
				sub: true,
				sourceSkill: "xu_rujing",
			},
		},
		ai: {
			respondSha: true,
			respondShan: true,
			save: true,
			skillTagFilter(player, tag) {
				if (!player || player._xu_rujing_tag_checking) return false;
				player._xu_rujing_tag_checking = true;
				try {
					const used = get.info("xu_rujing").getUsedNames(player);
					const nonEquips = player.getCards("ej").filter(c => {
						if (get.type(c, null, false) === "equip") return false;
						const name = get.name(c, false);
						return Boolean(name) && !used.includes(name);
					});
					if (!nonEquips.length) return false;
					if (tag === "respondSha") return nonEquips.some(c => get.name(c, false) === "sha");
					if (tag === "respondShan") return nonEquips.some(c => get.name(c, false) === "shan");
					if (tag === "save") return nonEquips.some(c => ["tao", "jiu"].includes(get.name(c, false)));
					return true;
				} finally {
					delete player._xu_rujing_tag_checking;
				}
			},
			order: 7,
			result: {
				player: 1,
			},
			threaten: 1.6,
		},
	},
	xu_cunshen: {
		audio: "ext:虚界/audio:3",
		priority: -1,
		locked: true,
		forced: true,
		zhuanhuanji: true,
		mark: true,
		marktext: "存",
		realms: [{ idx: 0, key: "j", name: "天", zoneName: "判定区" }, { idx: 1, key: "h", name: "地", zoneName: "手牌区" }, { idx: 2, key: "e", name: "人", zoneName: "装备区" }],
		getCurrentRealm(player) { const info = get.info("xu_cunshen"); let idx = Number(player?.storage?.xu_cunshen_realm); if (!Number.isInteger(idx) || idx < 0 || idx > 2) idx = 0; return info.realms[idx]; },
		init(player) { if (!Number.isInteger(player.storage.xu_cunshen_realm) || player.storage.xu_cunshen_realm < 0 || player.storage.xu_cunshen_realm > 2) { player.storage.xu_cunshen_realm = 0; player.syncStorage("xu_cunshen_realm"); } player.markSkill("xu_cunshen"); },
		onremove(player) { delete player.storage.xu_cunshen_realm; player.syncStorage("xu_cunshen_realm"); player.unmarkSkill("xu_cunshen"); },
		intro: {
			name: "存神",
			markcount(storage, player) { const realm = get.info("xu_cunshen").getCurrentRealm(player); return realm.name + (player.storage.xu_cunshen ? "阴" : "阳"); },
			content(storage, player) { const realm = get.info("xu_cunshen").getCurrentRealm(player); const isYin = !!player.storage.xu_cunshen; return `当前条件：${realm.name}（${realm.zoneName}牌花色相同）<br>当前效果：${isYin ? "阴态 — 令一名其他角色获得〖登斋〗直至其下回合结束" : "阳态 — 令一名其他角色获得〖入靖〗直至其下回合结束"}`; },
		},
		isSameSuitZone(player, zone) { const cards = player.getCards(zone); if (!cards.length) return false; const suits = cards.map(c => get.suit(c, player)).filter(x => x && x !== "none"); if (suits.length !== cards.length) return false; return suits.unique().length === 1; },
		getTriggeredZones(event, player, triggername) {
			const zones = []; if (!event || !player) return zones;
			if (triggername === "gainAfter") { if (event.player === player && Array.isArray(event.cards) && event.cards.length) zones.add("h"); }
			else if (triggername === "equipAfter") { if (event.player === player) zones.add("e"); }
			else if (triggername === "addJudgeAfter") { if (event.player === player) zones.add("j"); }
			else if (triggername === "xuVirtualZoneEnter") { if (event.player === player && ["j", "h", "e"].includes(event.zone)) zones.add(event.zone); }
			else if (triggername === "loseAfter" || triggername === "loseAsyncAfter") { if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return zones; const l = event.getl?.(player); if (l?.js?.length) zones.add("j"); if (l?.hs?.length) zones.add("h"); if (l?.es?.length) zones.add("e"); }
			const info = get.info("xu_cunshen"); const realm = info.getCurrentRealm(player);
			return zones.includes(realm.key) && info.isSameSuitZone(player, realm.key) ? [realm.key] : [];
		},
		grantUntilNextTurnEnd(target, skill) { if (!target || !target.isIn()) return; const hadNative = target.hasSkill(skill, null, false, false) && !target.storage?.xu_cunshen_temp?.[skill]; if (!hadNative) target.addSkill(skill); if (!target.storage.xu_cunshen_temp) target.storage.xu_cunshen_temp = {}; target.storage.xu_cunshen_temp[skill] = { skipCurrentTurn: _status.currentPhase === target, hadNative }; if (!target.hasSkill("xu_cunshen_cleanup")) target.addSkill("xu_cunshen_cleanup"); },
		trigger: { global: ["gainAfter", "loseAfter", "loseAsyncAfter", "equipAfter", "addJudgeAfter", "xuVirtualZoneEnter"] },
		filter(event, player, triggername) { if (!game.hasPlayer(t => t !== player && t.isIn())) return false; return get.info("xu_cunshen").getTriggeredZones(event, player, triggername).length > 0; },
		async content(event, trigger, player) {
			const info = get.info("xu_cunshen"); const realm = info.getCurrentRealm(player);
			if (!info.getTriggeredZones(trigger, player, event.triggername).includes(realm.key)) return;
			if (!player.isIn() || !info.isSameSuitZone(player, realm.key) || !game.hasPlayer(t => t !== player && t.isIn())) return;
			const isYin = !!player.storage.xu_cunshen; const skillToGrant = isYin ? "xu_dengzhai" : "xu_rujing";
			const res = await player.chooseTarget(`存神（${realm.name}·${realm.zoneName}花色相同）：令一名其他角色获得【${get.translation(skillToGrant)}】直至其下回合结束`, true, (card, player, target) => target !== player && target.isIn()).set("grantSkill", skillToGrant).set("ai", target => { const evt = _status.event; const att = get.attitude(evt.player, target); return evt.grantSkill === "xu_rujing" ? (att > 0 ? att + 2 : -1) : (att < 0 ? 2 - att : 0.5); }).forResult();
			if (!res?.bool || !res.targets?.length) return; const target = res.targets[0]; if (!target || !target.isIn()) return;
			info.grantUntilNextTurnEnd(target, skillToGrant); player.line(target, "green");
			game.log(player, "令", target, "获得了", `#g【${get.translation(skillToGrant)}】`, "直至其下回合结束");
			player.storage.xu_cunshen_realm = (realm.idx + 1) % 3; player.syncStorage("xu_cunshen_realm");
			player.changeZhuanhuanji("xu_cunshen"); player.syncStorage("xu_cunshen");
			player.markSkill("xu_cunshen"); if (typeof player.updateMarks === "function") player.updateMarks("xu_cunshen");
		},
		ai: { threaten: 1.5 },
	},
	xu_cunshen_cleanup: {
		charlotte: true,
		forced: true,
		silent: true,
		popup: false,
		trigger: {
			player: "phaseAfter",
			global: "dieAfter",
		},
		filter(event, player, triggername) {
			if (triggername === "dieAfter") return event.player === player;
			// 仅在整回合结束时（_status.currentPhase 尚未清除）清理，避免小阶段误移除
			return _status.currentPhase === player;
		},
		async content(event, trigger, player) {
			const map = player.storage.xu_cunshen_temp;
			if (!map || typeof map !== "object") {
				player.removeSkill("xu_cunshen_cleanup");
				return;
			}
			for (const sk of Object.keys(map)) {
				const rec = map[sk];
				if (rec.skipCurrentTurn) {
					rec.skipCurrentTurn = false;
					continue;
				}
				if (!rec.hadNative && player.hasSkill(sk)) {
					player.removeSkill(sk);
					game.log(player, "失去了", `#g【${get.translation(sk)}】`);
				}
				delete map[sk];
			}
			if (!Object.keys(map).length) {
				delete player.storage.xu_cunshen_temp;
				player.removeSkill("xu_cunshen_cleanup");
			}
		},
	},
	xu_chuanqing: {
		audio: "ext:虚界/audio:3",
		locked: true,
		forced: true,
		trigger: {
			global: "cardDestroyed",
		},
		filter(event) {
			const count = Array.isArray(event.cards) && event.cards.length ? event.cards.length : event.card ? 1 : 0;
			return count > 0;
		},
		async content(event, trigger, player) {
			const count = Array.isArray(trigger.cards) && trigger.cards.length ? trigger.cards.length : trigger.card ? 1 : 0;
			if (count <= 0) return;
			const pool = Array.isArray(lib.inpile) && lib.inpile.length ? lib.inpile : ["sha"];
			const suits = ["spade", "heart", "club", "diamond"];
			const generated = [];
			const rnd = get.event();
			for (let i = 0; i < count; i++) {
				// 用带下标的 key，保证每张牌独立随机（无 key 时 getRand 会返回同一个缓存值）
				const name = pool[Math.floor(rnd.getRand(`cq_${i}_name`) * pool.length)] || "sha";
				const suit = suits[Math.floor(rnd.getRand(`cq_${i}_suit`) * suits.length)] || "spade";
				const number = Math.floor(rnd.getRand(`cq_${i}_num`) * 13) + 1;
				const card = game.createCard(name, suit, number);
				if (card) generated.push(card);
			}
			if (!generated.length) return;
			if (typeof game.updateRoundNumber === "function") {
				game.updateRoundNumber();
			}
			// 走标准牌堆流程（默认追加至牌堆底），兼容无 ui.cardPile 的情况
			await game.cardsGotoPile(generated);
			game.log(player, "发动了", "#g〖传清〗", "，在牌堆底生成了", get.cnNumber(generated.length), "张随机牌");
		},
		ai: {
			threaten: 1.2,
		},
	},
	// 虚羊献容 - 废立
	xu_feili: {
		audio: "ext:虚界/audio:3",
		locked: true,
		forced: true,
		forceDie: true,
		derivation: ["xu_fenglao", "xu_fenglin"],
		global: ["xu_feili_give", "xu_feili_club_tao"],
		group: ["xu_feili_after", "xu_feili_healer_track", "xu_feili_club_tao_extra"],
		mark: true,
		marktext: "废",
		intro: {
			name: "废立",
			content(storage, player) {
				const count = player.storage.xu_feili_dyingOutCount || 0;
				const nextGain = (count + 1) % 2 === 1 ? "【凤牢】" : "【凤临】";
				const parts = [`已脱离濒死：${count}次（下次获得${nextGain}）`];
				const used = player.storage.xu_feili_usedDieSkills || [];
				if (used.length) {
					parts.push(`已发动死亡技：${used.map(s => get.translation(s)).join("、")}`);
				}
				const helper = get.info("xu_feili");
				const healers = (player.storage.xu_fenglin_healers || [])
					.map(id => helper.resolvePlayer(id))
					.filter(Boolean);
				if (healers.length) {
					parts.push(`恢复过你体力的角色：${healers.map(p => get.translation(p)).join("、")}`);
				}
				const granted = player.storage.xu_fenglin_granted;
				if (granted?.targetId && granted?.skill) {
					const tgt = helper.resolvePlayer(granted.targetId);
					if (tgt) {
						parts.push(`〖凤临〗赋予：${get.translation(tgt)}－【${get.translation(granted.skill)}】`);
					}
				}
				return parts.join("<br>");
			},
		},
		resolvePlayer(idOrPlayer) {
			if (!idOrPlayer) return null;
			if (typeof idOrPlayer === "object" && idOrPlayer.playerid) return idOrPlayer;
			const all = game.players.concat(game.dead || []);
			return all.find(p => p && p.playerid === idOrPlayer) || null;
		},
		getPlainInfo(skill) {
			const raw = lib.translate[skill + "_info"] || "";
			if (!raw) return "";
			const text = typeof get.plainText === "function" ? get.plainText(raw) : String(raw).replace(/<[^>]*>/g, "");
			return text.replace(/\s+/g, "");
		},
		isSkillExcluded(skill) {
			if (!skill || !lib.skill[skill]) return true;
			if (skill === "xu_feili" || skill === "xu_fenglao" || skill === "xu_fenglin") return true;
			if (skill.startsWith("xu_feili_") || skill.startsWith("xu_fenglao_") || skill.startsWith("xu_fenglin_")) return true;
			if (!lib.translate[skill] || !lib.translate[skill + "_info"]) return true;
			const info = lib.skill[skill];
			if (info.charlotte || info.sub || info.nopop || info.zhuSkill) return true;
			return false;
		},
		isUniqueMaxHandcard(player) {
			if (!player || !player.isIn()) return false;
			const myCount = player.countCards("h");
			return !game.hasPlayer(cur => cur !== player && cur.countCards("h") >= myCount);
		},
		collectEntries(skill, depth = 0, out = [], seen = new Set()) {
			if (!skill || depth > 2 || seen.has(skill)) return out;
			seen.add(skill);
			const info = lib.skill[skill];
			if (!info) return out;
			out.push([skill, info]);
			if (Array.isArray(info.group)) {
				for (const sub of info.group) {
					if (typeof sub === "string") this.collectEntries(sub, depth + 1, out, seen);
				}
			} else if (typeof info.group === "string") {
				this.collectEntries(info.group, depth + 1, out, seen);
			}
			if (info.subSkill && typeof info.subSkill === "object") {
				for (const k of Object.keys(info.subSkill)) {
					const fullName = `${skill}_${k}`;
					if (lib.skill[fullName]) this.collectEntries(fullName, depth + 1, out, seen);
				}
			}
			return out;
		},
		getAllPackSkills() {
			const list = [];
			const seen = new Set();
			const addFromChar = ch => {
				const skills = Array.isArray(ch) ? ch[3] : ch?.skills;
				if (!Array.isArray(skills)) return;
				for (const s of skills) {
					if (typeof s === "string" && !seen.has(s)) {
						seen.add(s);
						list.push(s);
					}
				}
			};
			for (const packName in lib.characterPack) {
				const pack = lib.characterPack[packName];
				if (!pack || typeof pack !== "object") continue;
				for (const cid in pack) {
					addFromChar(pack[cid]);
				}
			}
			for (const cid in lib.character) {
				addFromChar(lib.character[cid]);
			}
			return list;
		},
		getSkillOwnerId(skill) {
			if (!_status._xu_yangxianrong_ownerIdMap) {
				const map = {};
				const recordChar = (cid, ch) => {
					const skills = Array.isArray(ch) ? ch[3] : ch?.skills;
					if (!Array.isArray(skills)) return;
					for (const s of skills) {
						if (!map[s]) map[s] = cid;
					}
				};
				for (const cid in lib.character) {
					recordChar(cid, lib.character[cid]);
				}
				for (const packName in lib.characterPack) {
					const pack = lib.characterPack[packName];
					if (!pack || typeof pack !== "object") continue;
					for (const cid in pack) {
						recordChar(cid, pack[cid]);
					}
				}
				_status._xu_yangxianrong_ownerIdMap = map;
			}
			return _status._xu_yangxianrong_ownerIdMap[skill] || "";
		},
		getSkillOwnerName(skill) {
			const cid = this.getSkillOwnerId(skill);
			return cid ? get.translation(cid) : "";
		},
		pickRandom(list, count, eventObj, keyPrefix) {
			const arr = list.slice();
			const n = Math.min(count, arr.length);
			for (let i = 0; i < n; i++) {
				const rnd = typeof eventObj?.getRand === "function" ? eventObj.getRand(`${keyPrefix}_${i}`) : Math.random();
				const j = i + Math.floor(rnd * (arr.length - i));
				const tmp = arr[i];
				arr[i] = arr[j];
				arr[j] = tmp;
			}
			return arr.slice(0, n);
		},
		getCulpritFromDying(trigger) {
			if (trigger?.source && get.itemtype(trigger.source) === "player") return trigger.source;
			const reason = trigger?.reason;
			if (!reason) return null;
			if (reason.source && get.itemtype(reason.source) === "player") return reason.source;
			if (reason.name === "loseHp" && typeof reason.getParent === "function") {
				let cur = reason.getParent();
				let guard = 0;
				while (cur && guard++ < 8) {
					if (cur.player && get.itemtype(cur.player) === "player" && cur.name && !cur.name.startsWith("phase")) {
						return cur.player;
					}
					cur = cur.getParent?.();
				}
			}
			return null;
		},
		getMatchedTriggers(trigField, targets) {
			if (!trigField) return [];
			const list = Array.isArray(trigField) ? trigField : [trigField];
			return list.filter(t => targets.includes(t));
		},
		getDieSkillCandidates(player, mockDie) {
			const dieTriggers = ["die", "dieBegin", "dieBefore", "dieAfter"];
			const primary = [];
			const fallback = [];
			const skills = this.getAllPackSkills();
			for (const skill of skills) {
				if (this.isSkillExcluded(skill)) continue;
				const plain = this.getPlainInfo(skill);
				if (!plain.includes("当你死亡时")) continue;
				const entries = this.collectEntries(skill);
				const validEntries = [];
				let needsSource = plain.includes("杀死你的角色");
				for (const [entryName, entryInfo] of entries) {
					if (!entryInfo || typeof entryInfo.content !== "function" && !Array.isArray(entryInfo.content)) continue;
					const matched = this.getMatchedTriggers(entryInfo.trigger?.player, dieTriggers);
					if (!matched.length) continue;
					const trigName = matched[0];
					const testEvt = Object.assign(Object.create(mockDie), { triggername: trigName });
					let ok = true;
					if (typeof entryInfo.filter === "function") {
						try {
							ok = Boolean(entryInfo.filter(testEvt, player, trigName));
						} catch {
							ok = false;
						}
					}
					if (ok) {
						validEntries.push({ entryName, entryInfo, triggername: trigName });
					}
				}
				if (!validEntries.length) continue;
				const item = { skill, entries: validEntries };
				if (!mockDie.source && needsSource) {
					fallback.push(item);
				} else {
					primary.push(item);
				}
			}
			return primary.length ? primary : fallback;
		},
		getDamageEndSkills(player) {
			const result = [];
			const skills = this.getAllPackSkills();
			for (const skill of skills) {
				if (this.isSkillExcluded(skill)) continue;
				if (player.hasSkill(skill, null, null, false)) continue;
				const plain = this.getPlainInfo(skill);
				if (!plain.includes("当你受到伤害后")) continue;
				const entries = this.collectEntries(skill);
				const hasDamageEnd = entries.some(([, info]) => {
					const matched = this.getMatchedTriggers(info?.trigger?.player, ["damageEnd"]);
					return matched.length > 0;
				});
				if (!hasDamageEnd) continue;
				result.push(skill);
			}
			return result;
		},
		getPhaseUseOnceSkills(healers) {
			const result = [];
			const skills = this.getAllPackSkills();
			for (const skill of skills) {
				if (this.isSkillExcluded(skill)) continue;
				const plain = this.getPlainInfo(skill);
				if (!plain.includes("出牌阶段限一次")) continue;
				const entries = this.collectEntries(skill);
				const hasPhaseUse = entries.some(([, info]) => {
					if (!info?.enable) return false;
					if (info.enable === "phaseUse") return true;
					return Array.isArray(info.enable) && info.enable.includes("phaseUse");
				});
				if (!hasPhaseUse) continue;
				if (healers.length && !healers.some(h => h && !h.hasSkill(skill, null, null, false))) continue;
				result.push(skill);
			}
			return result;
		},
		scoreDamageEndSkill(skill) {
			const info = lib.skill[skill] || {};
			const plain = this.getPlainInfo(skill);
			let score = 0;
			if (info.ai?.maixie || info.ai?.maixie_hp) score += 4;
			if (plain.includes("摸")) score += 3;
			if (plain.includes("获得")) score += 2;
			if (plain.includes("回复")) score += 3;
			if (plain.includes("造成") && plain.includes("伤害")) score += 2;
			if (plain.includes("弃置") && plain.includes("你的")) score -= 2;
			if (plain.includes("失去") && plain.includes("体力")) score -= 3;
			if (info.locked || info.forced) score += 0.5;
			return score;
		},
		scorePhaseUseSkill(skill) {
			const info = lib.skill[skill] || {};
			const plain = this.getPlainInfo(skill);
			let score = typeof info.ai?.order === "number" ? info.ai.order * 0.2 : 1;
			if (plain.includes("摸")) score += 3;
			if (plain.includes("伤害")) score += 3;
			if (plain.includes("回复")) score += 3;
			if (plain.includes("获得")) score += 2;
			if (plain.includes("翻面")) score += 2;
			if (plain.includes("弃置")) score += 1.5;
			if (plain.includes("失去") && plain.includes("体力")) score -= 1;
			return score;
		},
		// 参考赵襄（refuhan / xu_fuhan）选技能样式：grid 布局 + 武将牌 + tdnodes 技能按钮 + 技能描述
		createZhaoxiangSkillContent(title, pool) {
			return [
				[[title], "addNewRow"],
				[
					dialog => {
						const ev = get.event();
						const items = ev.zxItems || [];
						const column = Math.max(1, Math.min(items.length, 5));
						if (column >= 4) {
							dialog.css({
								width: "100%",
								left: 0,
							});
						}
						const contentx = ui.create.div(".content", dialog.content);
						contentx.css({
							position: "relative",
							display: "grid",
							gridTemplateColumns: `repeat(${column}, minmax(0, 1fr))`,
							gap: "10px",
							width: "100%",
							maxWidth: "100%",
							margin: "auto",
							padding: "6px 12px 10px",
							boxSizing: "border-box",
							alignItems: "start",
						});
						for (const item of items) {
							const div = ui.create.div(".buttons", contentx);
							div.css({
								position: "relative",
								display: "flex",
								flexDirection: "column",
								alignItems: "center",
								boxSizing: "border-box",
								gap: "6px",
								width: "100%",
								minWidth: "0",
							});
							if (item.ownerId && !get.character(item.ownerId)?.isNull) {
								const charBtn = ui.create.button(item.ownerId, "character", div);
								charBtn.style.setProperty("opacity", "1", "important");
								charBtn.style.setProperty("position", "relative");
								charBtn.style.setProperty("margin", "0", "important");
							}
							const skillBtns = ui.create.buttons([[item.skill, get.translation(item.skill)]], "tdnodes", div);
							for (const b of skillBtns) {
								b.style.setProperty("position", "relative");
								b.style.setProperty("margin", "0");
							}
							dialog.buttons = dialog.buttons.concat(skillBtns);
							const descDiv = ui.create.div(div);
							descDiv.innerHTML = item.desc || "";
							descDiv.css({
								position: "static",
								boxSizing: "border-box",
								width: "100%",
								fontSize: "12px",
								lineHeight: "1.45",
								textAlign: "left",
								padding: "4px 6px",
								wordBreak: "break-word",
								opacity: "0.92",
							});
						}
					},
					"handle",
				],
			];
		},
		buildZhaoxiangItems(pool) {
			return pool.map(skill => ({
				skill,
				ownerId: this.getSkillOwnerId(skill),
				desc: get.translation(skill + "_info") || "",
			}));
		},
		async executeDieSkill(player, item, mockDie) {
			const { skill, entries } = item;
			player.popup(skill);
			game.log(player, "因", "#g〖废立〗", "随机选中了", "#g〖" + get.translation(skill) + "〗");
			for (const { entryName, entryInfo, triggername } of entries) {
				const trigEvt = Object.assign(Object.create(mockDie), { triggername });
				try {
					let costResult = null;
					if (entryInfo.cost) {
						const costEvt = game.createEvent(entryName + "_cost", false, get.event());
						costEvt.player = player;
						costEvt._trigger = trigEvt;
						costEvt.triggername = triggername;
						costEvt.skill = entryName;
						costEvt.forceDie = true;
						costEvt.setContent(entryInfo.cost);
						await costEvt;
						if (!costEvt.result?.bool) continue;
						costResult = costEvt.result;
					} else if (!entryInfo.forced && !entryInfo.direct) {
						const res = await player
							.chooseBool(`是否发动【${get.translation(skill)}】？`, get.translation(skill + "_info") || "")
							.set("ai", () => true)
							.forResult();
						if (!res?.bool) continue;
					}
					const subEvt = game.createEvent(entryName, true, get.event());
					subEvt.player = player;
					subEvt._trigger = trigEvt;
					subEvt.triggername = triggername;
					subEvt.skill = entryName;
					subEvt.forceDie = true;
					if (costResult) {
						if (costResult.cost_data !== undefined) subEvt.cost_data = costResult.cost_data;
						if (costResult.targets) subEvt.targets = costResult.targets;
						if (costResult.cards) subEvt.cards = costResult.cards;
					}
					subEvt.setContent(entryInfo.content);
					await subEvt;
				} catch (err) {
					console.error("[xu_feili] 执行随机死亡技出错:", skill, entryName, err);
				}
			}
		},
		async activateFenglao(player, eventObj) {
			const helper = get.info("xu_feili");
			const culprit = helper.resolvePlayer(player.storage.xu_feili_lastCulprit);
			if (!culprit || !culprit.isIn()) {
				player.storage.xu_fenglao_culprit = null;
				delete player.storage.xu_fenglao_granted;
				player.syncStorage("xu_fenglao_culprit");
				player.syncStorage("xu_fenglao_granted");
				player.markSkill("xu_fenglao");
				game.log(player, "的", "#g〖凤牢〗", "：上次令其进入濒死状态的角色不存在或已阵亡，不触发选技与回合开始伤害");
				return;
			}
			player.storage.xu_fenglao_culprit = culprit.playerid;
			player.syncStorage("xu_fenglao_culprit");
			const pool = helper.getDamageEndSkills(player);
			if (pool.length) {
				const picked = helper.pickRandom(pool, 3, eventObj, "xu_fenglao_pick");
				const zxItems = helper.buildZhaoxiangItems(picked);
				const contentArr = helper.createZhaoxiangSkillContent(
					`〖凤牢〗：请为${get.translation(player)}选择一个“当你受到伤害后”的技能`,
					picked
				);
				const res = await culprit
					.chooseButton(contentArr, 1, true)
					.set("zxItems", zxItems)
					.set("targetPlayer", player)
					.set("ai", button => {
						const s = button?.link;
						if (!s) return 0;
						const tgt = get.event().targetPlayer;
						const me = get.player();
						const att = tgt ? get.attitude(me, tgt) : -1;
						const raw = get.info("xu_feili").scoreDamageEndSkill(s);
						return att > 0 ? raw : -raw;
					})
					.forResult();
				const chosen = res?.links?.[0] && picked.includes(res.links[0]) ? res.links[0] : picked[0];
				if (chosen && !player.hasSkill(chosen, null, null, false)) {
					player.storage.xu_fenglao_granted = chosen;
					player.syncStorage("xu_fenglao_granted");
					await player.addSkills(chosen);
					game.log(culprit, "令", player, "因", "#g〖凤牢〗", "获得了", "#g〖" + get.translation(chosen) + "〗");
				}
			}
			player.markSkill("xu_fenglao");
		},
		async activateFenglin(player, eventObj) {
			const helper = get.info("xu_feili");
			// 每次获得〖凤临〗时，先移除上次因〖凤临〗赋予的技能
			const prev = player.storage.xu_fenglin_granted;
			if (prev && prev.targetId && prev.skill && prev.ownedByFenglin) {
				const prevTarget = helper.resolvePlayer(prev.targetId);
				if (prevTarget && prevTarget.isAlive?.() && prevTarget.hasSkill(prev.skill, null, null, false)) {
					await prevTarget.removeSkills(prev.skill);
					game.log(prevTarget, "因", player, "再次获得", "#g〖凤临〗", "失去了", "#g〖" + get.translation(prev.skill) + "〗");
				}
			}
			delete player.storage.xu_fenglin_granted;
			player.syncStorage("xu_fenglin_granted");
			player.markSkill("xu_fenglin");

			const healers = (player.storage.xu_fenglin_healers || [])
				.map(id => helper.resolvePlayer(id))
				.filter(p => p && p.isIn());
			if (!healers.length) return;
			const pool = helper.getPhaseUseOnceSkills(healers);
			if (!pool.length) return;
			const picked = helper.pickRandom(pool, 3, eventObj, "xu_fenglin_pick");
			const zxItems = helper.buildZhaoxiangItems(picked);
			const contentArr = helper.createZhaoxiangSkillContent(
				"〖凤临〗：你可以选择一个“出牌阶段限一次”的技能令一名恢复过你体力的角色获得",
				picked
			);
			const res = await player
				.chooseButton(contentArr, 1, false)
				.set("zxItems", zxItems)
				.set("healers", healers)
				.set("ai", button => {
					const s = button?.link;
					if (!s) return 0;
					const ev = get.event();
					const me = get.player();
					const hs = ev.healers || [];
					const hasFriend = hs.some(h => get.attitude(me, h) > 0);
					if (!hasFriend) return -1;
					return get.info("xu_feili").scorePhaseUseSkill(s);
				})
				.forResult();
			const chosen = res?.bool && res.links?.[0];
			if (!chosen || !picked.includes(chosen)) return;
			const validHealers = healers.filter(h => !h.hasSkill(chosen, null, null, false));
			if (!validHealers.length) return;
			const tgtRes = await player
				.chooseTarget(`〖凤临〗：选择一名恢复过你体力的角色获得【${get.translation(chosen)}】`, (card, p, target) => {
					const allowed = get.event().allowedHealers || [];
					return allowed.includes(target);
				})
				.set("allowedHealers", validHealers)
				.set("ai", target => {
					const me = get.player();
					const att = get.attitude(me, target);
					if (att <= 0) return att;
					const hpFactor = target.hp <= 1 ? 0.85 : 1 + Math.min(target.hp, 4) * 0.15;
					return att * hpFactor;
				})
				.forResult();
			if (!tgtRes?.bool || !tgtRes.targets?.length) return;
			const target = tgtRes.targets[0];
			await target.addSkills(chosen);
			player.storage.xu_fenglin_granted = {
				targetId: target.playerid,
				skill: chosen,
				ownedByFenglin: true,
			};
			player.syncStorage("xu_fenglin_granted");
			player.markSkill("xu_fenglin");
			player.markSkill("xu_feili");
			game.log(player, "发动了", "#g〖凤临〗", "，令", target, "获得了", "#g〖" + get.translation(chosen) + "〗");
		},
		trigger: {
			player: "dying",
		},
		async content(event, trigger, player) {
			const helper = get.info("xu_feili");
			const culprit = helper.getCulpritFromDying(trigger);
			player.storage.xu_feili_lastCulprit = culprit ? culprit.playerid : null;
			player.syncStorage("xu_feili_lastCulprit");

			// 随机发动一个未发动过的“当你死亡时”的技能（用纯对象模拟 die 事件，避免未设 content 的 GameEvent 被引擎调度）
			const mockDie = {
				name: "die",
				player,
				source: culprit || undefined,
				reason: trigger.reason,
				excludeMark: [],
				triggername: "die",
				forceDie: true,
				getParent(name, ...args) {
					if (!name) return trigger || null;
					if (name === "die") return mockDie;
					return trigger?.getParent?.(name, ...args) || null;
				},
			};

			const allCandidates = helper.getDieSkillCandidates(player, mockDie);
			if (allCandidates.length) {
				if (!Array.isArray(player.storage.xu_feili_usedDieSkills)) {
					player.storage.xu_feili_usedDieSkills = [];
				}
				let unused = allCandidates.filter(item => !player.storage.xu_feili_usedDieSkills.includes(item.skill));
				if (!unused.length) {
					player.storage.xu_feili_usedDieSkills = [];
					unused = allCandidates;
					game.log(player, "的", "#g〖废立〗", "已遍历所有可执行死亡技，重置技能池");
				}
				const chosenItem = helper.pickRandom(unused, 1, event, "xu_feili_die")[0];
				if (chosenItem) {
					player.storage.xu_feili_usedDieSkills.add(chosenItem.skill);
					player.syncStorage("xu_feili_usedDieSkills");
					player.markSkill("xu_feili");
					await helper.executeDieSkill(player, chosenItem, mockDie);
				}
			}

			// 开启本次濒死结算期间其他角色可将♣牌当作【桃】对羊献容使用
			player.storage.xu_feili_clubPeachActive = true;
			player.syncStorage("xu_feili_clubPeachActive");
		},
		ai: {
			threaten: 1.5,
			effect: {
				target_use(card, player, target, current) {
					if (!target || !player || player === target) return;
					if (get.name(card) !== "tao") return;
					if (target.hp > 0 || !target.storage?.xu_feili_clubPeachActive) return;
					if (get.attitude(player, target) <= 0) return;
					if (current > 0) return;
					// 原生 tao.ai.result.target_use 只统计真【桃】，此处补计 ♣ 牌（含装备区，去重）
					const countSaves = p => {
						const seen = new Set();
						for (const c of p.getCards("hs")) {
							if (get.name(c) === "tao" && lib.filter.cardEnabled(c, target, "forceEnable")) seen.add(c);
						}
						for (const c of p.getCards("hes")) {
							if (get.suit(c, p) === "club") seen.add(c);
						}
						return seen.size;
					};
					if (countSaves(player) + target.hp > 0) return [0, 2];
					const teamSaves = game.countPlayer(cur => {
						if (cur === target) return 0;
						if (get.attitude(cur, target) > 0) return countSaves(cur);
						return 0;
					});
					if (teamSaves + target.hp > 0) return [0, 2];
				},
			},
		},
	},
	xu_feili_after: {
		forced: true,
		popup: false,
		forceDie: true,
		trigger: {
			player: "dyingAfter",
		},
		async content(event, trigger, player) {
			player.storage.xu_feili_clubPeachActive = false;
			player.syncStorage("xu_feili_clubPeachActive");
			if (!player.isAlive() || player.hp <= 0) return;

			const helper = get.info("xu_feili");
			const nextCount = (player.storage.xu_feili_dyingOutCount || 0) + 1;
			player.storage.xu_feili_dyingOutCount = nextCount;
			player.syncStorage("xu_feili_dyingOutCount");
			player.markSkill("xu_feili");

			if (nextCount % 2 === 1) {
				game.log(player, "第", nextCount, "次脱离濒死状态，获得", "#g〖凤牢〗");
				if (player.hasSkill("xu_fenglin", null, null, false)) {
					await player.removeSkills("xu_fenglin");
				}
				if (player.hasSkill("xu_fenglao", null, null, false)) {
					await player.removeSkills("xu_fenglao");
				}
				player._xu_skip_fenglao_init = true;
				await player.addSkills("xu_fenglao");
				delete player._xu_skip_fenglao_init;
				await helper.activateFenglao(player, event);
			} else {
				game.log(player, "第", nextCount, "次脱离濒死状态，获得", "#g〖凤临〗");
				if (player.hasSkill("xu_fenglao", null, null, false)) {
					await player.removeSkills("xu_fenglao");
				}
				if (player.hasSkill("xu_fenglin", null, null, false)) {
					await player.removeSkills("xu_fenglin");
				}
				player._xu_skip_fenglin_init = true;
				await player.addSkills("xu_fenglin");
				delete player._xu_skip_fenglin_init;
				await helper.activateFenglin(player, event);
			}
		},
	},
	xu_feili_healer_track: {
		forced: true,
		popup: false,
		silent: true,
		trigger: {
			player: "recoverAfter",
		},
		filter(event) {
			return Boolean(event.source && get.itemtype(event.source) === "player");
		},
		async content(event, trigger, player) {
			if (!Array.isArray(player.storage.xu_fenglin_healers)) {
				player.storage.xu_fenglin_healers = [];
			}
			const id = trigger.source.playerid;
			if (id && !player.storage.xu_fenglin_healers.includes(id)) {
				player.storage.xu_fenglin_healers.push(id);
				player.syncStorage("xu_fenglin_healers");
				player.markSkill("xu_feili");
			}
		},
	},
	xu_feili_give: {
		audio: "xu_feili",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			if (!get.info("xu_feili").isUniqueMaxHandcard(player)) return false;
			return game.hasPlayer(cur => cur !== player && cur.hasSkill("xu_feili") && cur.hp > 0);
		},
		filterTarget(card, player, target) {
			return target !== player && target.hasSkill("xu_feili") && target.hp > 0;
		},
		async content(event, trigger, player) {
			const target = event.target;
			target.storage.xu_feili_lastCulprit = player.playerid;
			target.syncStorage("xu_feili_lastCulprit");
			// 调整体力值为0，不视为受到伤害或失去体力，保留护甲
			game.broadcastAll(t => {
				t.hp = 0;
				t.update();
			}, target);
			game.log(player, "发动了", "#g〖废立〗", "，将", target, "的体力值调整为0");
			await target.dying({ source: player, name: "xu_feili_give" });
		},
		ai: {
			order: 8.5,
			result: {
				target(player, target) {
					const att = get.attitude(player, target);
					if (att > 0) {
						const clubCards = player.getCards("hes", c => get.suit(c, player) === "club");
						if (!clubCards.length) return -10;
						const handClubs = clubCards.filter(c => get.position(c) === "h").length;
						const nextOut = (target.storage.xu_feili_dyingOutCount || 0) + 1;
						// 偶数次脱离濒死获得〖凤临〗并移除〖凤牢〗，收益最高
						if (nextOut % 2 === 0) {
							return 6 + Math.min(clubCards.length, 3);
						}
						// 奇数次脱离濒死触发随机死亡技并获得〖凤牢〗（由队友选卖血技）
						if (handClubs >= 1 || clubCards.length >= 2) {
							return 3.5 + Math.min(clubCards.length - 1, 2) * 0.8;
						}
						return 2.5;
					}
					if (att === 0) return 0;
					let base = -Math.max(2, target.hp * 2);
					// 若目标阵营持有较多【桃】或♣牌，且其体力较低，慎防白送死亡技+〖凤牢〗/〖凤临〗
					const allySaves = game.countPlayer(cur => {
						if (cur === target || get.attitude(cur, target) <= 0) return 0;
						const seen = new Set();
						for (const c of cur.getCards("hs")) {
							if (get.name(c) === "tao") seen.add(c);
						}
						for (const c of cur.getCards("hes")) {
							if (get.suit(c, cur) === "club") seen.add(c);
						}
						return seen.size;
					});
					if (target.hp <= 2 && allySaves >= 2) base *= 0.55;
					if (!target.hasSkill("xu_fenglao")) base *= 1.15;
					return base;
				},
			},
		},
	},
	xu_feili_club_tao: {
		audio: "xu_feili",
		enable: "chooseToUse",
		position: "hes",
		complexCard: true,
		filter(event, player) {
			if (event.type !== "dying" || !event.dying) return false;
			const dying = event.dying;
			if (dying === player || !dying.hasSkill("xu_feili")) return false;
			if (!dying.storage?.xu_feili_clubPeachActive) return false;
			return player.hasCard(card => get.suit(card, player) === "club", "hes");
		},
		filterCard(card, player) {
			return get.suit(card, player) === "club";
		},
		selectCard() {
			const evt = _status.event;
			const dying = evt?.dying || evt?.getParent?.("chooseToUse")?.dying;
			if (!dying) return 1;
			const maxNeed = Math.max(1, dying.maxHp - dying.hp);
			return [1, maxNeed];
		},
		viewAs: { name: "tao" },
		viewAsFilter(player) {
			const event = _status.event;
			if (!event || event.type !== "dying" || !event.dying) return false;
			const dying = event.dying;
			if (dying === player || !dying.hasSkill("xu_feili")) return false;
			if (!dying.storage?.xu_feili_clubPeachActive) return false;
			return player.hasCard(card => get.suit(card, player) === "club", "hes");
		},
		async precontent(event, trigger, player) {
			const res = event.result;
			if (!res || !Array.isArray(res.cards) || res.cards.length <= 1) return;
			const extraCards = res.cards.slice(1);
			res.cards = [res.cards[0]];
			if (res.card && Array.isArray(res.card.cards)) {
				res.card.cards = [res.cards[0]];
			}
			res._apply_args = Object.assign(res._apply_args || {}, {
				_xu_feili_extraClubCards: extraCards,
			});
		},
		prompt: "你可以将任意张♣牌当作等量张【桃】对濒死的羊献容使用",
		check(card) {
			const me = get.player();
			const evt = _status.event;
			const dying = evt?.dying || evt?.getParent?.("chooseToUse")?.dying;
			if (!dying || get.attitude(me, dying) <= 0) return 0;
			const selected = ui.selected.cards?.length || 0;
			const needToSurvive = Math.max(1, 1 - dying.hp);
			const val = get.value(card, me);
			const posPenalty = get.position(card) === "e" ? 1.5 : 0;
			// 尚未达到脱离濒死所需张数时，优先保底救活
			if (selected < needToSurvive) {
				return 15 - val - posPenalty;
			}
			// 已满足脱离濒死张数后，若目标仍未满血，可顺手将低价值手牌♣一并转化为【桃】多回血
			if (dying.hp + selected >= dying.maxHp) return 0;
			if (get.position(card) === "e") return 0;
			const threshold = me.countCards("h") > me.maxHp ? 7.5 : 6;
			return threshold - val;
		},
		ai: {
			save: true,
			skillTagFilter(player, tag, arg) {
				if (tag !== "save") return false;
				const dying = arg;
				if (!dying || dying === player || !dying.hasSkill?.("xu_feili")) return false;
				if (!dying.storage?.xu_feili_clubPeachActive) return false;
				return player.hasCard(card => get.suit(card, player) === "club", "hes");
			},
			basic: {
				order: 5,
			},
			result: {
				target() {
					return 2;
				},
			},
		},
	},
	xu_feili_club_tao_extra: {
		forced: true,
		popup: false,
		silent: true,
		forceDie: true,
		trigger: {
			global: "useCardAfter",
		},
		filter(event, player) {
			return (
				Array.isArray(event._xu_feili_extraClubCards) &&
				event._xu_feili_extraClubCards.length > 0 &&
				Array.isArray(event.targets) &&
				event.targets.includes(player)
			);
		},
		async content(event, trigger, player) {
			const extraCards = trigger._xu_feili_extraClubCards.slice();
			delete trigger._xu_feili_extraClubCards;
			const user = trigger.player;
			if (!user || !user.isIn()) return;
			for (const card of extraCards) {
				if (!player.isIn() || !player.isDamaged()) break;
				if (!user.isIn()) break;
				if (!user.getCards("hes").includes(card)) continue;
				if (get.suit(card, user) !== "club") continue;
				const vcard = { name: "tao", isCard: true };
				if (!lib.filter.cardEnabled(vcard, user, "forceEnable")) break;
				await user.useCard(vcard, [card], player, false);
			}
		},
	},
	xu_fenglao: {
		audio: "ext:虚界/audio:3",
		locked: true,
		group: ["xu_fenglao_damage"],
		mark: true,
		marktext: "牢",
		intro: {
			name: "凤牢",
			content(storage, player) {
				const helper = get.info("xu_feili");
				const culprit = helper.resolvePlayer(player.storage.xu_fenglao_culprit);
				const parts = [];
				if (culprit && culprit.isIn()) {
					parts.push(`来源角色：${get.translation(culprit)}（每回合开始时受其1点伤害）`);
				} else {
					parts.push("来源角色：无或已阵亡（回合开始伤害已停止）");
				}
				const granted = player.storage.xu_fenglao_granted;
				if (granted) {
					parts.push(`获得技能：【${get.translation(granted)}】`);
				}
				return parts.join("<br>");
			},
		},
		init(player) {
			if (player.name === "xu_yangxianrong" || player.name1 === "xu_yangxianrong" || player.name2 === "xu_yangxianrong") {
				player.changeSkin({ characterName: "xu_yangxianrong" }, "xu_yangxianrong_2");
			}
			if (player._xu_skip_fenglao_init) return;
			const next = game.createEvent("xu_fenglao_init", false);
			next.player = player;
			next.setContent(async event => {
				await get.info("xu_feili").activateFenglao(event.player, event);
			});
		},
		onremove(player) {
			if (player.name === "xu_yangxianrong" || player.name1 === "xu_yangxianrong" || player.name2 === "xu_yangxianrong") {
				player.changeSkin({ characterName: "xu_yangxianrong" }, "xu_yangxianrong_1");
			}
			const granted = player.storage.xu_fenglao_granted;
			if (granted && player.hasSkill(granted, null, null, false)) {
				player.removeSkill(granted);
			}
			delete player.storage.xu_fenglao_granted;
			delete player.storage.xu_fenglao_culprit;
			player.syncStorage("xu_fenglao_granted");
			player.syncStorage("xu_fenglao_culprit");
			player.unmarkSkill("xu_fenglao");
		},
		mod: {
			playerEnabled(card, player, target) {
				if (target !== player) return false;
				const info = get.info(card);
				if (info && info.selectTarget === -1 && info.type === "trick" && !info.notarget) {
					return true;
				}
			},
		},
	},
	xu_fenglao_damage: {
		audio: "xu_fenglao",
		locked: true,
		forced: true,
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			const culprit = get.info("xu_feili").resolvePlayer(player.storage.xu_fenglao_culprit);
			return Boolean(culprit && culprit.isIn());
		},
		async content(event, trigger, player) {
			const culprit = get.info("xu_feili").resolvePlayer(player.storage.xu_fenglao_culprit);
			if (!culprit || !culprit.isIn()) return;
			await player.damage(1, culprit);
		},
	},
	xu_fenglin: {
		audio: "ext:虚界/audio:3",
		mark: true,
		marktext: "临",
		intro: {
			name: "凤临",
			content(storage, player) {
				const helper = get.info("xu_feili");
				const granted = player.storage.xu_fenglin_granted;
				if (granted?.targetId && granted?.skill) {
					const tgt = helper.resolvePlayer(granted.targetId);
					if (tgt) {
						return `已赋予：${get.translation(tgt)}－【${get.translation(granted.skill)}】`;
					}
				}
				return "当前无已赋予的技能";
			},
		},
		init(player) {
			if (player._xu_skip_fenglin_init) return;
			const next = game.createEvent("xu_fenglin_init", false);
			next.player = player;
			next.setContent(async event => {
				await get.info("xu_feili").activateFenglin(event.player, event);
			});
		},
		onremove(player) {
			// 注意：失去〖凤临〗时，已赋予他人的技能不会失去，仅在下次获得〖凤临〗时移除
			player.unmarkSkill("xu_fenglin");
		},
	},
};
