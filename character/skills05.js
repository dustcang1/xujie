import { lib, game, ui, get, ai, _status } from "../../../noname.js";
export default {
	// 王弼 - 南德
	xu_zhuben: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		init: function (player, skill) {
			if (!player.storage[skill]) {
				player.storage[skill] = { next: 0, waiting: false, recordedCards: [], deletedCount: 0, extraUsable: 0 };
			}
		},
		filter: function (event, player) {
			if (event.type === "wuxie") return false;
			const storage = player.storage.xu_zhuben;
			const next = storage.next;
			if (storage.branches && storage.branches.length === 0) return false;
			let targetCard = "";
			if (next === 0) targetCard = "kaihua";
			else if (next === 1) targetCard = "wuzhong";
			else targetCard = "dz_mantianguohai";
			const virtual = { name: targetCard, isCard: true };
			return event.filterCard(virtual, player, event);
		},
		usable: function (skill, player) {
			const storage = player.storage.xu_zhuben;
			let extra = storage?.extraUsable || 0;
			return 1 + extra;
		},
		mark: true,
		marktext: "注",
		intro: {
			content: function (storage) {
				const next = storage.next;
				let text = "";
				if (next === 0) text = "树上开花";
				else if (next === 1) text = "无中生有";
				else text = "瞒天过海";
				let str = `下次转化：${text}<br>已删除分支数：${storage.deletedCount || 0}`;
				if (storage.extraUsable) str += `<br>额外可用次数：+${storage.extraUsable}`;
				if (storage.branches && storage.branches.length === 0) str += "<br>技能已失效";
				return str;
			},
			markcount: function (storage, player) {
				const extra = storage?.extraUsable || 0;
				return 1 + extra;
			},
		},
		viewAs: function () {
			const storage = get.player().storage.xu_zhuben;
			const next = storage.next;
			let name = "";
			if (next === 0) name = "kaihua";
			else if (next === 1) name = "wuzhong";
			else name = "dz_mantianguohai";
			return { name: name, isCard: true };
		},
		viewAsFilter: function (player) {
			return player.countCards("h") > 0;
		},
		filterCard: function (card, player) {
			return true;
		},
		prompt: function () {
			const player = get.player();
			const storage = player.storage.xu_zhuben;
			const next = storage.next;
			let text = "";
			if (next === 0) text = "树上开花";
			else if (next === 1) text = "无中生有";
			else text = "瞒天过海";
			return `将一张牌当作【${text}】使用或打出`;
		},
		onuse: function (result, player) {
			const storage = player.storage.xu_zhuben;
			const currentBranch = storage.next;

			if (!storage.branches) {
				storage.branches = [0, 1, 2];
			}
			if (storage.deletedCount === undefined) storage.deletedCount = 0;
			if (storage.extraUsable === undefined) storage.extraUsable = 0;

			storage.waiting = true;
			storage.currentBranch = currentBranch;
			storage.currentCardName = currentBranch === 0 ? "kaihua" : currentBranch === 1 ? "wuzhong" : "dz_mantianguohai";
			storage.currentCardId = result.card.cardid;

			let nextBranch = (storage.next + 1) % 3;
			while (!storage.branches.includes(nextBranch) && storage.branches.length > 0) {
				nextBranch = (nextBranch + 1) % 3;
			}
			storage.next = nextBranch;

			player.addTempSkill("xu_zhuben_use_listener", { player: "phaseEnd" });

			game.broadcastAll(
				function (player2, storage2) {
					player2.storage.xu_zhuben = storage2;
				},
				player,
				storage
			);
		},
		subSkill: {
			use_listener: {
				trigger: { player: "useCardAfter" },
				forced: true,
				popup: false,
				filter: function (event, player) {
					const storage = player.storage.xu_zhuben;
					if (!storage || !storage.waiting) return false;
					const card = event.card;
					if (!card) return false;
					return card.cardid === storage.currentCardId;
				},
				async content(event, trigger, player) {
					const storage = player.storage.xu_zhuben;
					if (!storage || !storage.waiting) return;

					const allGainEvents = player.getHistory("gain");
					const newGainedCards = [];
					const recordedCardIds = new Set(storage.recordedCards || []);

					for (let evt of allGainEvents) {
						let parent = evt.getParent();
						while (parent) {
							if (parent.card && parent.card.cardid === storage.currentCardId) {
								if (evt.cards && evt.cards.length) {
									for (let card of evt.cards) {
										if (!recordedCardIds.has(card.cardid)) {
											newGainedCards.push(card);
											recordedCardIds.add(card.cardid);
										}
									}
								}
								break;
							}
							parent = parent.parent;
						}
					}

					storage.recordedCards = Array.from(recordedCardIds);

					const usableCards = newGainedCards.filter(card => {
						return card && card.parentNode && (card.parentNode === player.node.handcards1 || card.parentNode === player.node.handcards2) && player.hasUseTarget(card);
					});

					let usedAny = false;

					if (usableCards.length) {
						const toUse = [...usableCards];
						while (toUse.length && player.isIn()) {
							const buttonResult = await player
								.chooseButton(["注本：是否使用其中的一张牌？", toUse])
								.set("filterButton", button => _status.event.player.hasUseTarget(button.link))
								.set("ai", button => _status.event.player.getUseValue(button.link))
								.forResult();
							if (buttonResult.bool) {
								const card = buttonResult.links[0];
								toUse.remove(card);
								player.$gain2(card, false);
								await game.delayx();
								await player.chooseUseTarget(true, card, false);
								usedAny = true;
							} else {
								break;
							}
						}
					}

					if (!usedAny) {
						const currentBranch = storage.currentBranch;
						const branchIndex = storage.branches.indexOf(currentBranch);
						if (branchIndex !== -1) {
							storage.branches.splice(branchIndex, 1);
							storage.deletedCount++;
							await player.draw(storage.deletedCount);
							storage.extraUsable += 2;
							game.log(player, `#g【注本】`, `未使用获得的牌，删除了分支${currentBranch === 0 ? "【树上开花】" : currentBranch === 1 ? "【无中生有】" : "【瞒天过海】"}，摸${storage.deletedCount}张牌，本回合额外可用次数+2`);
						}

						if (storage.branches.length === 0) {
							game.log(player, "#g【注本】", `所有分支已删除，技能失效`);
						}
					}

					storage.waiting = false;
					delete storage.currentBranch;
					delete storage.currentCardName;
					delete storage.currentCardId;

					game.broadcastAll(
						function (player2, storage2) {
							player2.storage.xu_zhuben = storage2;
						},
						player,
						storage
					);

					player.removeSkill("xu_zhuben_use_listener");
				},
				sub: true,
				sourceSkill: "xu_zhuben",
			},
			reset: {
				trigger: { player: "phaseEnd" },
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const storage = player.storage.xu_zhuben;
					if (storage) {
						storage.branches = [0, 1, 2];
						storage.deletedCount = 0;
						storage.extraUsable = 0;
						storage.recordedCards = [];
						game.log(player, "#g【注本】", `回合结束，已重置所有分支`);
						game.broadcastAll(
							function (player2, storage2) {
								player2.storage.xu_zhuben = storage2;
							},
							player,
							storage
						);
						player.updateMarks();
					}
				},
				sub: true,
				sourceSkill: "xu_zhuben",
			},
		},
		group: "xu_zhuben_reset",
		ai: {
			order: 7,
			result: { player: 1 },
		},
		_priority: 0,
	},

	// 吕蒙 - 此路不通
	xu_zhilin: {
		audio: "ext:虚界/audio:2",
		init: function (player, skill) {
			if (!player.storage[skill]) {
				player.storage[skill] = {
					selected: null,
					shaBonus: 0,
					handBonus: 0,
				};
			}
		},
		locked: true,
		trigger: { player: "phaseZhunbeiBegin" },
		filter: function (event, player) {
			const storage = player.storage.xu_zhilin;
			return !storage.selected;
		},
		async cost(event, trigger, player) {
			const X = Math.max(1, Math.abs(player.countCards("h") - player.hp));
			const canDiscardTwo = player.countDiscardableCards(player, "he") >= 2;
			const controls = canDiscardTwo ? ["选项一", "选项二"] : ["选项一"];
			const choiceList = canDiscardTwo
				? [
						`摸两张牌并失去一点体力，本局使用【杀】次数+${X}，若两张牌类型相同可移动场上一张牌`,
						`弃置两张牌并回复一点体力，本局手牌上限+${X}，若两张牌花色相同可视为使用其中一张`,
				  ]
				: [`摸两张牌并失去一点体力，本局使用【杀】次数+${X}，若两张牌类型相同可移动场上一张牌`];
			const ctrlRes = await player
				.chooseControl(controls)
				.set("choiceList", choiceList)
				.set("prompt", `###${get.prompt("xu_zhilin")}###请选择一项`)
				.set("ai", () => {
					const ev = get.event();
					return ev.controls.includes("选项二") && ev.player.hp <= 2 ? "选项二" : "选项一";
				})
				.forResult();
			const control = ctrlRes?.control;
			if (!control) {
				event.result = false;
				return;
			}
			const selected = control === "选项一" ? "option1" : "option2";
			event.result = { bool: true, cost_data: { selected, X } };
		},
		async content(event, trigger, player) {
			const storage = player.storage.xu_zhilin;
			const { selected, X } = event.cost_data;
			storage.selected = selected;
			storage.currentX = X;

			if (selected === "option1") {
				const drawResult = await player.draw(2).forResult();
				const drawnCards = drawResult.cards || [];
				await player.loseHp();
				storage.shaBonus += X;
				game.log(player, "使用【杀】次数永久+", X);
				if (drawnCards.length === 2 && get.type(drawnCards[0]) === get.type(drawnCards[1])) {
					const moveResult = await player
						.moveCard(false, `###${get.prompt("xu_zhilin")}###移动场上一张牌`)
						.set("logSkill", "xu_zhilin")
						.forResult();
					if (!moveResult?.bool) {
						game.log(player, "取消移动");
					}
				}
			} else if (player.countDiscardableCards(player, "he") >= 2) {
				const discardResult = await player.chooseCard("he", 2, true, lib.filter.cardDiscardable, "请弃置两张牌").forResult();
				if (discardResult.bool) {
					const discarded = discardResult.cards;
					await player.discard(discarded);
					await player.recover();
					storage.handBonus += X;
					game.log(player, "手牌上限永久+", X);
					if (discarded.length === 2 && get.suit(discarded[0]) === get.suit(discarded[1])) {
						const usableDiscarded = discarded.filter(c =>
							player.hasUseTarget({ name: get.name(c), nature: get.nature(c), isCard: true })
						);
						if (usableDiscarded.length) {
							const chooseCard = await player.chooseButton(["选择一张视为使用", [usableDiscarded, "vcard"]], 1).forResult();
							if (chooseCard.bool && chooseCard.links?.length) {
								const card = chooseCard.links[0];
								const virtual = { name: get.name(card), nature: get.nature(card), isCard: true };
								if (player.hasUseTarget(virtual)) {
									await player.chooseUseTarget(virtual, true);
									game.log(player, "视为使用了", get.translation(card));
								}
							}
						}
					}
				}
			}
			game.log(player, "选择了", "#g【志鳞】", "的", selected === "option1" ? "选项一" : "选项二");
		},
		group: "xu_zhilin_end",
		subSkill: {
			end: {
				trigger: { player: "phaseJieshuBegin" },
				filter: function (event, player) {
					const storage = player.storage.xu_zhilin;
					return storage && storage.selected;
				},
				popup: false,
				forced: true,
				charlotte: true,
				async content(event, trigger, player) {
					const storage = player.storage.xu_zhilin;
					const selected = storage.selected;
					const X = storage.currentX;
					if (selected === "option1") {
						if (player.countDiscardableCards(player, "he") < 2) {
							storage.selected = null;
							return;
						}
						const discardResult = await player.chooseCard("he", 2, true, lib.filter.cardDiscardable, "请弃置两张牌").forResult();
						if (discardResult.bool) {
							const discarded = discardResult.cards;
							await player.discard(discarded);
							await player.recover();
							storage.handBonus += X;
							game.log(player, "手牌上限永久+", X);
							if (discarded.length === 2 && get.suit(discarded[0]) === get.suit(discarded[1])) {
								const usableDiscarded = discarded.filter(c =>
									player.hasUseTarget({ name: get.name(c), nature: get.nature(c), isCard: true })
								);
								if (usableDiscarded.length) {
									const chooseCard = await player.chooseButton(["选择一张视为使用", [usableDiscarded, "vcard"]], 1).forResult();
									if (chooseCard.bool && chooseCard.links?.length) {
										const card = chooseCard.links[0];
										const virtual = { name: get.name(card), nature: get.nature(card), isCard: true };
										if (player.hasUseTarget(virtual)) {
											await player.chooseUseTarget(virtual, true);
											game.log(player, "视为使用了", get.translation(card));
										}
									}
								}
							}
						}
					} else {
						const drawResult = await player.draw(2).forResult();
						const drawnCards = drawResult.cards || [];
						await player.loseHp();
						storage.shaBonus += X;
						game.log(player, "使用【杀】次数永久+", X);
						if (drawnCards.length === 2 && get.type(drawnCards[0]) === get.type(drawnCards[1])) {
							const moveResult = await player
								.moveCard(false, `###${get.prompt("xu_zhilin")}###移动场上一张牌`)
								.set("logSkill", "xu_zhilin")
								.forResult();
							if (!moveResult?.bool) {
								game.log(player, "取消移动");
							}
						}
					}
					delete storage.selected;
					delete storage.currentX;
					player.updateMarks("xu_zhilin");
				},
				sub: true,
				sourceSkill: "xu_zhilin",
			},
			shaBonus: {},
			handBonus: {},
		},
		mod: {
			cardUsable: function (card, player, num) {
				if (card && card.name === "sha") {
					const storage = player.storage.xu_zhilin;
					const bonus = storage ? storage.shaBonus || 0 : 0;
					return num + bonus;
				}
				return num;
			},
			maxHandcard: function (player, num) {
				const storage = player.storage.xu_zhilin;
				const bonus = storage ? storage.handBonus || 0 : 0;
				return num + bonus;
			},
		},
		mark: true,
		marktext: "鳞",
		intro: {
			content: function (storage, player) {
				const shaBonus = player.storage.xu_zhilin?.shaBonus || 0;
				const handBonus = player.storage.xu_zhilin?.handBonus || 0;
				return `使用【杀】次数+${shaBonus}<br>手牌上限+${handBonus}`;
			},
		},
		ai: {
			order: 6,
			result: { player: 1 },
			threathen: 1.2,
		},
		_priority: 0,
	},
	xu_minxue: {
		audio: "ext:虚界/audio:2",
		skillAnimation: true,
		animationColor: "wood",
		trigger: { player: "phaseZhunbeiBegin" },
		forced: true,
		juexingji: true,
		derivation: ["xu_tanhu"],
		filter: function (event, player) {
			return !player.storage.xu_minxue && player.countCards("h") - player.hp >= 3;
		},
		init: function (player) {
			player.storage.xu_minxue = false;
		},
		async content(event, trigger, player) {
			player.storage.xu_minxue = true;
			player.awakenSkill(event.name);
			await player.loseMaxHp(1);
			await player.chooseDrawRecover(2, 1, "敏学：摸两张牌或回复1点体力", true);
			await player.addSkill("xu_tanhu");

			player.when({ player: "phaseEnd" }).then(async () => {
				player.insertPhase("xu_minxue");
				game.log(player, "执行了一个额外回合");
			});
		},
		ai: {
			threathen: 1.3,
		},
		_priority: 0,
	},
	xu_tanhu: {
		audio: "ext:虚界/audio:2",
		usable: 1,
		enable: "phaseUse",
		filter: function (event, player) {
			return game.hasPlayer(target => target !== player && target.countCards("he") > 0);
		},
		selectTarget: 1,
		filterTarget: function (card, player, target) {
			return target !== player && target.countCards("he") > 0;
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (!target) return;

			const handcards = target.getCards("he");
			if (!handcards.length) {
				game.log(target, "没有手牌，无法探虎");
				return;
			}
			// await player.showCards(handcards, get.translation(player) + "观看了" + get.translation(target) + "的手牌");

			const chooseResult = await player
				.chooseButton(["选择一张牌", [handcards, "vcard"]], 1)
				.set("ai", button => _status.event.player.getUseValue(button.link))
				.forResult();
			if (!chooseResult.bool) return;
			const selectedCard = chooseResult.links[0];

			const cardx = {
				name: get.name(selectedCard, get.owner(selectedCard)),
				nature: get.nature(selectedCard, get.owner(selectedCard)),
				cards: [selectedCard],
			};
			const canUse = player.hasUseTarget(cardx, null, false);

			let control;
			if (!canUse) {
				control = "置于牌堆顶";
			} else {
				const operationResult = await player
					.chooseControl(["使用这张牌", "置于牌堆顶"])
					.set("prompt", "请选择操作")
					.set("forced", true)
					.set("selectedCard", selectedCard)
					.set("ai", () => {
						const useValue = _status.event.player.getUseValue(_status.event.selectedCard);
						return useValue > 0 ? "使用这张牌" : "置于牌堆顶";
					})
					.forResult();
				control = operationResult.control;
			}

			if (control === "使用这张牌") {
				const card = selectedCard;
				const cardxInner = {
					name: get.name(card, get.owner(card)),
					nature: get.nature(card, get.owner(card)),
					cards: [card],
				};
				const next = player.chooseUseTarget(cardxInner, [card], true, false);
				if (card.name === cardxInner.name && get.is.sameNature(card, cardxInner, true)) {
					next.viewAs = false;
				}
				await next;
			} else if (control === "置于牌堆顶") {
				await target.lose(selectedCard, ui.cardPile, "insert");
				game.log(player, "将", `#y${get.translation(selectedCard)}`, "置于牌堆顶");
			}
		},
		group: "xu_tanhu_fanji",
		subSkill: {
			fanji: {
				trigger: { target: "useCardToTarget" },
				filter: function (event, player) {
					if (event.player === player) return false;
					if (event.target !== player) return false;
					const card = event.card;
					if (!card) return false;
					if (!get.tag(card, "damage")) return false;
					return player.countCards("he", card => get.type(card) !== "equip") > 0 && event.player.countCards("h");
				},
				async cost(event, trigger, player) {
					const result = await player
						.chooseToDiscard("he", `${get.translation(trigger.player)}对你使用了伤害牌，是否弃置一张非装备牌对其发动【探虎】？`)
						.set("filterCard", card => get.type(card) !== "equip")
						.set("ai", card => 4.5 - get.value(card))
						.forResult();
					if (!result.bool) {
						event.result = false;
						return;
					}
					event.result = { bool: true, cost_data: result.cards };
				},
				async content(event, trigger, player) {
					const target = trigger.player;
					const handcards = target.getCards("h");
					if (!handcards.length) {
						game.log(target, "没有手牌，无法探虎");
						return;
					}
					// await player.showCards(handcards, get.translation(player) + "观看了" + get.translation(target) + "的手牌");

					const chooseResult = await player
						.chooseButton(["选择一张牌", [handcards, "vcard"]], 1)
						.set("ai", button => _status.event.player.getUseValue(button.link))
						.forResult();
					if (!chooseResult.bool) return;
					const selectedCard = chooseResult.links[0];

					const cardx = {
						name: get.name(selectedCard, get.owner(selectedCard)),
						nature: get.nature(selectedCard, get.owner(selectedCard)),
						cards: [selectedCard],
					};
					const canUse = player.hasUseTarget(cardx, null, false);

					let control;
					if (!canUse) {
						control = "置于牌堆顶";
					} else {
						const operationResult = await player
							.chooseControl(["使用这张牌", "置于牌堆顶"])
							.set("prompt", "请选择操作")
							.set("forced", true)
							.set("selectedCard", selectedCard)
							.set("ai", () => {
								const useValue = _status.event.player.getUseValue(_status.event.selectedCard);
								return useValue > 0 ? "使用这张牌" : "置于牌堆顶";
							})
							.forResult();
						control = operationResult.control;
					}

					if (control === "使用这张牌") {
						const card = selectedCard;
						const cardxInner = {
							name: get.name(card, get.owner(card)),
							nature: get.nature(card, get.owner(card)),
							cards: [card],
						};
						const next = player.chooseUseTarget(cardxInner, [card], true, false);
						if (card.name === cardxInner.name && get.is.sameNature(card, cardxInner, true)) {
							next.viewAs = false;
						}
						await next;
					} else if (control === "置于牌堆顶") {
						await target.lose(selectedCard, ui.cardPile, "insert");
						game.log(player, "将", `#y${get.translation(selectedCard)}`, "置于牌堆顶");
					}
				},
				sub: true,
				sourceSkill: "xu_tanhu",
			},
		},
		ai: {
			order: 7,
			result: { player: 1 },
			threathen: 1.3,
		},
		_priority: 0,
	},

	// 刘辩 - Kim御马
	xu_weixi: {
		audio: "ext:虚界/audio:2",
		trigger: { player: "phaseZhunbeiBegin" },
		filter(event, player) {
			return game.hasPlayer(p => p.countCards("h") > 0);
		},
		async cost(event, trigger, player) {
			const candidates = game.players.filter(p => p.countCards("h") > 0);
			const targetResult = await player
				.chooseTarget("选择要展示手牌的角色", [1, candidates.length], true, (card, p, target) => candidates.includes(target))
				.set("ai", () => 1)
				.forResult();
			if (!targetResult.bool) {
				event.result = false;
				return;
			}
			event.result = {
				bool: true,
				cost_data: { showRoles: targetResult.targets },
			};
		},
		async content(event, trigger, player) {
			const { showRoles } = event.cost_data;
			const sortedRoles = showRoles.slice().sort((a, b) => a.getSeatNum() - b.getSeatNum());

			const allSelected = []; // { card, owner }

			for (let target of sortedRoles) {
				if (!target.countCards("h")) continue;
				const pickResult = await player
					.choosePlayerCard(target, "h", [1, target.countCards("h")], `选择 ${get.translation(target)} 的任意张手牌`, `展示${get.translation(target)}任意张手牌`)
					.set("ai", () => 1)
					.forResult();
				if (!pickResult.bool || !pickResult.cards || pickResult.cards.length === 0) {
					continue;
				}
				for (let card of pickResult.cards) {
					allSelected.push({ card, owner: target });
				}
			}

			if (allSelected.length === 0) {
				return;
			}

			// 展示所有选中的牌
			const roleNames = sortedRoles.map(r => get.translation(r)).join("、");
			const cardsOnly = allSelected.map(item => item.card);
			await player.showCards(cardsOnly, `${get.translation(player)}对${roleNames}发动了【帷玺】`);

			// 按所有者分组，同时用于日志和后续弃牌
			const groups = new Map(); // owner -> cards[]
			for (let { card, owner } of allSelected) {
				if (!groups.has(owner)) groups.set(owner, []);
				groups.get(owner).push(card);
			}

			// 输出各角色展示的牌
			// for (let [owner, cards] of groups.entries()) {
			// 	game.log(player, "展示了", get.translation(owner), "的", cards.map(c => get.translation(c)).join("、"));
			// }

			// 检查牌名是否重复
			const names = cardsOnly.map(c => get.name(c));
			const uniqueNames = new Set(names);
			let bannedNames = new Set();
			if (uniqueNames.size === names.length) {
				// game.log(player, "展示的牌中有重复牌名");
				for (let [owner, cards] of groups.entries()) {
					const result = await owner.modedDiscard({ cards: cards });
				}
				bannedNames = new Set(allSelected.map(item => get.name(item.card)));
			}

			// 交牌
			const eligibleCards = player.getCards("he").filter(c => !bannedNames.has(get.name(c)));

			const giveTargetResult = await player
				.chooseTarget("是否选择一名其他角色，将所有手牌交给他，或点击“取消”并弃牌", (card, p, target) => target !== p)
				.set("ai", target => get.attitude(_status.event.player, target))
				.set("forced", eligibleCards.length === 0)
				.forResult();

			if (giveTargetResult.bool) {
				const giveTarget = giveTargetResult.targets[0];
				const handcards = player.getCards("h");
				if (handcards.length) {
					await player.give(handcards, giveTarget);
					game.log(player, "将全部手牌交给了", get.translation(giveTarget));
				}
				return; // 交牌后技能结束
			}

			// 弃牌
			if (eligibleCards.length === 0) {
				game.log(player, "没有可弃置的手牌");
				return;
			}
			if (eligibleCards.length < 3) {
				// 不足两张，强制弃置
				const result = await player.modedDiscard({ cards: eligibleCards });
			} else {
				const discardResult = await player
					.chooseToDiscard({
						selectCard: 2,
						position: "he",
						forced: true,
						prompt: "请选择两张牌名与弃置牌不同的牌弃置",
						filterCard: card => !bannedNames.has(get.name(card)),
						ai: card => get.value(card),
					})
					.forResult();
			}
		},
		ai: {
			order: 6,
			result: { player: 1 },
		},
		_priority: 0,
	},
	xu_shayu: {
		audio: "ext:虚界/audio:2",
		trigger: { global: "phaseBegin" },
		filter(event, player) {
			return player.isMinHandcard();
		},
		async cost(event, trigger, player) {
			const { control } = await player
				.chooseControl(["1", "2", "3", "4"], "cancel2")
				.set("prompt", "纱玉：摸一至四张牌")
				.set("ai", () => "4")
				.forResult();
			if (control === "cancel2") {
				event.result = false;
				return;
			}
			event.result = {
				bool: true,
				cost_data: parseInt(control),
			};
		},
		async content(event, trigger, player) {
			const num = event.cost_data;
			await player.draw(num);
			player.storage.xu_shayu_drawCount = num;
			player.when({ global: "phaseEnd" }).then(async () => {
				await lib.skill.xu_shayu.finishPhase(player);
			});
		},
		finishPhase: async function (player) {
			const count = player.storage.xu_shayu_drawCount || 0;
			if (count === 0) return;
			delete player.storage.xu_shayu_drawCount;

			let allWin = true;
			for (let i = 0; i < count; i++) {
				if (!player.isIn() || player.countCards("h") === 0) {
					break;
				}
				const compare = player.chooseToCompare().set("target", "cardPile");
				const result = await compare.forResult();
				if (!result?.bool) {
					allWin = false;
				}
			}

			if (allWin) {
				const others = game.players.filter(p => p !== player);
				if (!player.canMoveCard(null, null, others, [player])) {
					game.log(player, "发动", "#g【纱玉】", "：无可移动的牌");
					return;
				}
				await player
					.moveCard({
						sourceTargets: others,
						aimTargets: [player],
						prompt: "纱玉：将场上的一张牌移动到你的区域",
						logSkill: "xu_shayu",
					})
					.forResult();
			} else {
				await player.loseMaxHp(1);
				game.log(player, "发动", "#g【纱玉】", "：拼点失败，失去一点体力上限");
			}
		},
		ai: {
			order: 5,
			result: { player: 1 },
		},
		_priority: 0,
	},
	xu_hanchu: {
		audio: "ext:虚界/audio:2",
		markimage: "image/card/handcard.png",
		intro: {
			content: function (storage, player) {
				const handLimit = player.storage.xu_hanchu?.handLimit || player.maxHp;
				const maxMaxHp = player.storage.xu_hanchu?.maxMaxHp || player.maxHp;
				return `当前手牌上限：${handLimit}<br>曾最高体力上限：${maxMaxHp}`;
			},
		},
		init: function (player, skill) {
			if (!player.storage[skill]) {
				player.storage[skill] = {
					maxMaxHp: player.maxHp,
					handLimit: player.maxHp,
				};
			}
			player.markSkill(skill);
		},
		onremove: function (player, skill) {
			delete player.storage[skill];
		},
		mod: {
			maxHandcard: function (player, num) {
				const storage = player.storage.xu_hanchu;
				if (storage) return storage.handLimit;
				return num;
			},
		},
		group: ["xu_hanchu_lose", "xu_hanchu_checkEqual", "xu_hanchu_damage"],
		subSkill: {
			lose: {
				trigger: { player: "loseMaxHpBegin" },
				_priority: 100,
				async cost(event, trigger, player) {
					const result = await player
						.chooseBool()
						.set("prompt", get.prompt("xu_hanchu"))
						.set("prompt2", "是否改为失去一点体力？")
						.set("ai", () => (_status.event.player.hp > 1 ? 1 : 0))
						.forResult();
					event.result = result;
				},
				async content(event, trigger, player) {
					trigger.cancel();
					await player.loseHp();
					game.log(player, "发动", "#g【汉楚】", "：将失去体力上限改为失去一点体力");
				},
				sub: true,
				sourceSkill: "xu_hanchu",
			},
			checkEqual: {
				trigger: {
					player: ["gainMaxHpBegin", "loseMaxHpBegin", "changeHp", "gainAfter", "loseAfter"],
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					// 更新曾达到的最高体力上限
					const storage = player.storage.xu_hanchu;
					if (player.maxHp > storage.maxMaxHp) {
						storage.maxMaxHp = player.maxHp;
					}
					// 检查手牌数、体力值、体力上限是否相等
					if (player.countCards("h") === player.hp && player.hp === player.maxHp) {
						player.logSkill("xu_hanchu");
						const choiceResult = await player
							.chooseControl(["调整手牌上限", "手牌上限+1"], "cancel2")
							.set("prompt", "汉楚：三者相等，请选择")
							.set("ai", () => "调整手牌上限")
							.forResult();
						const control = choiceResult.control;
						if (control === "cancel2") return;
						if (control === "手牌上限+1") {
							storage.handLimit += 1;
							game.log(player, "手牌上限+1，当前为", storage.handLimit);
						} else {
							// 调整手牌上限：范围 0 至曾达到过的最高体力上限
							const maxLimit = storage.maxMaxHp;
							const options = [];
							for (let i = 0; i <= maxLimit; i++) {
								options.push([i, i.toString()]);
							}
							const limitResult = await player
								.chooseButton(["选择新的手牌上限", [options, "textbutton"]])
								.set("maxLimit", maxLimit)
								.set("ai", () => _status.event.maxLimit)
								.forResult();
							if (limitResult.bool && limitResult.links && limitResult.links.length) {
								const newLimit = parseInt(limitResult.links[0]);
								storage.handLimit = newLimit;
								game.log(player, "发动", "#g【汉楚】", "：将手牌上限调整为", newLimit);
							}
						}
						player.syncStorage("xu_hanchu");
						player.updateMarks("xu_hanchu");
					}
				},
				sub: true,
				sourceSkill: "xu_hanchu",
			},
			damage: {
				trigger: { player: "damageEnd" },
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const storage = player.storage.xu_hanchu;
					// 受到伤害后，将手牌上限调整为当前体力值
					storage.handLimit = player.hp;
					game.log(player, "发动", "#g【汉楚】", "：手牌上限调整为", "#b", player.hp);
					player.updateMarks("xu_hanchu");
				},
				sub: true,
				sourceSkill: "xu_hanchu",
			},
		},
		ai: {
			threaten: 1.2,
			result: { player: 1 },
		},
		_priority: 0,
	},

	// 管辂 - 南德
	xu_tuiyan: {
		audio: "ext:虚界/audio:2",
		forced: true,
		locked: true,
		zhuanhuanji: function (player, skill) {
			// 使用公共索引
			let idx = player.storage.xu_shared_idx;
			if (idx === undefined) idx = 0;
			let len = player.storage[skill + "_orderList"]?.length || 4;
			idx = (idx + 1) % len;
			player.storage.xu_shared_idx = idx;
			// 同步更新自身索引
			player.storage[skill + "_orderIdx"] = idx;
			// 同步另一个技能的索引
			if (player.storage.xu_mingjie_orderIdx !== undefined) {
				player.storage.xu_mingjie_orderIdx = idx;
			}
			player.updateMarks(skill);
			game.broadcastAll(
				function (p, s) {
					p.$changeZhuanhuanji(s);
				},
				player,
				skill
			);
		},
		init: function (player, skill) {
			if (!player.storage[skill + "_orderList"]) {
				player.storage[skill + "_orderList"] = [1, 2, 3, 4];
				player.storage[skill + "_orderIdx"] = 0;
				player.storage[skill + "_exchangeList"] = [2, 2, 2];
			}
			// 初始化公共索引
			if (player.storage.xu_shared_idx === undefined) {
				player.storage.xu_shared_idx = 0;
			}
		},
		mark: true,
		marktext: "推",
		intro: {
			content: function (storage, player) {
				const orderList = player.storage.xu_tuiyan_orderList;
				const orderIdx = player.storage.xu_tuiyan_orderIdx;
				const exchangeList = player.storage.xu_tuiyan_exchangeList;
				if (!orderList) return "未初始化";
				const orderStr = orderList.map((val, idx) => (idx === orderIdx ? `【${val}】` : val)).join(" → ");
				return `当前指向：${orderList[orderIdx]}<br>顺序列表：${orderStr}<br>交换列表：${exchangeList.join("、")}`;
			},
			markcount: function (storage, player) {
				const orderList = player.storage.xu_tuiyan_orderList;
				const orderIdx = player.storage.xu_tuiyan_orderIdx;
				return orderList ? orderList[orderIdx] : 0;
			},
		},
		trigger: {
			player: ["drawBefore", "discardBefore"],
		},
		filter: function (event, player) {
			if (player._xu_tuiyan_discarding) return false;
			return true;
		},
		async content(event, trigger, player) {
			const skill = "xu_tuiyan";
			let orderList = player.storage[skill + "_orderList"];
			let orderIdx = player.storage[skill + "_orderIdx"];
			let exchangeList = player.storage[skill + "_exchangeList"];
			if (!orderList) {
				orderList = [1, 2, 3, 4];
				orderIdx = 0;
				exchangeList = [2, 2, 2];
				player.storage[skill + "_orderList"] = orderList;
				player.storage[skill + "_orderIdx"] = orderIdx;
				player.storage[skill + "_exchangeList"] = exchangeList;
			}

			const isDraw = trigger.name === "draw";
			let originalNum;
			if (isDraw) {
				originalNum = trigger.num;
			} else {
				originalNum = trigger.cards ? trigger.cards.length : 0;
			}
			let currentVal = orderList[orderIdx];

			if (isDraw) {
				trigger.num = currentVal;
				game.log(player, "#g【推演】", `将摸牌数从 ${originalNum} 改为 ${currentVal}`);
			} else {
				game.log(player, "#g【推演】", `将弃牌数从 ${originalNum} 改为 ${currentVal}`);
				let originalCardsInfo = "";
				if (trigger.cards && trigger.cards.length) {
					originalCardsInfo = `（原本需弃置：${trigger.cards.map(c => get.translation(c)).join("、")}）`;
				}
				const chooser = trigger.discarder || player;
				const target = trigger.player;

				const discardResult = await chooser
					.choosePlayerCard(target, currentVal, true, "hej")
					.set("prompt", `推演：请选择 ${get.translation(target)} 的 ${currentVal} 张牌弃置${trigger.discarder === player ? "<br>" + originalCardsInfo : ""}`)
					.set("ai", card => get.value(card))
					.forResult();
				if (discardResult.bool && discardResult.cards) {
					trigger.cards = discardResult.cards;
				}
			}

			if (originalNum !== currentVal) {
				const choiceItems = exchangeList.map((val, i) => {
					const chineseNum = ["一", "二", "三", "四", "五"][i];
					return {
						text: `第${chineseNum}项（值：${val}）`,
						value: val,
						index: i,
					};
				});
				const ctrlRes = await player
					.chooseControl(choiceItems.map(item => item.text))
					.set("prompt", "推演：请选择一个交换列表的值交换")
					.set("defaultChoice", choiceItems[0].text)
					.set("ai", () => _status.event.defaultChoice)
					.forResult();
				const control = ctrlRes?.control;
				if (control && control !== "cancel2") {
					const selected = choiceItems.find(item => item.text === control);
					if (selected) {
						const targetIdx = selected.index;
						const oldOrderVal = orderList[orderIdx];
						const oldExchangeVal = exchangeList[targetIdx];
						orderList[orderIdx] = oldExchangeVal;
						exchangeList[targetIdx] = oldOrderVal;
						player.storage[skill + "_orderList"] = orderList;
						player.storage[skill + "_exchangeList"] = exchangeList;
						player.syncStorage(skill + "_orderList");
						player.syncStorage(skill + "_exchangeList");
						game.log(player, "#g【推演】", `将当前指向值 ${oldOrderVal} 与交换池中 ${oldExchangeVal} 交换，新顺序列表：${orderList.join(" → ")}，新交换列表：${exchangeList.join("、")}`);
					}
				}
			}

			player.changeZhuanhuanji(skill);
		},
		ai: {
			threathen: 1.2,
			result: { player: 1 },
		},
		_priority: 0,
	},
	xu_mingjie: {
		audio: "ext:虚界/audio:2",
		forced: true,
		locked: true,
		zhuanhuanji: function (player, skill) {
			let idx = player.storage.xu_shared_idx;
			if (idx === undefined) idx = 0;
			let len = player.storage[skill + "_orderList"]?.length || 4;
			idx = (idx + 1) % len;
			player.storage.xu_shared_idx = idx;
			player.storage[skill + "_orderIdx"] = idx;
			if (player.storage.xu_tuiyan_orderIdx !== undefined) {
				player.storage.xu_tuiyan_orderIdx = idx;
			}
			player.updateMarks(skill);
			game.broadcastAll(
				function (p, s) {
					p.$changeZhuanhuanji(s);
				},
				player,
				skill
			);
		},
		init: function (player, skill) {
			if (!player.storage[skill + "_orderList"]) {
				player.storage[skill + "_orderList"] = ["使用", "使用", "使用", "使用"];
				player.storage[skill + "_orderIdx"] = 0;
				player.storage[skill + "_exchangeList"] = ["重铸", "弃置", "打出"];
			}
			if (player.storage.xu_shared_idx === undefined) {
				player.storage.xu_shared_idx = 0;
			}
		},
		mark: true,
		marktext: "戒",
		intro: {
			content: function (storage, player) {
				const orderList = player.storage.xu_mingjie_orderList;
				const orderIdx = player.storage.xu_mingjie_orderIdx;
				const exchangeList = player.storage.xu_mingjie_exchangeList;
				if (!orderList) return "未初始化";
				const orderStr = orderList.map((val, idx) => (idx === orderIdx ? `【${val}】` : val)).join(" → ");
				return `当前指向：${orderList[orderIdx]}<br>顺序列表：${orderStr}<br>交换列表：${exchangeList.join("、")}`;
			},
			markcount: function (storage, player) {
				const orderList = player.storage.xu_mingjie_orderList;
				const orderIdx = player.storage.xu_mingjie_orderIdx;
				if (!orderList) return "?";
				return orderList[orderIdx];
			},
		},
		trigger: { player: "useCardToBefore" },
		filter: function (event, player) {
			return event.getParent().triggeredTargets3.length == event.targets.length;
		},
		async content(event, trigger, player) {
			const skill = "xu_mingjie";
			let orderList = player.storage[skill + "_orderList"];
			let orderIdx = player.storage[skill + "_orderIdx"];
			let exchangeList = player.storage[skill + "_exchangeList"];
			if (!orderList) {
				orderList = ["使用", "使用", "使用", "使用"];
				orderIdx = 0;
				exchangeList = ["重铸", "弃置", "打出"];
				player.storage[skill + "_orderList"] = orderList;
				player.storage[skill + "_orderIdx"] = orderIdx;
				player.storage[skill + "_exchangeList"] = exchangeList;
			}

			const currentAction = orderList[orderIdx];
			const usedCards = trigger.cards;

			if (currentAction === "使用") {
				game.log(player, "#g【命戒】", `本次牌正常使用（当前指向 使用）`);
			} else if (currentAction === "重铸") {
				trigger.cancel();
				await player.recast(usedCards);
				game.log(player, "#g【命戒】", `本次牌改为重铸（当前指向 重铸）`);
			} else if (currentAction === "弃置") {
				trigger.cancel();
				await player.modedDiscard({ cards: usedCards });
				game.log(player, "#g【命戒】", `本次牌改为弃置（当前指向 弃置）`);
			} else if (currentAction === "打出") {
				trigger.cancel();
				await player.respond(usedCards);
				game.log(player, "#g【命戒】", `本次牌改为打出（当前指向 打出）`);
			}

			player.changeZhuanhuanji(skill);
		},
		group: "xu_mingjie_exchange",
		subSkill: {
			exchange: {
				trigger: {
					player: ["useCardBegin", "recastBegin", "discardBegin", "respondBegin"],
				},
				charlotte: true,
				forced: true,
				filter: function (event, player) {
					let action = "";
					if (event.name === "useCard") action = "使用";
					else if (event.name === "recast") action = "重铸";
					else if (event.name === "discard") action = "弃置";
					else if (event.name === "respond") action = "打出";
					else return false;
					const exchangeList = player.storage.xu_mingjie_exchangeList;
					if (!exchangeList) return false;
					return exchangeList.includes(action);
				},
				async content(event, trigger, player) {
					const skill = "xu_mingjie";
					let orderList = player.storage[skill + "_orderList"];
					let orderIdx = player.storage[skill + "_orderIdx"];
					let exchangeList = player.storage[skill + "_exchangeList"];
					if (!orderList || !exchangeList) return;

					const orderStr = orderList
						.map((val, idx) => {
							if (idx === orderIdx) return `【${val}】`;
							return val;
						})
						.join(" → ");

					const promptMsg = `###命戒###\n当前顺序列表：${orderStr}\n请选择一个交换列表的值与当前项（${orderList[orderIdx]}）交换：`;
					const choiceItems = exchangeList.map((val, i) => {
						const chineseNum = ["一", "二", "三", "四", "五"][i];
						return {
							text: `第${chineseNum}项（${val}）`,
							value: val,
							index: i,
						};
					});

					const ctrlRes = await player
						.chooseControl(choiceItems.map(item => item.text))
						.set("prompt", promptMsg)
						.set("defaultChoice", choiceItems[0].text)
						.set("ai", () => _status.event.defaultChoice)
						.forResult();
					const control = ctrlRes?.control;
					if (control && control !== "cancel2") {
						const selected = choiceItems.find(item => item.text === control);
						if (selected) {
							const targetIdx = selected.index;
							const oldOrderVal = orderList[orderIdx];
							const oldExchangeVal = exchangeList[targetIdx];
							orderList[orderIdx] = oldExchangeVal;
							exchangeList[targetIdx] = oldOrderVal;
							player.storage[skill + "_orderList"] = orderList;
							player.storage[skill + "_exchangeList"] = exchangeList;
							player.syncStorage(skill + "_orderList");
							player.syncStorage(skill + "_exchangeList");
							game.log(player, "#g【命戒】", `将当前指向值 ${oldOrderVal} 与交换池中 ${oldExchangeVal} 交换，新顺序列表：${orderList.join(" → ")}，新交换列表：${exchangeList.join("、")}`);
						}
					}
				},
				sub: true,
				sourceSkill: "xu_mingjie",
			},
		},
		ai: {
			threathen: 1.2,
			result: { player: 1 },
		},
		_priority: 0,
	},

	// 张角 - 此路不通
	xu_qihui: {
        audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		filter: function (event, player) {
			return player.countCards("he") > 0;
		},
		position: "he",
		filterCard: true,
		selectCard: [1, Infinity],
		discard: false,
		lose: false,
		delay: false,
		filterTarget: function (card, player, target) {
			return true;
		},
		selectTarget: function () {
			return ui.selected.cards.length;
		},
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			const targets = event.targets;
			const cards = event.cards;
			for (let i = 0; i < targets.length; i++) {
				const target = targets[i];
				const card = cards[i];
				const next = target.addToExpansion(card, player, "giveAuto");
				next.gaintag.add("xu_qihui_hui");
				await next;
				target.markSkill("xu_qihui_hui");
				target.update();
				game.log("#b" + get.translation(player), "将", "#y" + get.translation(card), "作为“启”置于", "#b" + get.translation(target), "的武将牌上");
			}
			await player.draw();
		},
		global: "xu_qihui_hui",
		group: "xu_qihui_dying",
		subSkill: {
			hui: {
				charlotte: true,
				mark: true,
				intro: {
					mark: function (dialog, storage, player) {
						const cards = player.getExpansions("xu_qihui_hui");
						dialog.addAuto(cards);
					},
					markcount: function (storage, player) {
						const cards = player.countExpansions("xu_qihui_hui") || 0;
						return cards;
					},
				},
				onremove: function (player) {
					const cards = player.getExpansions("xu_qihui_hui");
					if (cards.length) {
						player.loseToDiscardpile(cards);
					}
				},
				sub: true,
				skill_id: "xu_qihui_hui",
				sourceSkill: "xu_qihui",
				_priority: 0,
			},
			dying: {
                audio: "xu_qihui",
				trigger: { global: "dyingBegin" },
				forced: true,
				charlotte: true,
				filter: function (event, player) {
					return event.player.getExpansions("xu_qihui_hui").length > 0;
				},
				async content(event, trigger, player) {
					const target = trigger.player;
					const cards = target.getExpansions("xu_qihui_hui");
					const x = cards.length;
					await target.loseToDiscardpile(cards);
					await target.unmarkSkill("xu_qihui_hui");
					game.log("#b" + get.translation(target), "移去了", get.cnNumber(x), "张“启”");
					await target.recoverTo(1);
					await player.draw(x);
					await target.draw(x);
				},
				sub: true,
				skill_id: "xu_qihui_dying",
				sourceSkill: "xu_qihui",
			},
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
	},
	xu_jumin: {
		audio: "ext:虚界/audio:2",
		trigger: { global: "phaseEnd" },
		filter: function (event, player) {
			if (event.player == player) return false;
			if ((player.storage.xu_jumin_count || 0) < 3) return false;
			const current = event.player;
			return game.hasPlayer(function (target) {
				return target != current && (target.hp <= current.hp || target.storage._xu_had_hui);
			});
		},
		async cost(event, trigger, player) {
			const current = trigger.player;
			const result = await player
				.chooseTarget({
					prompt: `聚民：请选择至多三名角色，依次对${get.translation(current)}造成1点雷电伤害`,
					selectTarget: [1, 3],
					filterTarget: function (card, player, target) {
						if (target == current) return false;
						return target.hp <= current.hp || target.storage._xu_had_hui;
					},
					ai: function (target) {
						return -get.attitude(player, target);
					},
				})
				.forResult();
			event.result = result;
		},
		async content(event, trigger, player) {
			const current = trigger.player;
			const chosen = event.targets;
			player.storage.xu_jumin_count -= 3;
			player.markSkill("xu_jumin");
			for (const source of chosen) {
				await current.damage("thunder", source);
			}
		},
		init(player) {
			player.storage.xu_jumin_count = 0;
		},
		mark: true,
		marktext: "民",
		intro: {
			content: function (storage, player) {
				return `移去“启”计数：${player.storage.xu_jumin_count || 0}`;
			},
			markcount: function (storage, player) {
				return player.storage.xu_jumin_count || 0;
			},
		},
		group: "xu_jumin_lose",
		subSkill: {
			lose: {
                audio: "xu_jumin",
				trigger: { global: ["loseBefore", "equipBefore", "addJudgeBefore", "gainBefore", "loseAsyncBefore", "addToExpansionBefore"] },
				forced: true,
				charlotte: true,
				filter: function (event, player) {
					const cards = event.cards || [];
					if (!cards.length) return false;
					for (const card of cards) {
						const pos = get.position(card);
						const hasTag = card.hasGaintag("xu_qihui_hui");
						if (pos === "x" && hasTag) {
							return true;
						}
					}
					return false;
				},
				async content(event, trigger, player) {
					const cards = (trigger.cards || []).filter(card => get.position(card) === "x" && card.hasGaintag("xu_qihui_hui"));
					if (!cards.length) return;
					player.storage.xu_jumin_count = (player.storage.xu_jumin_count || 0) + cards.length;
					player.markSkill("xu_jumin");
					const loser = trigger.player;
					if (loser) {
						loser.storage._xu_had_hui = true;
					}
					game.log("#b" + get.translation(loser || "某角色"), "失去了", get.cnNumber(cards.length) + "张“启”牌", "，", "#g【聚民】", "计数 +" + cards.length);
				},
				sub: true,
				skill_id: "xu_jumin_loseListener",
				sourceSkill: "xu_jumin",
				_priority: 0,
			},
		},
		ai: {
			order: 7,
			result: { player: 1 },
		},
	},

	// ----- 蒋钦（此路不通）-----
	xu_huaiyi: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		filter: function (event, player) {
			return player.countCards("h") > 0 && game.hasPlayer(function (current) {
				return current != player;
			});
		},
		filterTarget: function (card, player, target) {
			return target != player && target.countCards("h") > 0;
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const discardResult = await target.discardPlayerCard(player, "h", true).forResult();
			if (!discardResult.bool || !discardResult.links?.length) return;
			const discardedCard = discardResult.links[0];
			game.log("#b" + get.translation(target), "弃置了", "#b" + get.translation(player), "的", "#y" + get.translation(discardedCard));

			// 展示目标至多两张未明牌的手牌
			const targetHand = target.getCards("h");
			if (!targetHand.length) return;
			const showCount = Math.min(2, targetHand.length);
			const showResult = await player
				.choosePlayerCard(target, "h", showCount, "怀义：选择至多两张手牌展示")
				.set("targetx", target)
				.set("ai", function (card) {
					return get.value(card, _status.event.targetx);
				})
				.forResult();
			if (!showResult.bool || !showResult.cards?.length) return;
			const shownCards = showResult.cards;
			await target.showCards(shownCards);
			game.log("#b" + get.translation(player), "展示了", "#b" + get.translation(target), "的", "#y" + get.translation(shownCards));

			// 选择一张获得
			let chosenCard;
			if (shownCards.length === 1) {
				chosenCard = shownCards[0];
			} else {
				const chooseResult = await player
					.chooseCardButton("怀义：选择一张获得", 1, shownCards)
					.set("ai", function (button) {
						return get.value(button.link, _status.event.player);
					})
					.forResult();
				if (!chooseResult.bool || !chooseResult.links?.length) return;
				chosenCard = chooseResult.links[0];
			}
			await player.gain(chosenCard, target, "give");
			game.log("#b" + get.translation(player), "获得了", "#b" + get.translation(target), "的", "#y" + get.translation(chosenCard));

			if (get.color(discardedCard) !== get.color(chosenCard)) {
				const drawResult = await player
					.chooseBool()
					.set("prompt", "怀义：是否与" + get.translation(target) + "各摸一张牌？")
					.set("ai", function () {
						return true;
					})
					.forResult();
				if (drawResult.bool) {
					await player.draw();
					await target.draw();
					game.log("#b" + get.translation(player), "和", "#b" + get.translation(target), "各摸了一张牌");
				}
			}
		},
		ai: {
			order: 6,
			result: {
				target: function (player, target) {
					return -get.attitude(player, target);
				},
			},
		},
	},
	xu_zhiye: {
		audio: "ext:虚界/audio:2",
		trigger: { player: "phaseZhunbeiBegin" },
		forced: true,
		init: function (player, skill) {
			player.storage[skill] = [0, 1, 2];
		},
		async content(event, trigger, player) {
			const source = player.storage.xu_zhiye;
			const list = source.slice(0);
			player.storage.xu_zhiye_temp = [];

			// 分配摸牌额外值
			if (list.length === 1) {
				player.storage.xu_zhiye_temp.push(list[0]);
			} else {
				const result = await player
					.chooseControl(list)
					.set("prompt", "致业：为摸牌阶段额外摸牌数分配一个数值")
					.set("listx", list.slice())
					.set("ai", () => {
						const arr = _status.event.listx;
						return arr.indexOf(Math.max.apply(Math, arr));
					})
					.forResult();
				const num = list[result.index];
				player.storage.xu_zhiye_temp.push(num);
				list.remove(num);
			}

			// 分配杀额外次数
			if (list.length === 1) {
				player.storage.xu_zhiye_temp.push(list[0]);
			} else {
				const result = await player
					.chooseControl(list)
					.set("prompt", "致业：为使用【杀】的额外次数分配一个数值")
					.set("listx", list.slice())
					.set("ai", () => {
						const arr = _status.event.listx;
						return arr.indexOf(Math.min.apply(Math, arr));
					})
					.forResult();
				const num = list[result.index];
				player.storage.xu_zhiye_temp.push(num);
				list.remove(num);
			}

			// 分配手牌上限额外值
			player.storage.xu_zhiye_temp.push(list[0]);
			player.syncStorage("xu_zhiye_temp");
			game.log("#b" + get.translation(player), "发动了", "#g【致业】");
		},
		group: ["xu_zhiye_draw", "xu_zhiye_assign", "xu_zhiye_end"],
		subSkill: {
			draw: {
				trigger: { player: "phaseDrawBegin1" },
				forced: true,
				charlotte: true,
				popup: false,
				filter: function (event, player) {
					return player.storage.xu_zhiye_temp && player.storage.xu_zhiye_temp[0] > 0;
				},
				async content(event, trigger, player) {
					trigger.num += player.storage.xu_zhiye_temp[0];
					game.log("#b" + get.translation(player), "的摸牌数增加了", "#y" + player.storage.xu_zhiye_temp[0]);
				},
				sub: true,
				sourceSkill: "xu_zhiye",
			},
			assign: {
				charlotte: true,
				onremove: function (player) {
					delete player.storage.xu_zhiye_temp;
				},
				mod: {
					cardUsable: function (card, player, num) {
						if (card.name == "sha" && player.storage.xu_zhiye_temp && player.storage.xu_zhiye_temp[1]) {
							return num + player.storage.xu_zhiye_temp[1];
						}
					},
					maxHandcardFinal: function (player, num) {
						if (player.storage.xu_zhiye_temp && player.storage.xu_zhiye_temp[2]) {
							return num + player.storage.xu_zhiye_temp[2];
						}
					},
				},
				sub: true,
				sourceSkill: "xu_zhiye",
			},
			end: {
				audio: "xu_zhiye",
				trigger: { player: "phaseEnd" },
				forced: true,
				filter: function (event, player) {
					const discarded = get.discarded();
					const suits = discarded.map(card => get.suit(card)).unique();
					return suits.length >= 3;
				},
				async content(event, trigger, player) {
					const arr = player.storage.xu_zhiye;
					const minVal = Math.min.apply(Math, arr);
					const idx = arr.indexOf(minVal);
					arr[idx]++;
					game.log("#b" + get.translation(player), "的", "#g【致业】", "数组更新为", "#y[" + arr.join(", ") + "]");
					player.addTip("xu_zhiye", "致业 [" + arr.join(", ") + "]");
				},
				sub: true,
				sourceSkill: "xu_zhiye",
			},
		},
		ai: {
			notemp: true,
			threaten: 1.5,
		},
	},

	// ----- 皇甫嵩（Kim御马）-----
	xu_qiji: {
		audio: "ext:虚界/audio:2",
		trigger: { player: "phaseZhunbeiBegin" },
		filter: function (event, player) {
			return true;
		},
		async cost(event, trigger, player) {
			const isLinked = player.isLinked();
			const cardName = isLinked ? "火攻" : "过河拆桥";
			const actionName = isLinked ? "重置" : "横置";
			const result = await player
				.chooseBool()
				.set("prompt", get.prompt("xu_qiji"))
				.set("prompt2", "是否" + actionName + "武将牌，视为使用一张【" + get.translation(cardName) + "】？")
				.set("isLinked", isLinked)
				.set("ai", () => {
					const p = _status.event.player;
					if (_status.event.isLinked) {
						return game.hasPlayer(t => get.attitude(p, t) < 0 && p.canUse({ name: "huogong", isCard: true }, t, false));
					} else {
						return game.hasPlayer(t => get.attitude(p, t) < 0 && t.countCards("hej") > 0);
					}
				})
				.forResult();
			event.result = result;
		},
		async content(event, trigger, player) {
			const isLinked = player.isLinked();
			const vcard = get.autoViewAs({ name: isLinked ? "huogong" : "guohe", isCard: true });
			player.link();
			if (player.hasUseTarget(vcard)) {
				await player.chooseUseTarget(vcard).set("prompt", "奇计：视为使用一张【" + get.translation(vcard.name) + "】").forResult();
			}
		},
		group: "xu_qiji_use",
		subSkill: {
			use: {
				audio: "ext:虚界/audio:2",
				enable: "phaseUse",
				usable: 1,
				filter: function (event, player) {
					return true;
				},
				viewAs: function (cards, player) {
					const isLinked = player.isLinked();
					return { name: isLinked ? "huogong" : "guohe", isCard: true };
				},
				filterTarget: function (card, player, target) {
					return player.canUse(card, target, false);
				},
				selectTarget: 1,
				selectCard: 0,
				filterCard: function () { return false; },
				onuse: function (result, player) {
					player.link();
				},
				prompt: function () {
					const isLinked = get.player().isLinked();
					return "视为使用一张【" + get.translation(isLinked ? "huogong" : "guohe") + "】";
				},
				sub: true,
				sourceSkill: "xu_qiji",
			},
		},
		ai: {
			threaten: 1.2,
			result: { player: 1 },
		},
	},
	xu_qilve: {
		audio: "ext:虚界/audio:2",
		trigger: { player: "useCardAfter" },
		filter: function (event, player) {
			if (!event.targets || event.targets.length === 0) return false;
			if (event.targets.every(t => t === player)) return false;
			const card = event.card;
			if (!card) return false;
			return get.type2(card) === "trick";
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseBool()
				.set("prompt", get.prompt("xu_qilve"))
				.set("prompt2", "是否视为对自己使用一张【" + get.translation(trigger.card.name) + "】？")
				.set("cardx", trigger.card)
				.set("ai", () => {
					const p = _status.event.player;
					const card = _status.event.cardx;
					return get.effect(p, card, p, p) > 0;
				})
				.forResult();
			event.result = result;
		},
		async content(event, trigger, player) {
			const card = trigger.card;
			game.log("#b" + get.translation(player), "发动了", "#g【奇略】");

			const vcard = get.autoViewAs({ name: card.name, nature: card.nature, isCard: true, xu_qilve: true });

			const next = player.useCard(vcard, player, false);
			next.animate = false;
			await next;

			let hasLost = false;
			player.getHistory("lose", evt => {
				if (evt.getParent(vcard.name)?.card?.xu_qilve && evt.getlx !== false) {
					hasLost = true;
				}
			});

			if (hasLost) {
				const vcard2 = get.autoViewAs({ name: "chuqibuyi", suit: "spade", isCard: true });
				if (!player.hasUseTarget(vcard2)) return;

				player.logSkill("xu_qilve");
				await player
					.chooseUseTarget(vcard2)
					.set("prompt", "奇略：是否视为使用一张♠【出其不意】？")
					.forResult();
			}
		},
		ai: {
			threaten: 1.2,
			result: { player: 1 },
		},
	},
	xu_qixiong: {
		audio: "ext:虚界/audio:2",
		trigger: { player: "damageEnd" },
		filter: function (event, player) {
			return player.countCards("h") > 0;
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseTarget()
				.set("prompt", get.prompt("xu_qixiong"))
				.set("prompt2", "选择一名其他角色进行拼点")
				.set("filterTarget", function (card, player, target) {
					return target != player && target.countCards("h") > 0;
				})
				.set("ai", target => -get.attitude(_status.event.player, target))
				.forResult();
			event.result = result;
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const result = await player.chooseToCompare(target).forResult();
			const vcard = get.autoViewAs({ name: "wuzhong", isCard: true });
			if (result.bool) {
				player.logSkill("xu_qixiong");
				game.log("#b" + get.translation(player), "拼点赢了，对自己使用", "#y【无中生有】");
				await player.useCard(vcard, player, false);
			} else {
				player.logSkill("xu_qixiong");
				game.log("#b" + get.translation(player), "拼点没赢，对", "#b" + get.translation(target), "使用", "#y【无中生有】");
				await player.useCard(vcard, target, false);
			}
		},
		ai: {
			threaten: 1.2,
			result: { player: 1 },
		},
	},

	// ----- 吕布（南德忆见）-----
	xu_liwu: {
		audio: "ext:虚界/audio:2",
		trigger: {
			source: "damageSource",
			player: "damageEnd",
		},
		derivation: ["xu_kexue"],
		group: ["xu_liwu_kexueSync"],
		mark: true,
		marktext: "武",
		isMinHpCheck(player) {
			if (!player || !player.isIn()) return false;
			return player.isMinHp();
		},
		syncKexue(player) {
			if (!player || !player.isIn()) return;
			const shouldHave = lib.config.extension_虚界_xu_mo_lvbu == "false" && get.info("xu_liwu").isMinHpCheck(player);
			if (shouldHave) {
				if (!player.hasSkill("xu_kexue")) {
					player.addAdditionalSkill("xu_liwu", ["xu_kexue"]);
				}
			} else if (player.hasSkill("xu_kexue")) {
				player.removeAdditionalSkill("xu_liwu");
			}
			player.markSkill("xu_liwu");
		},
		intro: {
			markcount(storage, player) {
				return Array.isArray(player.storage.xu_liwu_names) ? player.storage.xu_liwu_names.length : 0;
			},
			content(storage, player) {
				const names = Array.isArray(player.storage.xu_liwu_names) ? player.storage.xu_liwu_names : [];
				const lastSkill = get.info("xu_liwu").getLastSkill(player);
				const poolText = names.length ? names.map(n => `【${get.translation(n)}】`).join("、") : "无（描述显示【滚木】）";
				const lastText = lastSkill ? `【${get.translation(lastSkill)}】` : "无";
				let text = `当前牌名：${poolText}<br>最后一个技能：${lastText}`;
				if (lib.config.extension_虚界_xu_mo_lvbu == "false") {
					const active = get.info("xu_liwu").isMinHpCheck(player);
					text += `<br>【渴血】：${active ? "已激活（全场最低体力）" : "未激活"}`;
				}
				return text;
			},
		},
		init(player) {
			if (!Array.isArray(player.storage.xu_liwu_names)) {
				player.storage.xu_liwu_names = ["sha"];
				player.syncStorage("xu_liwu_names");
			}
			get.info("xu_liwu").syncKexue(player);
		},
		onremove(player) {
			delete player.storage.xu_liwu_names;
			player.removeAdditionalSkill("xu_liwu");
			player.unmarkSkill("xu_liwu");
		},
		getLastSkill(player) {
			const extra = Array.isArray(player.additionalSkills?.xu_liwu) ? player.additionalSkills.xu_liwu : [];
			const skills = player.getSkills(null, false, false).filter(s => {
				if (extra.includes(s)) return false;
				const info = get.info(s);
				return info && !info.charlotte;
			});
			return skills.length ? skills[skills.length - 1] : null;
		},
		filter(event, player) {
			return Boolean(event.card && event.card.name);
		},
		async cost(event, trigger, player) {
			const cardName = trigger.card.name;
			const names = Array.isArray(player.storage.xu_liwu_names) ? player.storage.xu_liwu_names : [];
			const isInPool = names.includes(cardName);
			const lastSkill = get.info("xu_liwu").getLastSkill(player);
			const lastInfo = lastSkill ? get.info(lastSkill) : null;
			const lastLabel = lastSkill ? `【${get.translation(lastSkill)}】` : "最后一个技能";
			const canInvokeLast = Boolean(lastSkill && lastInfo && (lastInfo.trigger || typeof lastInfo.content === "function"));
			const prompt2 = isInPool
				? `移去牌名【${get.translation(cardName)}】并发动${lastLabel}`
				: `加入牌名【${get.translation(cardName)}】并失去${lastLabel}`;
			const aiWant = isInPool
				? Boolean(canInvokeLast && (lastSkill.startsWith("xu_benghuai_") ? player.hp > 2 : true))
				: Boolean(lastSkill && lastInfo?.ai?.neg);
			const result = await player
				.chooseBool()
				.set("prompt", get.prompt("xu_liwu"))
				.set("prompt2", prompt2)
				.set("aiWant", aiWant)
				.set("ai", () => get.event().aiWant)
				.forResult();
			event.result = { bool: Boolean(result.bool) };
		},
		async content(event, trigger, player) {
			const cardName = trigger.card.name;
			const names = Array.isArray(player.storage.xu_liwu_names) ? player.storage.xu_liwu_names.slice() : [];
			const lastSkill = get.info("xu_liwu").getLastSkill(player);
			if (names.includes(cardName)) {
				const idx = names.indexOf(cardName);
				names.splice(idx, 1);
				player.storage.xu_liwu_names = names;
				player.syncStorage("xu_liwu_names");
				player.markSkill("xu_liwu");
				game.log("#b" + get.translation(player), "移去了牌名", "#y" + get.translation(cardName));
				if (lastSkill) {
					const info = get.info(lastSkill);
					if (info && (info.trigger || typeof info.content === "function")) {
						game.log("#b" + get.translation(player), "发动了最后一个技能", "#g" + get.translation(lastSkill));
						await player.useSkill(lastSkill);
					}
				}
			} else {
				names.push(cardName);
				player.storage.xu_liwu_names = names;
				player.syncStorage("xu_liwu_names");
				player.markSkill("xu_liwu");
				game.log("#b" + get.translation(player), "加入了牌名", "#y" + get.translation(cardName));
				if (lastSkill) {
					game.log("#b" + get.translation(player), "失去了技能", "#g" + get.translation(lastSkill));
					player.removeSkill(lastSkill);
				}
			}
		},
		subSkill: {
			kexueSync: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				trigger: {
					global: ["changeHp", "dieAfter", "phaseBegin", "gameStart"],
				},
				async content(event, trigger, player) {
					get.info("xu_liwu").syncKexue(player);
				},
				sub: true,
				sourceSkill: "xu_liwu",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_kexue: {
		audio: "xu_liwu",
		priority: -1,
		locked: true,
		forced: true,
		trigger: {
			source: "damageSource",
		},
		filter(event, player) {
			return player.isIn() && (player.isDamaged() || (event.player && event.player.isIn() && !event.player.hasSkill("xu_liuxue")));
		},
		async content(event, trigger, player) {
			if (player.isDamaged()) {
				await player.recover();
			}
			if (trigger.player && trigger.player.isIn() && !trigger.player.hasSkill("xu_liuxue")) {
				trigger.player.addSkill("xu_liuxue");
				game.log(trigger.player, "获得了", "#y流血", "状态");
			}
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_liuxue: {
		charlotte: true,
		locked: true,
		forced: true,
		mark: true,
		marktext: "🩸",
		intro: {
			content: "流血状态：回合开始时，失去一点体力并失去此状态",
		},
		trigger: {
			player: "phaseBegin",
		},
		async content(event, trigger, player) {
			player.removeSkill("xu_liuxue");
			game.log(player, "的", "#y流血", "状态触发");
			await player.loseHp();
		},
	},
	xu_liwang: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		usable: 1,
		statedText(player) {
			let str = "";
			for (const skill of player.getSkills(null, false, false)) {
				const info = get.info(skill);
				if (!info || info.charlotte) continue;
				str += get.skillInfoTranslation(skill, player);
			}
			return str;
		},
		matchesCard(str, name, nature) {
			const baseLabel = "【" + get.translation(name) + "】";
			if (str.includes(baseLabel)) return true;
			if (nature) {
				const natureLabel = "【" + (get.translation(nature) || "") + get.translation(name) + "】";
				if (str.includes(natureLabel)) return true;
			}
			return false;
		},
		getAvailableCards(player, event) {
			const info = get.info("xu_liwang");
			const str = info.statedText(player);
			return get
				.inpileVCardList(item => info.matchesCard(str, item[2], item[3]))
				.filter(card => event.filterCard({ name: card[2], nature: card[3], isCard: true }, player, event));
		},
		hiddenCard(player, name) {
			if (player.getStat("skill")?.xu_liwang >= 1) return false;
			const info = get.info("xu_liwang");
			const str = info.statedText(player);
			if (info.matchesCard(str, name)) return true;
			if (name === "sha") {
				return ["fire", "thunder", "ice", "stab"].some(n => info.matchesCard(str, name, n));
			}
			return false;
		},
		filter(event, player) {
			return get.info("xu_liwang").getAvailableCards(player, event).length > 0;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.info("xu_liwang").getAvailableCards(player, event);
				return ui.create.dialog("利往", [list, "vcard"]);
			},
			filter(button, player) {
				const evt = get.event().getParent();
				return evt.filterCard({ name: button.link[2], nature: button.link[3], isCard: true }, player, evt);
			},
			check(button) {
				const evt = get.event().getParent();
				const player = get.player();
				const vcard = { name: button.link[2], nature: button.link[3], isCard: true };
				if (evt.type === "dying") return 1;
				return player.getUseValue(vcard);
			},
			backup(links, player) {
				const cardName = links[0][2];
				const cardNature = links[0][3];
				const doEffect = function (result, player) {
					const name = result.card.name;
					const nature = result.card.nature;
					const id = "xu_benghuai_" + get.id();
					const fullCardName = (get.translation(nature) || "") + get.translation(name);
					game.broadcastAll(
						(skillId, cName, cNature, label) => {
							lib.skill[skillId] = {
								audio: "benghuai",
								trigger: { player: "phaseJieshuBegin" },
								forced: true,
								locked: true,
								cardName: cName,
								cardNature: cNature,
								filter(event, player) {
									return !player.isMinHp();
								},
								async content(event, trigger, player) {
									const info = lib.skill[event.name];
									const ctrlRes = await player
										.chooseControl("失去体力", "减体力上限")
										.set("prompt", "崩坏：失去1点体力或减1点体力上限")
										.set("ai", () => {
											const p = get.player();
											return p.hp > 2 || p.hp >= p.maxHp ? "失去体力" : "减体力上限";
										})
										.forResult();
									if (ctrlRes?.control === "失去体力") {
										await player.loseHp();
									} else {
										await player.loseMaxHp(true);
									}
									if (player.isDead()) return;
									const cardx = get.autoViewAs({ name: info.cardName, nature: info.cardNature, isCard: true });
									if (player.hasUseTarget(cardx)) {
										const cardLabel = (get.translation(info.cardNature) || "") + get.translation(info.cardName);
										await player
											.chooseUseTarget(cardx)
											.set("prompt", `利往：视为使用一张【${cardLabel}】`)
											.forResult();
									}
								},
								ai: {
									threaten: 0.5,
									neg: true,
								},
							};
							lib.translate[skillId] = "崩坏";
							lib.translate[skillId + "_info"] = `锁定技，结束阶段，若你的体力不为全场最少，你失去1点体力或减1点体力上限。然后你视为使用一张【${label}】。`;
						},
						id,
						name,
						nature,
						fullCardName
					);
					player.addSkill(id);
					if (player.hasSkill("xu_liwu")) player.markSkill("xu_liwu");
				};
				return {
					audio: "xu_liwang",
					selectCard: 0,
					filterCard: () => false,
					viewAs: { name: cardName, nature: cardNature, isCard: true },
					onuse: doEffect,
				};
			},
			prompt(links) {
				return "视为使用一张【" + (get.translation(links[0][3]) || "") + get.translation(links[0][2]) + "】";
			},
		},
		ai: {
			order: 7.5,
			save: true,
			skillTagFilter(player, tag, arg) {
				if (tag === "save") {
					const info = get.info("xu_liwang");
					return info.hiddenCard(player, "tao") || (arg === player && info.hiddenCard(player, "jiu"));
				}
			},
			result: {
				player(player) {
					const evt = get.event();
					if (evt.type === "dying") return 1;
					return player.hp > 1 ? 1 : 0;
				},
			},
		},
	},
};
