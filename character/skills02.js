import { lib, game, ui, get, ai, _status } from "../../../noname.js";
export default {
	xu_wuzun: {
		trigger: {
			player: "phaseChange",
		},
		audio: "ext:虚界/audio:6",
		frequent: true,
		filter(event, player) {
			const choices = ["选项一", "选项二", "选项三", "选项四"];
			for (let i = 0; i < 5; i++) {
				if (player.getStorage("xu_wuzun_phase").includes("选项" + get.cnNumber(i + 1, true))) {
					choices.remove("选项" + get.cnNumber(i + 1, true));
				}
			}
			if (!choices.length) return false;
			return game.hasPlayer(target => target != player && target.countCards("he") && !player.getStorage("xu_wuzun_used").includes(target));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2(event.skill), function (card, player, target) {
					return target != player && !player.getStorage("xu_wuzun_used").includes(target) && target.countCards("he");
				})
				.set("ai", target => {
					const player = get.player();
					return -get.attitude(get.player(), target);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			player.markAuto(event.name + "_used", event.targets[0]);
			player.addTempSkill("xu_wuzun_mark", "phaseEnd");
			const result = await event.targets[0]
				.chooseToGive(player, "he")
				.set("ai", card => {
					return 3.9 - get.value(card);
				})
				.forResult();
			if (!result?.bool) {
				const choiceList = ["判定阶段", "摸牌阶段", "出牌阶段", "弃牌阶段"],
					map = {
						选项一: "phaseJudge",
						选项二: "phaseDraw",
						选项三: "phaseUse",
						选项四: "phaseDiscard",
					};
				const choices = ["选项一", "选项二", "选项三", "选项四"];
				for (let i = 0; i < 5; i++) {
					if (player.getStorage("xu_wuzun_phase").includes("选项" + get.cnNumber(i + 1, true))) {
						choiceList[i] = '<span style="opacity:0.5">' + choiceList[i] + "</span>";
						choices.remove("选项" + get.cnNumber(i + 1, true));
					}
				}
				if (!choices.length) return;
				const resultx = await player
					.chooseControl()
					.set("controls", choices)
					.set("choiceList", choiceList)
					.set("prompt", "请选择一项")
					.set("ai", () => {
						var choices = _status.event.controls;
						if (choices.includes("选项三") && _status.event.player.countCards("h") > 3) return "选项三";
						if (choices.includes("选项二")) return "选项二";
						return choices.randomGet();
					})
					.forResult();
				const control = resultx.control;
				if (control) {
					const phasex = map[control];
					trigger.phaseList[trigger.num] = phasex + "|event.name";
					player.markAuto(event.name + "_phase", control);
				}
			}
		},
		subSkill: {
			mark: {
				charlotte: true,
				onremove(player, skill) {
					delete player.storage.xu_wuzun_used;
					delete player.storage.xu_wuzun_phase;
					player.update();
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_junzhi: {
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return player.hasUseTarget({ name: "juedou", isCard: true }, null, true);
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt("xu_junzhi"), "视为使用一张【决斗】（结算期间最短路径角色视为拥有〖看破〗）", (card, player, target) => {
					return player.canUse({ name: "juedou", isCard: true }, target);
				})
				.set("ai", target => {
					const p = get.player();
					return get.effect(target, { name: "juedou", isCard: true }, p, p);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets?.[0];
			if (!target || !target.isIn()) return;
			const card = get.autoViewAs({ name: "juedou", xu_junzhi: true, isCard: true });

			const shortest = lib.TGtool.pathUtils.getShortestPath(player, target, {
				onlyAlive: true,
				includeEndpoints: false,
			});
			const pathPlayersSet = new Set();
			if (shortest.isUnique) {
				shortest.path?.forEach(p => pathPlayersSet.add(p));
			} else {
				shortest.paths?.forEach(path => path.forEach(p => pathPlayersSet.add(p)));
			}
			const addedKanpo = [];
			for (const pathPlayer of pathPlayersSet) {
				if (!pathPlayer.hasSkill("kanpo")) {
					await pathPlayer.addTempSkill("kanpo");
					addedKanpo.push(pathPlayer);
				}
			}

			player.storage.xu_junzhi_neutralized = false;
			player.addTempSkill("xu_junzhi_used");
			try {
				await player.useCard(card, target);
			} finally {
				player.removeSkill("xu_junzhi_used");
				for (const pathPlayer of addedKanpo) {
					if (pathPlayer.hasSkill("kanpo")) {
						await pathPlayer.removeSkill("kanpo");
					}
				}
			}

			const wasNeutralized = Boolean(player.storage.xu_junzhi_neutralized);
			delete player.storage.xu_junzhi_neutralized;
			if (!wasNeutralized && event.triggername === "phaseZhunbeiBegin" && player.isAlive()) {
				player.addTempSkill("xu_junzhi_effect");
			}
		},
		ai: {
			order: 9.9,
			result: {
				player: 1,
			},
		},
		subSkill: {
			effect: {
				trigger: {
					player: "phaseJieshuBegin",
				},
				silent: true,
				charlotte: true,
				async content(event, trigger, player) {
					player.removeSkill(event.name);
					if (player.hasSkill("xu_junzhi")) {
						await player.useSkill("xu_junzhi");
					}
				},
			},
			used: {
				trigger: {
					global: "eventNeutralized",
				},
				filter(event, player) {
					if (event.type != "card" && event.name != "_wuxie") return false;
					if (!event.target || !event.target.isIn()) return false;
					return Boolean(event.card?.xu_junzhi);
				},
				charlotte: true,
				silent: true,
				async content(event, trigger, player) {
					player.storage.xu_junzhi_neutralized = true;
					await player.draw(2);
					const targets = trigger.getParent()?.targets || [trigger.target];
					for (const t of targets) {
						if (t && t.isIn()) await t.draw(2);
					}
					player.removeSkill(event.name);
				},
			},
		},
	},
	xu_guye: {
		trigger: {
			global: "useCardToTargeted",
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		filter(event, player) {
			if (event.target === player) return false;

			const onShortestPath = event.targets.some(target => {
				const analysis = lib.TGtool.pathUtils.analyzePlayerPosition(event.player, target, player, {
					pathType: "shortest",
					includeEndpoints: false,
				});
				return analysis.isInShortestPath;
			});
			if (!onShortestPath) return false;

			const filter = card => {
				return get.name(card) === "sha" || (get.name(card) === "juedou" && player.hasStorage("xu_guye_used", card));
			};
			const evt = event.getParent();
			if (
				game
					.getGlobalHistory(
						"useCard",
						evt => {
							return filter(evt.card);
						},
						evt
					)
					.indexOf(evt) !== 0
			) {
				return false;
			}
			return filter(event.card);
		},
		async content(event, trigger, player) {
			player.addTempSkill("xu_guye_mark", "phaseEnd");
			game.log(trigger.card, "被", player, "改为", "#y【决斗】");
			trigger.card.name = "juedou";
			if (trigger.card.isCard && trigger.cards.length) {
				trigger.card.isCard = false;
			}
			player.setStorage(event.name + "_used", trigger.card);
			player.addTempSkill(event.name + "_effect");
		},
		subSkill: {
			mark: {
				charlotte: true,
				onremove(player, skill) {
					player.setStorage("xu_guye_used", []);
				},
			},
			tag: {},
			clear: {
				charlotte: true,
				onremove(player, skill) {
					player.storage[skill].forEach(target => {
						target.unmarkAuto("xu_guye_use", [player]);
						lib.skill.xu_guye_use.init(target, "xu_guye_use");
						target.removeAdditionalSkill(`xu_guye_use_${player.playerid}`);
					});
					delete player.storage[skill];
				},
			},
			change: {
				trigger: {
					global: ["loseEnd", "loseAsyncEnd", "gainEnd", "addToExpansionEnd", "equipEnd", "addJudgeEnd"],
				},
				silent: true,
				charlrotte: true,
				filter(event, player) {
					return event.getg?.(player)?.length || event.getl?.(player)?.hs?.length;
				},
				forceDie: true,
				async content(event, trigger, player) {
					const toAdd = trigger.getg?.(player) || [],
						toRemove = trigger.getl?.(player)?.hs || [];
					event.set("toAdd", toAdd);
					event.set("toRemove", toRemove);
					await event.trigger("xu_guyeChange");
				},
			},
			use: {
				init(player, skill) {
					const toRemove = player.getCards("s", card => card.hasGaintag("xu_guye_tag"));
					game.deleteFakeCards(toRemove);
					const cards = player.getStorage(skill).reduce((cards, target) => {
						const fake = target.isAlive() && target.countCards("h") ? game.createFakeCards(target.getCards("h")) : [];
						return cards.addArray(fake);
					}, []);
					player.directgains(cards, null, "xu_guye_tag");
				},
				onremove(player, skill) {
					const toRemove = player.getCards("s", card => card.hasGaintag("xu_guye_tag"));
					game.deleteFakeCards(toRemove);
				},
				mark: true,
				intro: {
					content: "你可以如手牌般使用或打出<span class=thundertext>$</span>的手牌",
				},
				forced: true,
				popup: false,
				delay: false,
				charlotte: true,
				trigger: {
					player: ["useCardBefore", "respondBefore"],
					global: ["xu_guyeChange"],
				},
				filter(event, player) {
					if (["useCard", "respond"].includes(event.name)) {
						const cards = player.getCards("s", card => card.hasGaintag("xu_guye_tag"));
						return event.cards && event.cards.some(card => cards.includes(card));
					}
					return player.getStorage("xu_guye_use").includes(event.player);
				},
				async content(event, trigger, player) {
					const tag = "xu_guye_tag";
					if (["useCard", "respond"].includes(trigger.name)) {
						trigger.set("xu_guye", true);
						const real = player.getStorage(event.name).reduce((cards, target) => {
							const hs = target.isAlive() && target.countCards("h") ? target.getCards("h") : [];
							return cards.addArray(hs);
						}, []);
						for (let i = 0; i < trigger.cards.length; i++) {
							const card = trigger.cards[i];
							const cardx = real.find(cardx => cardx.cardid == card._cardid);
							if (cardx) {
								trigger.cards[i] = cardx;
								trigger.card.cards[i] = cardx;
								trigger.throw = false;
								get.owner(cardx)?.$throw(cardx);
							}
						}
					} else {
						game.deleteFakeCards(player.getCards("s", card => trigger.toRemove.find(cardx => cardx.cardid == card._cardid)));
						player.directgains(game.createFakeCards(trigger.toAdd), null, tag);
					}
				},
			},
			effect: {
				trigger: {
					global: "juedouAfter",
				},
				filter(event, player) {
					if (event.target.isDead()) {
						return false;
					}
					return event.turn && player.hasStorage("xu_guye_used", event.card);
				},
				firstDo: true,
				silent: true,
				charlotte: true,
				async content(event, trigger, player) {
					const target = trigger.turn == trigger.player ? trigger.target : trigger.player;
					if (target != player) {
						if (target.hasStorage("xu_xiuxi_use", target)) {
							const cardx = game.createCard("du", lib.suit.randomGet(), Math.ceil(Math.random() * 13));
							if (cardx) {
								await player.gain(cardx, "gain2");
							}
						}
						target.markAuto("xu_guye_use", player);
						target.addAdditionalSkill(`xu_guye_use_${player.playerid}`, "xu_guye_use");
						player.markAuto("xu_guye_clear", target);
						player.addTempSkill("xu_guye_clear");
						player.addTempSkill("xu_guye_change");
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_xiuxi: {
		enable: "phaseUse",
		usable: 1,
		audio: "ext:虚界/audio:2",
		filterTarget: (card, player, target) => target != player,
		async content(event, trigger, player) {
			const target = event.targets[0],
				source = player;
			await target.setStorage(event.name + "_use", target);
			player.setStorage(event.name + "_clear", player);
			target.addTempSkill(event.name + "_clear");
			game.filterPlayer(i => !i.hasStorage("xu_xiuxi_use", i)).forEach(c => c.addSkill("xu_xiuxi_use"));
		},
		ai: {
			order: 999,
			result: {
				target: -1,
			},
		},
		subSkill: {
			use: {
				onremove: true,
				charlotte: true,
				mark: true,
				trigger: {
					global: "phaseBeforeStart",
				},
				silent: true,
				filter(event, player) {
					return event?.player?.hasStorage("xu_xiuxi_clear", player);
				},
				async content(event, trigger, player) {
					game.filterPlayer().forEach(i => {
						i.removeSkill("xu_xiuxi_use");
						delete i?.storage?.xu_xiuxi_use;
					});
					delete player.storage.xu_xiuxi_clear;
				},
				intro: {
					content: (storage, player) => {
						const target = game.findPlayer(i => i.hasStorage("xu_xiuxi_use", i));
						let str = [];
						if (player.group == target.group) str = "和次数";
						return "你对" + get.translation(target) + "使用牌无距离" + str + "限制";
					},
				},
				mod: {
					targetInRange(card, player, target) {
						if (target.hasStorage("xu_xiuxi_use", target)) {
							return true;
						}
					},
					cardUsableTarget(card, player, target) {
						if (target.hasStorage("xu_xiuxi_use", target) && player.group == target.group) {
							return true;
						}
					},
				},
			},
		},
	},
	xu_liuguo: {
		trigger: {
			global: "useCardToTarget",
		},
		logTarget: "player",
		filter(event, player) {
			return event.card.name == "tao" && event.player != player && event.targets.includes(player) && event?.player.group == "qun";
		},
		audio: "ext:虚界/audio:2",
		zhuSkill: true,
		forced: true,
		loced: false,
		async content(event, trigger, player) {
			trigger.player.gainPlayerCard(player, "he", [1, Infinity]);
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_chuwei: {
		trigger: {
			player: "phaseUseBegin",
		},
		audio: "ext:虚界/audio:3",
		filter(event, player) {
			let num = player.countCards("h") - 2;
			return player.isMaxHandcard() && game.hasPlayer(i => i != player && i.countCards("h") != num) && num >= 0;
		},
		marktext: "威",
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		frequent: true,
		async content(event, trigger, player) {
			const result = await player
				.chooseTarget("矗威：是否令任意名其他角色将手牌数调整至" + get.cnNumber(player.countCards("h") - 2) + "张", [1, Infinity], (card, player, target) => target != player && target.countCards("h") != player.countCards("h") - 2)
				.set("ai", target => {
					const att = get.attitude(get.player(), target);
					const num = target.countCards("h"),
						num1 = player.countCards("h");
					if (num > num1) {
						return -att * (num - (num1 - 2));
					}
					return att * Math.max(0, num1 - 2 - target.countCards("h"));
				})
				.forResult();
			if (result?.bool) {
				for (const target of result.targets) {
					if (target.countCards("h") < player.countCards("h") - 2) {
						await target.drawTo(player.countCards("h") - 2);
					} else {
						await target.chooseToDiscard(target.countCards("h") - (player.countCards("h") - 2), true);
					}
				}
				player.addTempSkill(event.name + "_mark", "roundEnd");
				const num = game.filterPlayer(i => i.hasHistory("lose", evt => evt.getParent(3) == event)).length;
				await player.loseHp(num);
				if (num > 0 && lib.config.extension_虚界_xu_xin_dongzhuo == "false") {
					let cards = [];
					game.getGlobalHistory("cardMove", evt => {
						if (evt.getParent(3) != event) {
							return false;
						}
						if (evt.name === "cardsDiscard" || evt.name === "lose") {
							cards.addArray(evt.cards.filter(i => ["spade", "heart"].includes(get.suit(i))));
						}
					});
					await player.addToExpansion(cards, "gain2").gaintag.add(event.name);
				} else if (lib.config.extension_虚界_xu_xin_dongzhuo == "false") {
					let cards = [];
					game.getGlobalHistory("everything", evt => {
						if (evt.getParent(event.name) != event) return false;
						if (evt.name === "gain") {
							cards.addArray(evt.cards.filter(i => ["spade", "heart"].includes(get.suit(i))));
						}
					});
					if (cards.length) {
						for (const target of game.filterPlayer()) {
							const gain = target.getCards("hej").filter(i => cards.includes(i));
							if (gain.length) {
								target.$throw(gain);
								await target.lose(gain);
							}
						}
						await player.addToExpansion(cards, "gain2").gaintag.add(event.name);
					}
				}
			}
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
		subSkill: {
			mark: {
				charlotte: true,
				onremove(player, skill) {
					let cards = player.getExpansions("xu_chuwei");
					if (cards.length) {
						player.loseToDiscardpile(cards);
						if (player.maxHp < cards.length) {
							player.gainMaxHp(Math.abs(player.maxHp - cards.length));
						}
						player.changeHp(cards.length - player.getHp());
					}
				},
			},
		},
	},
	xu_lvyan: {
		trigger: {
			player: "phaseBegin",
		},
		audio: "ext:虚界/audio:3",
		async content(event, trigger, player) {
			if (game.dead.some(i => player.hasStorage("xu_lvyan_effect", i))) {
				player.removeSkill(event.name + "_effect");
			}
			await player.draw(2);
			const target = game.filterPlayer(i => i != player && i.isMinHandcard()).randomGet();
			if (target) {
				player.setStorage(event.name + "_effect", target);
				player.markSkillCharacter(event.name + "_effect", target, "履延", `${get.translation(target)}的回合开始时，若你满足〖矗威〗的发动条件，发动之，否则你失去一点体力并将手牌数调整至与其相同`);
				player.addSkill(event.name + "_effect");
			}
		},
		ai: {
			order: 8,
			result: {
				player: 1,
			},
		},
		subSkill: {
			effect: {
				silent: true,
				charlotte: true,
				onremove: true,
				trigger: {
					global: "phaseBeforeStart",
				},
				filter(event, player) {
					return event.player?.isIn() && player.hasStorage("xu_lvyan_effect", event.player);
				},
				async content(event, trigger, player) {
					if (player.countCards("h") != trigger.player.countCards("h")) {
						if (lib.skill.xu_chuwei.filter(trigger, player)) {
							await player.loseMaxHp();
							await player.useSkill("xu_chuwei");
						} else {
							if (player.countCards("h") < trigger.player.countCards("h")) {
								if (player.hp > 1) {
									await player.loseHp();
								}
								await player.drawTo(trigger.player.countCards("h"));
							} else if (player.countCards("h") > trigger.player.countCards("h")) {
								if (player.hp > 1) {
									await player.loseHp();
								}
								await player.chooseToDiscard(player.countCards("h") - trigger.player.countCards("h"), true);
							}
						}
					}
					await player.removeSkill(event.name);
				},
			},
		},
	},
	xu_haoli: {
		trigger: {
			global: ["loseAfter", "loseAsyncAfter"],
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (player.hasSkill("xu_haoli_effect")) return false;
			if (event.type !== "discard") {
				return false;
			}
			const evt = event?.getParent("phaseDiscard");
			const evt2 = event?.getl?.(event.player);
			return evt?.name === "phaseDiscard" && evt?.player !== player && evt2?.cards2?.filterInD("d") && player.countCards("h");
		},
		async content(event, trigger, player) {
			let cards = trigger.getl(trigger.player).cards2.filterInD("d");
			if (cards.length) {
				let hs = player.getCards("hs");
				await player.lose(hs, ui.cardPile).set("insert_card", true);
				await player.gain(cards, "draw");
				game.log(player, "将所有手牌与", cards, "替换");
				player.addTempSkill(event.name + "_effect", { player: "phaseBeforeStart" });
			}
		},
		ai: {
			order: 888,
			result: {
				player: 1,
			},
		},
		subSkill: {
			effect: {
				mark: true,
				onremove: true,
				intro: {
					content: "直至你的下个回合开始你不可失去和获得牌",
				},
				trigger: {
					player: ["gainBefore", "loseBefore"],
					global: ["equipBefore", "addJudgeBefore", "loseAsyncBefore", "addToExpansionBefore"],
				},
				silent: true,
				charlotte: true,
				filter(event, player) {
					return event.cards?.length;
				},
				async content(event, trigger, player) {
					trigger.cancel();
				},
			},
		},
	},
	xu_lanjiao: {
		enable: "chooseToUse",
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let cards = player.getShownCards().length;
			if (player.countCards("h") <= cards) {
				return false;
			}
			for (const i of lib.inpile) {
				let cards = player.getShownCards();
				let cardx = player.getCards("h").filter(i => !cards.includes(i));
				if (cardx) {
					for (const card of cardx) {
						if (event.filterCard(get.autoViewAs({ name: card.name }, "unsure"), player, event)) {
							return true;
						}
					}
				} else return false;
			}
			return false;
		},
		hiddenCard(player, name) {
			let cardx = player.getCards("h").filter(i => !get.is.shownCard(i));
			return lib.inpile.includes(name) && cardx.some(i => i.name == name);
		},
		chooseButton: {
			dialog(event, player) {
				const list = get
					.inpileVCardList(info => {
						let cards = player.getCards("h").filter(i => !get.is.shownCard(i));
						return cards.some(i => i.name == info[2]);
					})
					.filter(card => event.filterCard(get.autoViewAs({ name: card[2], nature: card[3] }, "unsure"), player, event));
				return ui.create.dialog("揽骄", [list, "vcard"], "hidden");
			},
			check(button) {
				var player = _status.event.player;
				var card = { name: button.link[2], nature: button.link[3] };
				if (
					game.hasPlayer(function (current) {
						return player.canUse(card, current) && get.effect(current, card, player, player) > 0;
					})
				) {
					switch (button.link[2]) {
						case "tao":
							return 5;
						case "jiu":
							return 3.01;
						case "sha":
							if (button.link[3] == "fire") return 2.95;
							else if (button.link[3] == "thunder") return 2.92;
							else return 2.9;
						case "shan":
							return 1;
					}
				}
				return 8;
			},
			backup(links, player) {
				return {
					filterCard: () => false,
					selectCard: -1,
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						isCard: true,
					},
					audio: "xu_lanjiao",
					async precontent(event, trigger, player) {
						const result = await player
							.chooseCard("揽骄", "选择明置一张牌", true, (card, player, target) => {
								let cards = player.getShownCards();
								return !cards.includes(card) && card.name == links[0][2];
							})
							.set("ai", card => 7 - get.value(card))
							.forResult();
						if (result?.bool) {
							await player.addShownCards(result.cards[0], "visible_xu_lanjiao");
							if (lib.config.extension_虚界_xu_xin_xuyou == "false") {
								game.filterPlayer(c => {
									if (c == player) return false;
									let cardx = c.getCards("h").filter(b => !get.is.shownCard(b));
									return cardx.some(a => a.name == result.cards[0].name);
								}).forEach(i => {
									let cardx = i.getCards("h").filter(b => !get.is.shownCard(b) && b.name == result.cards[0].name);
									if (cardx.length) {
										i.addShownCards(cardx, "visible_xu_lanjiao");
									}
								});
							}
						}
					},
				};
			},
		},
		ai: {
			order: 8,
			respondSha: true,
			fireAttack: true,
			respondShan: true,
			skillTagFilter(player, tag, arg) {
				if (tag == "fireAttack") return true;
				if (tag == "respondSha") {
					if (arg != "use") return false;
				}
				return get.info("xu_lanjiao").hiddenCard(player, name);
			},
			result: {
				player: 1,
			},
		},
		group: "xu_lanjiao_phase",
		global: "xu_lanjiao_use",
		subSkill: {
			phase: {
				trigger: {
					player: ["phaseZhunbeiBegin", "phaseJieshuBegin"],
				},
				filter(event, player) {
					let cards = player.getShownCards();
					const cardx = cards.filter(i => player.canRecast(i, player));
					return cardx.length;
				},
				audio: "xu_lanjiao",
				forced: true,
				locked: true,
				async content(event, trigger, player) {
					let cards = player.getShownCards();
					const cardx = cards.filter(i => player.canRecast(i, player));
					if (cardx.length) {
						player.loseToDiscardpile(cardx).log = false;
						player.draw().log = false;
						game.log(player, "熔铸了", cardx);
						const types = [];
						for (const c of cardx) {
							types.add(get.type2(c));
						}
						let num = types.length,
							num1 = types.length;
						await player.loseHp(num);
						if (lib.config.extension_虚界_xu_xin_xuyou == "false") {
							const card = get.autoViewAs({ name: "sha", nature: "fire", isCard: true });
							while (num--) {
								if (player.hasUseTarget(card)) {
									await player.chooseUseTarget(card, "nodistance");
								}
							}
							const targets = game.filterPlayer(i => i != player && i.getShownCards().length);
							const target = targets.randomGet();
							if (target) {
								let card1 = target.getShownCards();
								const cardy = card1.filter(i => target.canRecast(i, player));
								if (cardy.length) {
									target.loseToDiscardpile(cardy).log = false;
									target.draw().log = false;
									game.log(target, "熔铸了", cardy);
									await target.loseHp(num1);
									while (num1--) {
										await target.chooseUseTarget(card, "nodistance");
									}
								}
							}
						}
					}
				},
			},
			use: {
				charlotte: true,
				mod: {
					wuxieJudgeEnabled(card, player) {
						let cardx = player.getCards("h").filter(i => !get.is.shownCard(i));
						if (!cardx.filter(i => i.name === "wuxie").length) {
							return false;
						}
					},
					wuxieEnabled(card, player) {
						let cardx = player.getCards("h").filter(i => !get.is.shownCard(i));
						if (!cardx.filter(i => i.name === "wuxie").length) {
							return false;
						}
					},
					cardEnabled(card, player) {
						for (let i of card.cards || [card]) {
							if (get.is.shownCard(i)) {
								return false;
							}
						}
					},
					cardSavable(card, player) {
						for (let i of card.cards || [card]) {
							if (get.is.shownCard(i)) {
								return false;
							}
						}
					},
				},
			},
		},
	},
	xu_gongfa: {
		enable: "phaseUse",
		usable: 1,
		audio: "ext:虚界/audio:2",
		filterCard: () => false,
		filterTarget: () => true,
		selectCard: -1,
		selectTarget: -1,
		viewAs: {
			name: "taoyuan",
			isCard: true,
		},
		async precontent(event, trigger, player) {
			player.addTempSkill("xu_gongfa_buff");
			for (const i of game.filterPlayer()) {
				await i.addTempSkill("kanpo");
			}
			player.setStorage("xu_gongfa_buff", game.filterPlayer());
		},
		ai: {
			order: 8.8,
			result: {
				player: 1,
			},
		},
		subSkill: {
			buff: {
				trigger: {
					player: "useCardAfter",
				},
				filter(event, player) {
					return event.skill == "xu_gongfa";
				},
				onremove: true,
				silent: true,
				charlotte: true,
				async content(event, trigger, player) {
					const storage = player.getStorage("xu_gongfa_buff");
					for (const target of storage) {
						target.removeSkill("kanpo");
					}
					const targets = [];
					const history = game.getGlobalHistory("changeHp", evt => {
						return evt.getParent().name == "recover" && evt.getParent().card && evt.getParent().card == trigger.card;
					});
					if (history.length) {
						for (const evtx of history) {
							targets.push(evtx.player);
						}
					}
					const noRecover = storage.filter(i => !targets.includes(i));
					noRecover.remove(player);
					const card = get.autoViewAs({ name: "wanjian", isCard: true });
					if (noRecover.length) {
						const result = await player
							.chooseBool("〖觥伐〗", "是否视为对" + get.translation(noRecover) + "使用一张【万箭齐发】")
							.set("gongfaTargets", noRecover.slice())
							.set("gongfaCard", card)
							.set("ai", () => {
								const evt = _status.event;
								const p = evt.player;
								const tgts = (evt.gongfaTargets || []).filter(t => t && t.isIn() && p.canUse(evt.gongfaCard, t));
								if (!tgts.length) return false;
								let eff = 0;
								for (const t of tgts) {
									let e = get.effect(t, evt.gongfaCard, p, p);
									if (get.attitude(p, t) > 0 && t.hp <= 1 && t.countCards("h") <= 1) e -= 3;
									if (get.attitude(p, t) < 0 && t.countCards("h") <= 1) e += 1.5;
									eff += e;
								}
								return eff > 0;
							})
							.forResult();
						if (result.bool) {
							if (player.hasUseTarget(card)) {
								await player.useCard(card, noRecover);
							}
						}
					}
				},
			},
		},
	},
	xu_huijin: {
		trigger: {
			player: "phaseEnd",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return game.hasPlayer(i => i != player && get.distance(player, i) <= 1 && i.countCards("he"));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget("〖惠近〗", "令一名与你距离为一角色交给你一张牌，然后其可以将一张牌当做【万箭齐发】或【桃园结义】使用", (card, player, target) => {
					return player != target && get.distance(player, target) <= 1 && target.countCards("he");
				})
				.set("ai", target => {
					return get.attitude(get.player(), target);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await event.targets[0]
				.chooseToGive(trigger.player, "he", true)
				.set("ai", get.unuseful)
				.set("prompt", "请交给" + get.translation(player) + "一张牌");
			if (event.targets[0].countCards("he")) {
				const result = await event.targets[0]
					.chooseVCardButton(["taoyuan", "wanjian"], "惠近：请选择一个要当做使用的锦囊", 1, true)
					.set("ai", button => {
						const player = get.player();
						if (player.hp < 3) return "taoyuan";
						return player.getUseValue({
							name: button.link[2],
						});
					})
					.forResult();
				if (result.bool) {
					const card = get.autoViewAs(result.links[0]);
					if (event.targets[0].hasUseTarget(card)) {
						const name = `${event.name}_backup`;
						game.broadcastAll(
							(name, card) => {
								lib.skill[name].viewAs = card;
							},
							name,
							card
						);
						const next = event.targets[0].chooseToUse();
						next.set("openskilldialog", "将一张牌当做【" + get.translation(card) + "】使用");
						next.set("norestore", true);
						next.set("_backupevent", name);
						next.set("custom", {
							add: {},
							replace: {
								window() {},
							},
						});
						next.backup(name);
						await next;
					}
				}
			}
		},
		subSkill: {
			backup: {
				filterCard(card, player) {
					return get.itemtype(card) == "card";
				},
				position: "hes",
				selectTarget: [1, Infinity],
				multitarget: true,
				multiline: true,
				check(card) {
					return 8 - get.value(card);
				},
				log: false,
			},
		},
		ai: {
			order: 9.9,
			result: {
				player: 1,
			},
		},
	},
	xu_hongxue: {
		trigger: {
			global: "phaseBeforeStart",
		},
		zhuSkill: true,
		filter(event, player) {
			return event.player?.group == "wu";
		},
		audio: "ext:虚界/audio:2",
		async content(event, trigger, player) {
			const next = game.cardsGotoOrdering(get.cards(2));
			await next;
			const cards = next.cards;
			const videoId = lib.status.videoId++;
			game.broadcastAll(
				(player, id, cards) => {
					const dialog = ui.create.dialog(get.translation(player) + "发动了〖弘学〗", cards);
					dialog.videoId = id;
				},
				trigger.player,
				videoId,
				cards
			);
			const time = get.utc();
			game.addVideo("showCards", trigger.player, [get.translation(trigger.player) + "发动了〖弘学〗", get.cardsInfo(cards)]);
			await game.delay(2.5);
			game.broadcastAll(
				(player, id) => {
					const dialog = get.idDialog(id);
					if (!_status.auto) {
						dialog.content.childNodes[0].textContent = "弘学：选择获得其中一张牌";
					}
				},
				trigger.player,
				videoId
			);
			const result = await trigger.player
				.chooseButton([1, 1], true)
				.set("ai", button => {
					return Math.max(get.value(button.link), get.useful(button.link));
				})
				.set("dialog", videoId)
				.forResult();
			const time2 = 1000 - (get.utc() - time);
			if (time2 > 0) {
				await game.delay(0, time2);
			}
			game.broadcastAll("closeDialog", videoId);
			if (!result.links?.length) {
				return;
			}
			await trigger.player.gain(result.links, "gain2");
			/*const next2 = player.gain(links, "gain2");
			next2.gaintag.add("olqiaozhi");
			await next2;*/
		},
		ai: {
			order: 7.8,
			result: {
				player: 1,
			},
		},
	},
	xu_shizhi: {
		trigger: {
			global: "phaseUseEnd",
		},
		filter(event, player) {
			return event.player != player && event.player?.isIn();
		},
		audio: "ext:虚界/audio:2",
		usable: 1,
		async cost(event, trigger, player) {
			const choiceList = ["交给" + get.translation(trigger.player) + "一张【杀】", "交给" + get.translation(trigger.player) + "一张【桃】", "交给" + get.translation(trigger.player) + "一张装备牌"];
			let choices = ["选项一", "选项二", "选项三", "cancel2"];
			for (const phase of lib.phaseName) {
				const evtx = event.getParent(phase);
				if (evtx?.name === phase) {
					if (!player.countCards("he", i => i.name == "sha") || trigger.player.hasHistory("useCard", evt => evt.card.name == "sha" && evt.getParent(phase)?.name === phase)) {
						choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
						choices.remove("选项一");
					}
				}
			}
			if (trigger.player.isHealthy() || !player.countCards("he", i => i.name == "tao")) {
				choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
				choices.remove("选项二");
			}
			if (!player.countCards("he", i => get.type(i) == "equip")) {
				choiceList[2] = '<span style="opacity:0.5">' + choiceList[2] + "</span>";
				choices.remove("选项三");
			}
			if (choices.length < 2) return;
			const result = await player
				.chooseControl()
				.set("controls", choices)
				.set("choiceList", choiceList)
				.set("prompt", "请选择一项")
				.set("ai", () => {
					var choices = _status.event.controls.slice();
					return choices.randomGet();
				})
				.forResult();
			if (result.control != "cancel2") {
				event.result = {
					bool: true,
					cost_data: result.control,
				};
			}
		},
		async content(event, trigger, player) {
			const control = event.cost_data;
			if (control == "选项一") {
				await player
					.chooseToGive(trigger.player, "he", true, (card, player) => card.name == "sha")
					.set("ai", get.unuseful)
					.set("prompt", "请交给" + get.translation(trigger.player) + "一张【杀】");
			} else if (control == "选项二") {
				await player
					.chooseToGive(trigger.player, "he", true, (card, player) => card.name == "tao")
					.set("ai", get.unuseful)
					.set("prompt", "请交给" + get.translation(trigger.player) + "一张【桃】");
			} else if (control == "选项三") {
				await player
					.chooseToGive(trigger.player, "he", true, (card, player) => get.type(card) == "equip")
					.set("ai", get.unuseful)
					.set("prompt", "请交给" + get.translation(trigger.player) + "一张装备牌");
			} else return;
			await trigger.player.phaseUse();
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_huangzui: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "phaseBeforeStart",
		},
		frequent: true,
		async content(event, trigger, player) {
			player.addTempSkill(event.name + "_jiu");
			const card = { name: "jiu", isCard: true, xu_huangzui: true };
			if (player.hasUseTarget(card)) {
				await player.chooseUseTarget(card, true);
			}
		},
		subSkill: {
			effect: {
				trigger: {
					player: "removeJiu",
				},
				filter(event, player) {
					return ["xu_zuijiu", "xu_zuijiu2"].includes(event.getParent(1)?.name);
				},
				silent: true,
				charlotte: true,
				async content(event, trigger, player) {
					player.drawTo(player.getHandcardLimit());
				},
			},
			jiu: {
				trigger: {
					player: "jiuBegin",
				},
				silent: true,
				charlotte: true,
				filter(event, player) {
					return event?.card?.xu_huangzui;
				},
				async content(event, trigger, player) {
					trigger.setContent(lib.skill.xu_huangzui_jiu.jiuContent);
				},
				async jiuContent(event, trigger, player) {
					const { target, card } = event;
					game.addVideo("jiuNode", target, true);
					if (!target.storage.xu_zuijiu) {
						target.storage.xu_zuijiu = 0;
					}
					target.storage.xu_zuijiu++;
					game.broadcastAll(
						function (target, card, gain2) {
							target.addSkill("xu_zuijiu");
							if (!target.node.xu_zuijiu && lib.config.jiu_effect) {
								target.node.xu_zuijiu = ui.create.div(".playerjiu", target.node.avatar);
								target.node.xu_zuijiu2 = ui.create.div(".playerjiu", target.node.avatar2);
							}
						},
						target,
						card,
						target && card.length == 1
					);
					if (target && card.length == 1) {
						if (card.clone && (card.clone.parentNode == target.parentNode || card.clone.parentNode == ui.arena)) {
							game.addVideo("gain2", target, get.cardsInfo([card]));
						}
					}
				},
			},
		},
		group: "xu_huangzui_effect",
		ai: {
			threaten: 1.3,
		},
	},
	xu_zuijiu: {
		trigger: {
			player: "useCard1",
		},
		filter(event) {
			if (event?.card?.xu_huangzui) return false;
			return event.card && ["basic", "trick"].includes(get.type(event.card)) && !get.tag(event.card, "damage");
		},
		forced: true,
		charlotte: true,
		firstDo: true,
		async content(event, trigger, player) {
			if (!trigger.effectCount) {
				trigger.effectCount = 1;
			}
			trigger.effectCount += player.storage.xu_zuijiu;
			trigger.xu_zuijiu = true;
			trigger.xu_zuijiu_add = player.storage.xu_zuijiu;
			if (lib.skill.xu_zuijiu2.filter(trigger, player)) {
				game.broadcastAll(function (player) {
					player.removeSkill("xu_zuijiu");
				}, player);
				game.addVideo("jiuNode", player, false);
			}
		},
		temp: true,
		vanish: true,
		silent: true,
		popup: false,
		nopop: true,
		onremove(player) {
			if (player.node.xu_zuijiu) {
				player.node.xu_zuijiu.delete();
				player.node.xu_zuijiu2.delete();
				delete player.node.xu_zuijiu;
				delete player.node.xu_zuijiu2;
			}
			delete player.storage.xu_zuijiu;
		},
		_priority: 1,
		group: "xu_zuijiu2",
		ai: {
			threaten: 1.3,
		},
	},
	xu_zuijiu2: {
		trigger: { player: "useCardAfter", global: "phaseAfter" },
		priority: 2,
		firstDo: true,
		charlotte: true,
		filter(event, player) {
			if (player.hasSkillTag("jiuSustain", null, event.name)) {
				return false;
			}
			if (event.name == "useCard") {
				if (event?.card?.xu_huangzui) return false;
				return ["basic", "trick"].includes(get.type(event.card)) && !get.tag(event.card, "damage");
			}
			return true;
		},
		forced: true,
		popup: false,
		audio: false,
		async content(event, trigger, player) {
			game.broadcastAll(function (player) {
				player.removeSkill("xu_zuijiu");
			}, player);
			game.addVideo("jiuNode", player, false);
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_pofu: {
		/*	trigger:{
			player:'drawBegin'
			},
			filter(event,player){
			return event.getParent().name!='xu_pofu'
			},
			async content(event,trigger,player){		
			player.draw(trigger.num).gaintag.add('xu_pofu')
			let cards=player.getCards('he').filter(i=>i.hasGaintag('xu_pofu'))
			game.log(cards)
			await player.addShownCards(cards,'visible_xu_pofu')
			},*/
	},
	//袁绍，处咅是
	xu_xuemeng: {
		trigger: {
			player: "useCardToPlayered",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (event.targets.length != 1 || !event.isFirstTarget) {
				return false;
			}
			if (!["basic", "trick"].includes(get.type(event.card))) {
				return false;
			}
			return get.tag(event.card, "damage");
		},
		init(player) {
			player.storage.xu_xuemeng = false;
		},
		prompt2: (event, player) => "令" + get.translation(game.filterPlayer(target => target != player && target != event.target)) + "选择一项",
		async content(event, trigger, player) {
			const targets = game.filterPlayer(target => target != player && target != trigger.target);
			if (player.storage.xu_xuemeng !== true) {
				await player.loseHp();
				for (const target of targets) {
					const result = await target
						.chooseToDiscard("血盟", "弃置一张手牌，或点取消摸一张牌")
						.set("ai", card => 6 - get.value(card))
						.forResult();
					if (!result.bool) {
						await target.draw();
						trigger.getParent().targets.push(target);
						trigger.getParent().triggeredTargets2.push(target);
						game.log(target, "成为了", trigger.card, "的额外目标");
					}
				}
			} else {
				await player.loseMaxHp();
				for (const target of targets) {
					await target.draw();
					trigger.getParent().targets.push(target);
					trigger.getParent().triggeredTargets2.push(target);
					game.log(target, "成为了", trigger.card, "的额外目标");
				}
				// const bool = await player.chooseBool(get.prompt(event.name), "是否令失去一点体力并令" + get.translation(trigger.card) + "额外结算一次？");
				// if (bool) {
				// 	await player.loseHp();
				// 	trigger.getParent().effectCount++;
				// 	game.log(player, "的", trigger.card, "额外结算一次");
				// }
			}
		},
		ai: {
			order: 7.7,
			result: {
				player: 1,
			},
		},
	},
	xu_weishou: {
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		audio: "ext:虚界/audio:3",
		forced: true,
		async content(event, trigger, player) {
			player.skip("phaseDraw");
			let num = game.countGroup();
			player.gainMaxHp();
			player.draw(num);
		},
		mod: {
			maxHandcardFinal(player, num) {
				return game.countGroup() * 2;
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_mengjin: {
		skillAnimation: true,
		animationColor: "soil",
		juexingji: true,
		forced: true,
		trigger: {
			player: ["phaseZhunbeiBegin", "dying"],
		},
		audio: "ext:虚界/audio:3",
		filter(event, player) {
			if (event.name === "phaseZhunbei") {
				return player.maxHp >= 8;
			}
			if (event.name === "dying") return true;
			return false;
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			await player.recoverTo(2);
			player.storage.xu_xuemeng = true;
		},
		ai: {
			order: 7.5,
			result: {
				player: 1,
			},
		},
	},
	//吕蒙
	xu_zhengdu: {
		trigger: {
			player: "loseAfter",
			global: "loseAsyncAfter",
		},
		filter(event, player, triggername) {
			if (player !== _status.currentPhase) return false;
			if (triggername === "loseAfter" && event.getParent("loseAsync", true)) return false;
			if (player.hasSkill("xu_zhengdu_used")) {
				return false;
			}
			if (event.name === "loseAsync") {
				if (event.getlx === false || (event.type !== "discard" && event.position != ui.discardPile)) {
					return false;
				}
				const l = event.getl?.(player);
				const cards = l?.cards2 || l?.cards || [];
				for (var i of cards) {
					var owner = l?.hs?.includes(i) ? player : false;
					if (get.type(i, null, owner) == "basic") {
						return true;
					}
				}
				return false;
			}
			if (event.name.indexOf("lose") == 0) {
				if (event.getlx === false || event.position != ui.discardPile) {
					return false;
				}
			} else {
				var evt = event.getParent();
				if (evt.relatedEvent && evt.relatedEvent.name == "useCard") {
					return false;
				}
			}
			for (var i of event.cards) {
				var owner = false;
				if (event.hs && event.hs.includes(i)) {
					owner = event.player;
				}
				var type = get.type(i, null, owner);
				if (type == "basic") {
					return true;
				}
			}
			return false;
		},
		markimage: "image/card/handcard.png",
		intro: {
			content: "手牌上限+#",
		},
		mod: {
			maxHandcard(player, num) {
				return num + player.countMark("xu_zhengdu");
			},
		},
		async cost(event, trigger, player) {
			var list = ["phaseZhunbei", "phaseJudge", "phaseDraw", "phaseUse", "phaseDiscard", "phaseJieshu"],
				phase;
			for (var i of list) {
				var evt = trigger.getParent(i).name;
				if (evt == i) {
					phase = i;
					break;
				}
			}
			var phase = phase + "After";
			player.addTempSkill("xu_zhengdu_used", { global: phase });
			const choices = ["选项一", "选项二"],
				choiceList = ["手牌上限+1", "摸一张牌"];
			const result = await player.chooseControl(choices, "cancel2").set("choiceList", choiceList).set("prompt", get.prompt(event.skill)).forResult();
			event.result = {
				bool: result?.control !== "cancel2",
				cost_data: result?.index,
			};
		},
		async content(event, trigger, player) {
			const index = event.cost_data;
			if (index == 0) {
				player.markAuto("xu_zhengdu");
				player.addMark(event.name, 1, false);
			} else if (index == 1) {
				await player.draw();
			}
			player
				.when({ player: "phaseJieshuBegin", global: "phaseAfter" })
				.then(() => {
					if ((trigger.name = "phaseJieshu")) {
						player.chooseBool(get.prompt("xu_zhengdu"), "是否将一张【影】置入装备区？");
					} else {
						event.finish();
					}
				})
				.then(() => {
					if (result.bool) {
						const choices = [];
						for (let i = 0; i <= 5; i++) {
							if (player.hasEquipableSlot(i)) {
								choices.push(`equip${i}`);
							}
						}
						if (!choices) event.finish();
						player.chooseControl(choices).set("prompt", get.prompt("xu_zhengdu")).set("prompt2", "选择一个装备栏");
					}
				})
				.then(() => {
					const cardx = game.createCard("ying", "spade", 1),
						num = result.index + 1;
					const card = get.autoViewAs(cardx);
					card.subtypes = [`equip${num}`];
					//  player.$gain2(card);
					player.equip(card);
				});
		},
		subSkill: {
			used: {
				charlotte: true,
				sub: true,
				sourceSkill: "xu_zhengdu",
				_priority: 0,
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_oulu: {
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		priority: -10,
		filter: function (event, player) {
			const cards = player.getCards("hse");
			const suitCount = {};
			for (const card of cards) {
				const suit = get.suit(card);
				if (suitCount[suit]) return true;
				suitCount[suit] = 1;
			}
			return false;
		},
		async cost(event, trigger, player) {
			const result = await player
				.chooseToDiscard(2, "hse", false, function (card) {
					if (ui.selected.cards.length == 0) return true;
					if (ui.selected.cards.length) {
						return get.suit(card, player) === get.suit(ui.selected.cards[0], player);
					}
					return false;
				})
				.set("prompt", get.prompt(event.skill))
				.set("prompt2", "是否弃置两张花色相同的牌？")
				.set("complexCard", true)
				.forResult();
			event.result = result;
		},
		async content(event, trigger, player) {
			await lib.TGtool.phaseControl.executePhaseControl(player, player, "鸥鹭");
		},
		group: "xu_oulu_use",
		subSkill: {
			use: {
				enable: "phaseUse",
				position: "hse",
				prompt: "是否弃置两张点数相同的牌",
				filterCard(card, player) {
					if (ui.selected.cards.length) {
						return get.number(card) == get.number(ui.selected.cards[0]);
					}
					const cards = player.getCards("hse");
					for (let i = 0; i < cards.length; i++) {
						if (card != cards[i]) {
							if (get.number(card) == get.number(cards[i])) {
								return true;
							}
						}
					}
					return false;
				},
				selectCard: 2,
				complexCard: true,
				async content(event, trigger, player) {
					await lib.TGtool.phaseControl.executePhaseControl(player, player, "鸥鹭");
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_baiyi: {
		trigger: {
			player: ["phaseDiscardBegin"],
			//  player: ["phaseDiscardBegin", "phaseDrawBegin"],
		},
		filter: function (event, player) {
			var event = get.event();
			if (player.hasUseTarget({ name: "zhujinqiyuan", isCard: true })) {
				return lib.TGtool.phaseControl.isInPhaseControlExtraPhase(event);
			}
			//  if (event.name === "phaseDraw") {
			//  	return true;
			//  }
			return false;
		},
		async cost(event, trigger, player) {
			if (trigger.name === "phaseDiscard") {
				const result = await player
					.chooseTarget(get.prompt(event.skill), "是否视为对一名其他角色使用一张【逐近弃远】", (card, player, target) => {
						return player != target;
					})
					.forResult();
				event.result = result;
			}
			//  if (trigger.name === "phaseDraw") {
			//  	return;
			//  }
		},
		async content(event, trigger, player) {
			if (trigger.name === "phaseDiscard") {
				const target = event.targets[0];
				await player.useCard({ name: "zhujinqiyuan", isCard: true }, target, true);
			}
			//  if (trigger.name === "phaseDraw") {
			//  	player.logSkill(event.skill);
			//  	await player.useCard({ name: "guohe", isCard: true }, player, true);
			//  }
		},
		group: "xu_baiyi_draw",
		subSkill: {
			draw: {
				trigger: {
					player: "phaseDrawBegin",
				},
				filter: function (event, player) {
					var event = get.event();
					return lib.TGtool.phaseControl.isInPhaseControlExtraPhase(event);
					// var evt = event.getParent();
					// if (evt.name == "phaseLoop" && evt._isStandardLoop) return false;
					//  if (!event.name._isStandardLoop) return false;
					return true;
				},
				locked: false,
				forced: true,
				async content(event, trigger, player) {
					await player.useCard({ name: "guohe", isCard: true }, player, true);
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	// 司马昭 - 南德
	xu_qiantun: {
		audio: "ext:虚界/audio:4",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.countCards("h") > 0;
		},
		filterTarget(card, player, target) {
			return player != target;
		},
		selectTarget: 1,
		position: "h",
		filterCard: true,
		selectCard: [1, Infinity],
		discard: false,
		lose: false,
		check(card) {
			const player = get.player();
			if (ui.selected.cards.length >= 2) return 0;
			return 6 - get.value(card, player);
		},
		async content(event, trigger, player) {
			const { cards, target } = event;
			const num = cards.length;
			await player.showCards(cards);
			if (!target.isIn()) return;
			const canDiscard = target.countDiscardableCards(target, "he") >= num;
			let discarded = false;
			if (canDiscard) {
				const result = await target
					.chooseToDiscard(num, "he", false)
					.set("prompt", get.prompt("xu_qiantun"))
					.set(
						"prompt2",
						`是否弃置${get.cnNumber(num)}张牌并对${get.translation(player)}造成1点伤害？若取消，则获得${get.translation(cards)}并受到其造成的1点伤害`
					)
					.set("sourcePlayer", player)
					.set("showCards", cards)
					.set("ai", card => {
						const evt = get.event();
						const me = evt.player;
						const src = evt.sourcePlayer;
						const dmgToSrc = get.damageEffect(src, me, me);
						const dmgToMe = get.damageEffect(me, src, me);
						const gainVal = (evt.showCards || []).reduce((s, c) => s + get.value(c, me), 0);
						const threshold = dmgToSrc - dmgToMe - gainVal * 0.6;
						return threshold > 0 ? 7 - get.value(card, me) : -1;
					})
					.forResult();
				discarded = Boolean(result.bool);
			}
			if (discarded) {
				if (player.isIn()) await player.damage(1, target);
			} else {
				const giveCards = cards.filter(c => player.getCards("h").includes(c));
				if (giveCards.length && player.isIn() && target.isIn()) {
					await player.give(giveCards, target);
				}
				if (target.isIn()) {
					await target.damage(1, player);
				}
			}
		},
		ai: {
			order: 8.5,
			result: {
				target(player, target) {
					return get.damageEffect(target, player, target);
				},
			},
		},
	},
	xu_xiazheng: {
		audio: "ext:虚界/audio:2",
		usable: 1,
		trigger: {
			player: "damageEnd",
			source: "damageEnd",
		},
		filter(event, player) {
			return player.isDamaged() && game.hasPlayer(current => current.countDiscardableCards(player, "he") > 0);
		},
		async cost(event, trigger, player) {
			const num = player.getDamagedHp();
			event.result = await player
				.chooseTarget(get.prompt(event.skill), `弃置一名角色至多${get.cnNumber(num)}张牌？`, (card, player, target) => {
					return target.countDiscardableCards(player, "he") > 0;
				})
				.set("ai", target => {
					const me = get.player();
					const att = get.attitude(me, target);
					if (att >= 0) return 0;
					return -att * Math.min(me.getDamagedHp(), target.countDiscardableCards(me, "he"));
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const num = player.getDamagedHp();
			if (!target?.isIn() || !num) return;
			const result = await player
				.discardPlayerCard(num, target, "he", true)
				.set("prompt", `狭征：弃置${get.translation(target)}${get.cnNumber(num)}张牌`)
				.forResult();
			const cards = result.cards || [];
			const hasSha = cards.some(card => get.name(card) === "sha");
			if (hasSha) {
				let toUse = cards.slice();
				while (player.isIn()) {
					toUse = toUse.filter(c => get.position(c) === "d" && player.hasUseTarget(c, null, false));
					if (!toUse.length) break;
					const useRes = await player
						.chooseButton(["狭征：是否使用其中的一张牌？", toUse])
						.set("ai", button => get.event().player.getUseValue(button.link))
						.forResult();
					if (!useRes.bool || !useRes.links?.length) break;
					const card = useRes.links[0];
					toUse.remove(card);
					await player.chooseUseTarget(card, false, false);
				}
			} else {
				const stat = player.getStat("skill");
				if (stat && stat[event.name]) {
					delete stat[event.name];
				}
				game.log(player, "重置了", "#g〖狭征〗");
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_zhaoxiong: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "damageAfter",
			source: "damageAfter",
		},
		filter(event, player) {
			const events = new Set([...player.getHistory("damage"), ...player.getHistory("sourceDamage")]);
			return events.size >= 3;
		},
		async cost(event, trigger, player) {
			let str = "";
			if (player.hasSkill("xu_qiantun")) str += "失去〖谦吞〗，并";
			str += "将势力变更为“晋”，然后获得〖夙智〗和〖荡异〗";
			event.result = await player
				.chooseBool(get.prompt(event.skill), str)
				.set("ai", () => true)
				.forResult();
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			if (player.name1 === "xu_simazhao" || player.name2 === "xu_simazhao") {
				player.changeSkin({ characterName: "xu_simazhao" }, "xu_simazhao_2");
			}
			await player.changeGroup("jin");
			await player.changeSkills(["xu_suzhi", "xu_dangyi"], ["xu_qiantun"]);
		},
		limited: true,
		skillAnimation: true,
		animationColor: "thunder",
		mark: true,
		intro: {
			content: "limited",
		},
		init: (player, skill) => (player.storage[skill] = false),
		derivation: ["xu_suzhi", "xu_dangyi"],
	},
	xu_suzhi: {
		audio: "ext:虚界/audio:3",
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return player.hp > 0 && game.hasPlayer(current => current.countCards("h") > 0);
		},
		filterCard: false,
		filterTarget(card, player, target) {
			return target.countCards("h") > 0;
		},
		async content(event, trigger, player) {
			const { target } = event;
			const num = player.hp;
			if (!target.isIn() || !target.countCards("h") || num <= 0) return;
			const result = await player
				.choosePlayerCard(
					target,
					"h",
					[1, Math.min(target.countCards("h"), num)],
					"夙智",
					`展示${get.translation(target)}至多${get.cnNumber(num)}张手牌`
				)
				.set("ai", button => {
					const evt = get.event();
					const { player, target } = evt;
					const att = get.attitude(player, target);
					if (att === 0) return 0;
					const type = get.type2(button.link);
					const cards = target.getCards("hs", c => get.type2(c) === type && target.hasValueTarget(c));
					if ((cards.length > 0) ^ (att < 0)) {
						if (att < 0) return 1 + evt.getRand();
						return Math.max(...cards.map(c => target.getUseValue(c)));
					}
					return -1;
				})
				.forResult();
			if (result.bool && result.cards?.length) {
				await player.showCards(result.cards, `${get.translation(player)}对${get.translation(target)}发动了〖夙智〗`);
				if (target.isIn()) {
					target.addTempSkill(event.name + "_viewas");
					target.addGaintag(result.cards, "xu_suzhi_viewas");
				}
			}
			const card = get.autoViewAs({ name: "sha", isCard: true });
			if (target.isIn() && player.isIn() && target !== player && target.canUse(card, player, false)) {
				await target.useCard(card, player, false);
			}
		},
		ai: {
			order: 8,
			result: {
				target(player, target) {
					if (target === player) {
						return player.countCards("h", c => get.name(c) !== "sha") > 0 ? 0.5 : 0;
					}
					const att = get.attitude(player, target);
					if (att >= 0) return 0;
					if (player.hp <= 1 && !player.hasShan()) return 0;
					return -1.5;
				},
			},
		},
		subSkill: {
			viewas: {
				mod: {
					cardname(card) {
						if (get.itemtype(card) == "card" && card.hasGaintag("xu_suzhi_viewas")) {
							return "sha";
						}
					},
					cardnature(card) {
						if (get.itemtype(card) == "card" && card.hasGaintag("xu_suzhi_viewas")) {
							return false;
						}
					},
				},
				onremove(player) {
					player.removeGaintag("xu_suzhi_viewas");
				},
				charlotte: true,
				sub: true,
				sourceSkill: "xu_suzhi",
				_priority: 0,
			},
		},
	},
	xu_dangyi: {
		audio: "ext:虚界/audio:2",
		locked: true,
		forced: true,
		trigger: {
			source: "damageBegin1",
		},
		mark: true,
		marktext: "荡",
		intro: {
			content(storage, player) {
				const targets = [];
				player.getHistory("damage", evt => {
					if (evt.source) targets.add(evt.source);
				});
				if (targets.length) {
					return "你本回合对：" + get.translation(targets) + "造成的伤害+1";
				}
				return "本回合没有角色对你造成伤害";
			},
		},
		filter(event, player) {
			return Boolean(player.getHistory("damage", evt => evt.source === event.player).length);
		},
		async content(event, trigger, player) {
			trigger.num++;
			// 定义并应用旋转动画样式（广播给所有联机端）
			game.broadcastAll(function (player) {
				if (!document.getElementById("xu-dangyi-rotate-style")) {
					const style = document.createElement("style");
					style.id = "xu-dangyi-rotate-style";
					style.textContent = `
						@keyframes rotateEffect {
							0% { transform: rotate(0deg); }
							100% { transform: rotate(360deg); }
						}
						.rotating {
							animation: rotateEffect 0.1s linear infinite;
							border: 3px solid red !important;
							border-image: linear-gradient(45deg, red, blue, green) 1 !important;
							box-shadow: 0 0 10px 5px rgba(255, 0, 0, 0.5) !important;
						}
					`;
					document.head.appendChild(style);
				}
				player.classList.add("rotating");
				setTimeout(function () {
					player.classList.remove("rotating");
					player.style.border = "";
					player.style.boxShadow = "";
				}, 250);
			}, player);
		},
		ai: {
			threaten: 1.6,
		},
	},

	// 司马师 - 南德
	xu_sanshi: {
		frequent: true,
		trigger: {
			player: "damageEnd",
			global: "roundStart",
		},
		audio: "ext:虚界/audio:2",
		usable: 1,
		async content(event, trigger, player) {
			const num = game.countPlayer(),
				cards = [];
			//  cards.push(lib.card.ying.getYing(num));
			for (let i = 0; i < num; i++) {
				cards.push(game.createCard("ying", "spade", 1));
				cards[i].addGaintag("eternal_xu_sanshi");
			}
			game.broadcastAll(function () {
				lib.inpile.add("ying");
			});
			await game.cardsGotoPile(cards, () => {
				return ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length - 1)];
			});
			game.log(player, "往牌堆洗入" + get.cnNumber(cards.length) + "张【影】");
		},
		global: "xu_sanshi_noDisYing",
		subSkill: {
			noDisYing: {
				charlotte: true,
				mod: {
					cardDiscardable(card) {
						if (card.hasGaintag("eternal_xu_sanshi")) {
							return false;
						}
					},
					canBeDiscarded(card) {
						if (card.hasGaintag("eternal_xu_sanshi")) {
							return false;
						}
					},
				},
				sub: true,
				sourceSkill: "xu_sanshi",
				_priority: 0,
			},
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
	},
	xu_sixiao: {
		enable: ["chooseToUse", "chooseToRespond"],
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (!game.hasPlayer(i => i.countCards("h", i => i.name == "ying"))) {
				return false;
			}
			for (const i of lib.inpile) {
				if (event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event)) {
					return true;
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.inpileVCardList(info => ["basic", "trick"].includes(info[0])).filter(card => event.filterCard(get.autoViewAs({ name: card[2], nature: card[3] }, "unsure"), player, event));
				return ui.create.dialog("死效", [list, "vcard"]);
			},
			check(button) {
				if (get.event().getParent().type != "phase") {
					return 1;
				}
				return get.player().getUseValue({ name: button.link[2], nature: button.link[3] }, false);
			},
			prompt(links, player) {
				return "将一张牌当作" + (get.translation(links[0][3]) || "") + "【" + get.translation(links[0][2]) + "】使用";
			},
			backup(links, player) {
				var target = game.filterPlayer(i => i.countCards("h", i => i.name == "ying")).randomGet();
				if (!target) return false;
				var num = Math.floor(Math.random() * (target.countCards("h") - 1 + 1) + 1);
				var cardsx = target.getCards("h").randomGets(num);
				if (!cardsx) return false;
				player.showCards(cardsx, `${get.translation(player)}对${get.translation(target)}发动了〖死效〗`);
				var yings = cardsx.filter(i => i.name == "ying");
				var cards = target.getCards("h").filter(i => !cardsx.includes(i) && !yings.includes(i));
				if (cards.length && yings.length) {
					yings.addArray(cards);
				} else if (!yings.length) {
					yings.addArray(cardsx);
					player.addTempSkill("xu_sixiao_ban", "roundEnd");
				}
				var card = get.autoViewAs({ name: links[0][2], nature: links[0][3] }, yings);
				return {
					viewAs: card,
					yings: yings,
					target: target,
					filterCard: () => false,
					selectCard: -1,
					audio: "xu_sixiao",
					async precontent(event, trigger, player) {
						const list = [],
							cards = [];
						const yings = lib.skill.xu_sixiao_backup.yings,
							target = lib.skill.xu_sixiao_backup.target;
						if (yings.length) {
							cards.addArray(yings);
							list.push([player, yings]);
							if (target == player) {
								player.$throw(yings);
							}
						} else return;
						event.result.cards = cards;
						event.result._apply_args = { throw: false };
						game.loseAsync({
							lose_list: list,
						}).setContent("chooseToCompareLose");
					},
				};
			},
		},
		hiddenCard(player, name) {
			if (!lib.inpile.includes(name) || !["basic", "trick"].includes(get.type(name))) {
				return false;
			}
			return game.hasPlayer(i => i.countCards("h", i => i.name == "ying"));
		},
		ai: {
			order: 9.9,
			result: {
				player: 1,
			},
		},
		subSkill: {
			ban: {
				init(player, skill) {
					player.addSkillBlocker(skill);
					player.addTip(skill, "〖死效〗失效直至本轮结束");
				},
				onremove(player, skill) {
					player.removeSkillBlocker(skill);
					player.removeTip(skill);
				},
				charlotte: true,
				skillBlocker(skill, player) {
					return skill == "xu_sixiao";
				},
				mark: true,
				intro: {
					content(storage, player, skill) {
						return "你于本轮结束恢复此技能";
					},
				},
			},
		},
	},
	// 项羽 - 南德
	xu_pofu: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "drawEnd",
		},
		filter(event, player) {
			return event.getParent().name != "xu_pofu";
		},
		frequent: true,
		async content(event, trigger, player) {
			await player.draw(trigger.num).set("gaintag", ["xu_pofu"]);
			let cards = player.getCards("he").filter(i => i.hasGaintag("xu_pofu"));
			await player.addShownCards(cards, "visible_xu_pofu");
			await player.removeGaintag(event.name);
			player.when({ source: "damageSource" }).then(() => {
				let cards = player.getCards("he").filter(i => i.hasGaintag("visible_xu_pofu"));
				if (cards.length) {
					player.hideShownCards([cards]);
					player.recover();
				}
			});
		},
		init(player) {
			lib.translate["visible_xu_pofu"] = "破釜";
		},
		ai: {
			order: 8,
			result: {
				player: 1,
			},
		},
		group: "xu_pofu_shown",
		subSkill: {
			shown: {
				trigger: {
					player: ["loseAfter", "compare"],
					global: ["equipAfter", "addJudgeAfter", "loseAsyncAfter", "addToExpansionAfter"],
					target: "compare",
				},
				filter(event, player, name) {
					if (event.name !== "damage") {
						if (event.name == "compare") {
							if (player == event.player) {
								if (event.iwhile > 0) {
									return false;
								}
								return event.card1.hasGaintag("visible_xu_pofu");
							}
							return event.card2.hasGaintag("visible_xu_pofu");
						}
						if (event.name != "equip" && !event.visible) {
							return false;
						}

						const evt = event.getl(player);
						if (!evt || !evt.hs || !evt.hs.length) {
							return false;
						}
						if (event.name == "lose") {
							for (var i in event.gaintag_map) {
								if (event.gaintag_map[i].includes("visible_xu_pofu")) {
									return true;
								}
							}
							return false;
						}
						return player.hasHistory("lose", evt => {
							if (event != evt.getParent()) {
								return false;
							}
							for (var i in evt.gaintag_map) {
								if (evt.gaintag_map[i].includes("visible_xu_pofu")) {
									return true;
								}
							}
							return false;
						});
					}

					return player.hasCard(function (card) {
						return get.is.shownCard(card);
					}, "h");
				},
				whiteListFilter: [null, null],
				forced: true,
				locked: true,
				async content(event, trigger, player) {
					if (trigger.name !== "damage") {
						if (trigger.delay === false) {
							game.delayx();
						}
						game.log(player, "触发了", "#g毒【决斗】", "的效果");
						let num = 0;
						for (var i in trigger.gaintag_map) {
							if (trigger.gaintag_map[i].includes("visible_xu_pofu")) {
								num++;
							}
						}
						player.loseHp(num).type = "du";
					} else {
						let cards = player.getCards("he").filter(i => i.hasGaintag("visible_xu_pofu"));
						if (cards.length) {
							player.hideShownCards(cards);
							player.recover();
						}
					}
				},
				mod: {
					cardname(card, player) {
						if (get.itemtype(card) == "card" && card.hasGaintag("visible_xu_pofu")) {
							return "juedou";
						}
					},
				},
				charlotte: true,
				sub: true,
				sourceSkill: "xu_pofu",
				_priority: 0,
			},
		},
	},
	xu_yuxi: {
		audio: "ext:虚界/audio:2",
		trigger: {
			source: "damageBegin3",
			player: "damageBegin4",
		},
		filter(event, player, name) {
			if (name == "damageBegin3") {
				if (!event.player.isIn()) {
					return false;
				}
			} else {
				if (!event.source || !event.source.isIn()) {
					return false;
				}
			}
			return event.player.countCards("h");
		},
		async cost(event, trigger, player) {
			const target = event.triggername == "damageBegin3" ? trigger.player : trigger.source;
			event.result = await player
				.choosePlayerCard("h", target, "驭袭：请获得" + get.translation(target) + "的一张牌")
				.set("ai", button => {
					const { player, target } = get.event(),
						att = get.attitude(player, target);
					return att;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			await player.gain(event.cards, "gain2").gaintag.add(event.name);
			player.addSkill(event.name + "_effect");
		},
		ai: {
			order: 8.7,
			result: {
				player: 1,
			},
		},
		subSkill: {
			effect: {
				charlotte: true,
				/*trigger: {
                player: "useCard1",
            },
            filter(event, player) {
            if(get.color(event.card,player)!='black')return false
                return (
                    event.addCount !== false &&
                    player.hasHistory("lose", evt => {
                        return (evt.relatedEvent || evt.getParent()) == event && evt.hs.length && Object.values(evt.gaintag_map).flat().includes("xu_yuxi");
                    })
                );
            },
            forced: true,
            popup: false,
            async content(event, trigger, player) {
                trigger.addCount = false;
                const stat = player.getStat().card,
                    name = trigger.card.name;
                if (typeof stat[name] == "number") {
                    stat[name]--;
                }
                game.log(trigger.card, "不计入次数");
            },*/
				mod: {
					cardname(card, player) {
						if (get.itemtype(card) == "card" && get.color(card, player) == "red" && card.hasGaintag("xu_yuxi")) {
							return "sha";
						}
					},
					/*cardUsable(card,player) {
                    if (get.number(card) === "unsure" || card.cards?.some(card => get.color(card,player)=='black'&&card.hasGaintag("xu_yuxi"))) {
                        return Infinity;
                    }
                },*/
					targetInRange(card, player, target) {
						if (get.color(card, player) === "red" && (get.number(card) === "unsure" || card.cards?.some(card => card.hasGaintag("xu_yuxi")))) return true;
					},
				},
				sub: true,
				sourceSkill: "dcyuxi",
				_priority: 0,
			},
		},
	},
	xu_porong: {
		audio: "ext:虚界/audio:2",
		comboSkill: true,
		mod: {
			aiOrder(player, card, num) {
				if (typeof card == "object") {
					const evt = lib.skill.dcjianying.getLastUsed(player);
					if (evt?.card && get.type(evt.card, player) == "equip" && !evt.xu_porong && get.name(card, player) == "sha") {
						return num + 10;
					}
				}
			},
		},
		trigger: { player: "useCard" },
		filter(event, player) {
			if (event.card.name != "sha") {
				return false;
			}
			const evt = lib.skill.dcjianying.getLastUsed(player, event);
			if (!evt || !evt.card || evt.xu_porong) {
				return false;
			}
			return get.type(evt.card, player) == "equip";
		},
		locked: false,
		check(event, player) {
			if (event.targets.reduce((sum, target) => sum + get.effect(target, event.card, player, player), 0) > 0) {
				return true;
			}
			return false;
		},
		async content(event, trigger, player) {
			const { targets, name } = event;
			trigger.addCount = false;
			const stat = player.getStat().card;
			if (typeof stat[trigger.card.name] == "number") {
				stat[trigger.card.name]--;
			}
			game.log(trigger.card, "因为〖破戎〗不计入次数");
			player
				.when({ source: "damageSource" })
				.filter(evt => evt.card && evt.card == trigger.card && evt.player?.isIn())
				.step(async (evt, trigger, player) => {
					await trigger.player.addTempSkill("xu_porong_effect", "roundEnd");
					await player.addTempSkill("xu_porong_use", "roundEnd");
					player.markAuto("xu_porong_use", trigger.player);
					if (trigger.player.countCards("e")) {
						const result = await player
							.choosePlayerCard("e", trigger.player, "破戎：请获得" + get.translation(trigger.player) + "的一张牌")
							.set("ai", button => {
								const { player, target } = get.event(),
									att = get.attitude(player, target);
								return att;
							})
							.forResult();
						if (result?.bool) {
							trigger.player.$throw(result.cards);
							result.cards.forEach(i => {
								i.fix();
								i.remove();
								i.destroyed = true;
							});
							await trigger.player.lose(result.cards, ui.special);
							game.log(result.cards, "被销毁了");
						}
					}
				});
			trigger.set(name, true);
			trigger.effectCount++;
		},
		init(player, skill) {
			player.addSkill(skill + "_mark");
		},
		onremove(player, skill) {
			player.removeSkill(skill + "_mark");
		},
		ai: {
			directHit_ai: true,
			skillTagFilter(player, tag, arg) {
				if (!arg?.card || get.name(arg.card) !== "sha") {
					return;
				}
				const evt = lib.skill.dcjianying.getLastUsed(player);
				return evt?.card && get.type(evt.card, player) == "equip" && !evt.xu_porong;
			},
		},
		subSkill: {
			use: {
				trigger: {
					player: "useCardToPlayer",
				},
				silent: true,
				charlotte: true,
				onremove: true,
				intro: {
					content: "players",
				},
				filter(event, player) {
					if (!event.isFirstTarget) return false;
					return event.card?.name == "sha" && event.targets?.some(i => !player.getStorage("xu_porong_use").includes(i));
				},
				async content(event, trigger, player) {
					const targets = game.filterPlayer(target => player.getStorage("xu_porong_use").includes(target));
					if (targets.length) {
						trigger.targets.addArray(targets);
						game.log(targets, "成为了", trigger.card, "的额外目标");
					}
				},
			},
			effect: {
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					content: "你不可使用【闪】",
				},
				mod: {
					cardEnabled(card) {
						if (card.name == "shan") {
							return false;
						}
					},
				},
			},
			mark: {
				init(player, skill) {
					const evt = lib.skill.dcjianying.getLastUsed(player);
					if (evt?.card && get.type(evt.card, player) == "equip" && !evt[skill]) {
						player.addTip(skill, "破戎 可连击");
					}
				},
				onremove(player, skill) {
					player.removeTip(skill);
				},
				charlotte: true,
				trigger: { player: ["useCard1", "useCardAfter"] },
				forced: true,
				popup: false,
				firstDo: true,
				async content(event, trigger, player) {
					if (event.triggername == "useCard1") {
						if (get.type(trigger.card, player) == "equip") {
							player.addTip("xu_porong", "破戎 可连击");
						} else {
							player.removeTip("xu_porong");
						}
					} else if (trigger.xu_porong) {
						player.removeTip("xu_porong");
					}
				},
			},
		},
	},
	xu_feizhi: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseChange",
		},
		filter(event, player) {
			const phaseName = event.phaseList?.[event.num];
			if (!phaseName) return false;
			if (!player.hasSkill("xu_feizhi_phase") && !phaseName.startsWith("phaseZhunbei")) {
				return false;
			}
			const card = get.autoViewAs({ name: "guohe", isCard: true });
			return player.hasUseTarget(card);
		},
		check(event, player) {
			const card = get.autoViewAs({ name: "guohe", isCard: true });
			const phaseName = event.phaseList?.[event.num] || "";
			const isFull = lib.config.extension_虚界_xu_dengai == "false";
			const validTargets = game.filterPlayer(t => player.canUse(card, t) && get.effect(t, card, player, player) > 0);
			if (!validTargets.length) return false;
			// 存在装备区或判定区有非基本牌的敌方目标时，拆牌稳定触发连拆而不结束回合
			if (validTargets.some(t => t.countDiscardableCards(player, "e") > 0 || (get.attitude(player, t) > 0 && t.countDiscardableCards(player, "j") > 0))) {
				return true;
			}
			// 结束阶段或手牌未超上限的弃牌阶段，结束回合几乎无代价
			if (phaseName.startsWith("phaseJieshu") || (phaseName.startsWith("phaseDiscard") && player.countCards("h") <= player.getHandcardLimit())) {
				return true;
			}
			// 完全体模式下，结束回合可在目标回合结束后获得伤害牌并执行额外出牌阶段
			if (isFull && validTargets.some(t => get.attitude(player, t) < 0)) {
				return true;
			}
			return false;
		},
		prompt2(event, player) {
			const isFull = lib.config.extension_虚界_xu_dengai == "false";
			return isFull
				? "视为使用一张【过河拆桥】；若未弃置非基本牌，结束本回合并于其回合结束后获得一张伤害牌并执行一个出牌阶段；否则本回合此技能改为每阶段开始时发动"
				: "视为使用一张【过河拆桥】；若未弃置非基本牌，结束本回合；否则本回合此技能改为每阶段开始时发动";
		},
		async content(event, trigger, player) {
			const card = get.autoViewAs({ name: "guohe", isCard: true });
			const result = await player
				.chooseUseTarget(card, true)
				.set("ai", target => {
					const me = get.player();
					const eff = get.effect(target, get.event().card, me, me);
					if (eff <= 0) return eff;
					// 优先拆装备区有牌的目标，稳定弃置非基本牌避免中断回合
					return eff + (target.countDiscardableCards(me, "e") > 0 ? 4 : 0);
				})
				.forResult();
			if (!result?.bool) return;
			// 精准检测本次【过河拆桥】是否弃置了非基本牌（排除无懈可击等非弃置失牌）
			const discardedNonBasic = game.hasPlayer2(current =>
				current.hasHistory("lose", evt => {
					if (evt.type !== "discard") return false;
					const useEvt = evt.getParent("useCard");
					return useEvt && useEvt.getParent("xu_feizhi") === event && evt.cards2?.some(c => get.type(c) !== "basic");
				})
			);
			if (discardedNonBasic) {
				player.addTempSkill("xu_feizhi_phase", "phaseEnd");
			} else {
				if (lib.config.extension_虚界_xu_dengai == "false" && result.targets?.length) {
					const target = result.targets[0];
					if (target && target.isIn()) {
						target.addSkill("xu_feizhi_use");
						target.markAuto("xu_feizhi_use", [player]);
					}
				}
				const evt = event.getParent("phase", true);
				if (evt) {
					game.log(player, "结束了回合");
					evt.num = evt.phaseList.length;
					evt.goto(11);
				}
			}
		},
		subSkill: {
			phase: {
				charlotte: true,
				mark: true,
				marktext: "挚",
				intro: {
					content: "本回合〖飞挚〗的发动时机已改为“每阶段开始时”",
				},
				sub: true,
				sourceSkill: "xu_feizhi",
			},
			use: {
				audio: "xu_feizhi",
				charlotte: true,
				forced: true,
				mark: true,
				marktext: "挚",
				intro: {
					markcount: () => false,
					content(storage) {
						return `本角色回合结束后，${get.translation(storage)}将获得一张伤害牌并执行一个出牌阶段`;
					},
				},
				trigger: {
					player: "phaseAfter",
				},
				filter(event, player) {
					return (player.getStorage("xu_feizhi_use") || []).some(p => p && p.isIn());
				},
				async content(event, trigger, player) {
					const sources = (player.getStorage("xu_feizhi_use") || []).filter(p => p && p.isIn());
					player.removeSkill("xu_feizhi_use");
					for (const source of sources) {
						if (!source.isIn()) continue;
						const card = get.cardPile2(c => get.is.damageCard(c));
						if (card) {
							await source.gain(card, "gain2");
						}
						if (source.isIn()) {
							await source.phaseUse();
						}
					}
				},
				onremove(player) {
					delete player.storage.xu_feizhi_use;
					player.unmarkSkill("xu_feizhi_use");
				},
				sub: true,
				sourceSkill: "xu_feizhi",
			},
		},
		ai: {
			threaten: 1.5,
		},
	},
	xu_taishi: {
		audio: "ext:虚界/audio:3",
		trigger: {
			global: "phaseEnd",
		},
		filter(event, player) {
			const arr = player.getStorage("xu_taishi_phase");
			const hp = arr.length > 0 ? arr[arr.length - 1] : 0;
			let hpy = hp - player.countMark("xu_taishi_m");
			if (hpy < 0) hpy = 0;
			const hpx = player.getHp();
			return hpy - hpx != 0 && hpy != 0;
		},
		async content(event, trigger, player) {
			const arr = player.getStorage("xu_taishi_phase");
			const hp = arr?.length > 0 ? arr[arr.length - 1] : 0;
			let hpy = hp - player.countMark("xu_taishi_m");
			const hpx = player.getHp();
			let numx = 0;
			let all = player.getAllHistory("damage");
			if (all.length) {
				numx += all[all.length - 1].num;
			}
			/*		const evts = game.getAllGlobalHistory("everything", evt => {
                if (evt.name != "damage" || evt.player != player) {
                    return false;
                }                
                return true
                })
                if(evts.length>1){
                evts[evts.length-2]
}*/
			/*	let history = game.getAllGlobalHistory("everything");
        for (let i = history.length - 2; i >= 0; i--) {
            const evt = history[i];
           if (evt != event || evt.player == player) {
numx+=evt[i].damage.length
break
}
            }*/
			if (player.maxHp < hpy) await player.gainMaxHp(hpy - player.maxHp);
			await player.changeHp(hpy - hpx);
			if (hpy > hpx) {
				if (numx > 0) {
					player.addMark("xu_taishi_m", numx, false);
					game.log("〖泰势〗X的值减少" + numx + "点");
				}
			} else if (hpy < hpx) {
				let num = hpx - hpy;
				while (num--) {
					await player.draw(3);
				}
			}
		},
		group: ["xu_taishi_phase", "xu_taishi_dying"],
		subSkill: {
			dying: {
				trigger: {
					global: "dyingAfter",
				},
				audio: "xu_taishi",
				filter(event, player) {
					return lib.config.extension_虚界_xu_caoren == "false" && event.player.isIn();
				},
				async content(event, trigger, player) {
					const findEquipCard = slot => {
						const find = card => get.type(card, null, false) == "equip" && (!slot || get.subtype(card) == slot);
						return get.cardPile2(find, "random") || get.discardPile(find, "random");
					};
					const emptySlots = Array.from({ length: 5 }, (_, i) => i + 1)
						.filter(i => player.hasEmptySlot(i))
						.map(i => "equip" + i);
					let card = null;
					if (emptySlots.length > 0) {
						for (const slot of emptySlots) {
							card = findEquipCard(slot);
							if (card) break;
						}
					}
					if (!card) {
						card = findEquipCard();
					}
					if (!card) {
						return;
					}
					if (player.hasUseTarget(card)) {
						await player.chooseUseTarget(card, true);
					}
				},
				ai: {
					order: 7.8,
					result: {
						player: 1,
					},
				},
			},
			mark: {
				charlotte: true,
				onremove(player, skill) {
					player.clearMark("xu_taishi_m", false);
				},
			},
			phase: {
				silent: true,
				charlotte: true,
				firstDo: true,
				onremove: true,
				trigger: {
					global: "phaseBegin",
				},
				intro: {
					markcount(storage, player) {
						const arr = storage;
						let num = arr?.length > 0 ? arr[arr.length - 1] : 0;
						let numx = num - player.countMark("xu_taishi_m");
						if (numx < 0) numx = 0;
						return numx;
					},
					content(storage, player) {
						const arr = storage;
						let num = arr?.length > 0 ? arr[arr.length - 1] : 0;
						let numx = num - player.countMark("xu_taishi_m");
						if (numx < 0) numx = 0;
						return "回合开始时的体力：" + numx + "（" + player.countMark("xu_taishi_m") + "）";
					},
				},
				async content(event, trigger, player) {
					player.addTempSkill("xu_taishi_mark", "roundEnd");
					player.when("phaseAfter").then(() => {
						delete player.storage.xu_taishi_phase;
						player.update();
					});
					player.markAuto("xu_taishi_phase", player.hp);
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_qiongze: {
		audio: "ext:虚界/audio:2",
		group: "xu_qiongze_round",
		enable: "phaseUse",
		usable: 1,
		chooseButton: {
			dialog(event, player) {
				const dialog = ui.create.dialog("穷泽：你可以选择一项", "hidden");
				dialog.add([
					[
						["hp", "摸体力值张牌"],
						["maxhp", "摸体力上限张牌"],
					],
					"textbutton",
				]);
				return dialog;
			},
			filter(button) {
				const player = get.player();
				if (button.link == "hp") {
					if (player.getStorage("xu_qiongze").includes(button.link)) {
						return false;
					}
				}
				if (button.link == "maxhp") {
					if (player.getStorage("xu_qiongze").includes(button.link)) {
						return false;
					}
				}
				return true;
			},
			check(button) {
				const player = get.player();
				return 3;
			},
			backup(links) {
				return {
					audio: "xu_qiongze",
					filterCard: () => false,
					selectCard: -1,
					pos: links[0],
					filterTarget: () => false,
					selectTarget: -1,
					async content(event, trigger, player) {
						const position = lib.skill.xu_qiongze_backup.pos;
						if (player.getStorage("xu_qiongze").length == 1) delete player.storage.xu_qiongze;
						player.markAuto("xu_qiongze", position);
						if (position === "hp") {
							await player.draw(player.hp);
							if (player.hp < player.maxHp) {
								await player.recover(player.maxHp - player.hp);
							}
						} else {
							await player.draw(player.maxHp);
							if (player.maxHp > player.hp) {
								await player.loseMaxHp(player.maxHp - player.hp);
							}
						}
						let num = game.getGlobalHistory("changeHp", evt => evt.getParent().name == "recover" && evt.getParent(2) == event && evt.player == player).reduce((sum, evt) => sum + evt.num, 0),
							num1 = game.getGlobalHistory("everything", evt => evt.name == "loseMaxHp" && evt.getParent(event.name) == event && evt.player == player).reduce((sum, evt) => sum + evt.num, 0);
						if (num > 0) {
							await player.chooseToDiscard("he", num, true);
						}
						if (num1 > 0) {
							let numd = num1;
							if (numd > 0) {
								while (numd) {
									const result = await player
										.chooseNumbers(get.prompt(event.name), [{ prompt: "请选择你要分配的伤害值", min: 1, max: numd }], true)
										.set("processAI", () => {
											const player = get.player();
											const { numd } = get.event();
											const num = Math.floor(Math.random() * (numd - 1 + 1) + 1);
											return [num];
										})
										.set("numd", numd)
										.forResult();
									const numx = result.numbers[0];
									numd -= numx;
									const result1 = await player
										.chooseTarget("选择分配" + get.cnNumber(numx) + "点伤害")
										.set("ai", target => {
											const player = get.player();
											return get.attitude(player, target) <= 0;
										})
										.forResult();
									if (result1.bool) {
										await result1.targets[0].damage(numx, player);
									} else break;
								}
							}
						}
					},
				};
			},
			prompt(links) {
				return `点击“确定”，从${links[0] === "hp" ? "摸体力值张牌" : "摸体力上限张牌"}`;
			},
		},
		subSkill: {
			backup: {
				sub: true,
				sourceSkill: "xu_qiongze",
				_priority: 0,
			},
			round: {
				trigger: {
					global: "roundEnd",
				},
				filter(event, player) {
					if (lib.config.extension_虚界_xu_jiangwei != "false") return false;
					return player.getHp() == 1;
				},
				audio: "xu_qiongze",
				async cost(event, trigger, player) {
					const num = Math.max(1, Math.abs(player.getDamagedHp() - player.countCards("h")));
					event.result = await player
						.chooseTarget(get.prompt(event.name.slice(0, -5)), "对一名其他角色造成" + get.cnNumber(num) + "点火焰伤害", (card, player, target) => {
							return target !== player;
						})
						.set("ai", target => {
							const player = get.event().player,
								att = get.attitude(player, target);
							if (att > 0) {
								return 0;
							}
							return get.damageEffect(target, player, player, "fire");
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const num = Math.max(1, Math.abs(player.getDamagedHp() - player.countCards("h")));
					await event.targets[0].damage(num, "fire");
					await player.removeSkills("xu_qiongze");
					if (
						game.getGlobalHistory("everything", evt => {
							if (evt.name != "die" || evt.player != event.targets[0]) {
								return false;
							}
							return evt.reason?.getParent(event.name) == event;
						}).length > 0
					) {
						await player.addSkills("xu_qiongze");
					}
				},
				ai: {
					order: 8.8,
					result: {
						player: 1,
					},
				},
			},
		},
		ai: {
			order: 10,
			threaten: 2.9,
			result: {
				player: 1,
			},
		},
	},
	xu_zundao: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseUseEnd",
		},
		filter(event, player) {
			let num = 0;
			if (!player.hasHistory("sourceDamage", evt => evt.num > 0 && evt.getParent("phaseUse") == event)) {
				num++;
			}
			if (!player.hasHistory("gain", evt => evt.getParent("phaseUse") == event)) {
				num++;
			}
			if (!player.hasHistory("lose", evt => evt.getParent("phaseUse") == event)) {
				num++;
			}
			return num > 0;
		},
		prompt2: (event, player) => {
			let num = 0;
			if (!player.hasHistory("sourceDamage", evt => evt.num > 0 && evt.getParent("phaseUse") == event)) {
				num++;
			}
			if (!player.hasHistory("gain", evt => evt.getParent("phaseUse") == event)) {
				num++;
			}
			if (!player.hasHistory("lose", evt => evt.getParent("phaseUse") == event)) {
				num++;
			}
			return "你可从牌堆顶获得" + get.cnNumber(num) + "张牌";
		},
		async content(event, trigger, player) {
			let num = 0;
			for (const phase of lib.phaseName) {
				const evtx = event.getParent(phase);
				if (evtx?.name === phase) {
					if (!player.hasHistory("sourceDamage", evt => evt.num > 0 && evt.getParent(phase)?.name == phase)) {
						num++;
					}
					if (!player.hasHistory("gain", evt => evt.getParent(phase)?.name == phase)) {
						num++;
					}
					if (!player.hasHistory("lose", evt => evt.getParent(phase)?.name == phase)) {
						num++;
					}
				}
			}
			while (num--) {
				await player.gain(get.cards(1), "gain2");
			}
		},
		ai: {
			order: 7.7,
			result: {
				player: 1,
			},
		},
	},
	xu_lvzuo: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "phaseBegin",
		},
		filter(event, player) {
			return event.player != player && player.countCards("he");
		},
		async cost(event, trigger, player) {
			event.result = player
				.chooseToGive(trigger.player, [1, 3], "he")
				.set("ai", get.unuseful)
				.set("prompt", "履佐：你可以交给" + get.translation(trigger.player) + "至多三张牌")
				.forResult();
		},
		async content(event, trigger, player) {
			const num = event.cards.length;
			if (num > 0) {
				await trigger.player.addTempSkill(event.name + "_use");
			}
			if (num > 1) {
				await trigger.player.addTempSkill(event.name + "_damage");
			}
			if (num > 2) {
				await trigger.player.addTempSkill(event.name + "_lose");
			}
		},
		subSkill: {
			use: {
				charlotte: true,
				mark: true,
				onremove: true,
				intro: {
					content(storage, player) {
						let str = [],
							str1 = [];
						if (player.hasSkill("xu_lvzuo_damage")) str = "<br><li>不可获得牌";
						if (player.hasSkill("xu_lvzuo_lose")) str1 = "<br><li>不可弃置牌";
						return "<li>不可使用黑色牌" + str + str1;
					},
				},
				mod: {
					cardEnabled(card, player) {
						if (get.color(card) == "black") {
							return false;
						}
					},
					wuxieEnabled(card, player, target, current) {
						const wuxies = current.getCards("hs", "wuxie");
						if (wuxies.length && wuxies.every(c => game.checkMod(c, current, "unchanged", "cardEnabled", current) === false)) {
							const skills = current.getSkills("invisible").concat(lib.skill.global);
							game.expandSkills(skills);
							const hasSkillWuxie = skills.some(s => {
								const ifo = get.info(s);
								if (!ifo) return false;
								if (typeof ifo.hiddenWuxie == "function" && ifo.hiddenWuxie(current)) return true;
								if (ifo.viewAs && typeof ifo.viewAs != "function" && ifo.viewAs.name == "wuxie") return !ifo.viewAsFilter || ifo.viewAsFilter(current);
								return typeof ifo.hiddenCard == "function" && ifo.hiddenCard(current, "wuxie");
							});
							if (!hasSkillWuxie) return false;
						}
					},
					wuxieJudgeEnabled(card, target, current) {
						const wuxies = current.getCards("hs", "wuxie");
						if (wuxies.length && wuxies.every(c => game.checkMod(c, current, "unchanged", "cardEnabled", current) === false)) {
							const skills = current.getSkills("invisible").concat(lib.skill.global);
							game.expandSkills(skills);
							const hasSkillWuxie = skills.some(s => {
								const ifo = get.info(s);
								if (!ifo) return false;
								if (typeof ifo.hiddenWuxie == "function" && ifo.hiddenWuxie(current)) return true;
								if (ifo.viewAs && typeof ifo.viewAs != "function" && ifo.viewAs.name == "wuxie") return !ifo.viewAsFilter || ifo.viewAsFilter(current);
								return typeof ifo.hiddenCard == "function" && ifo.hiddenCard(current, "wuxie");
							});
							if (!hasSkillWuxie) return false;
						}
					},
				},
			},
			damage: {
				trigger: {
					player: "gainBefore",
				},
				silent: true,
				charlotte: true,
				async content(event, trigger, player) {
					trigger.cancel();
				},
			},
			lose: {
				charlotte: true,
				mod: {
					cardDiscardable: () => false,
					canBeDiscarded: () => false,
				},
			},
		},
		ai: {
			order: 8.8,
			result: {
				target: -1,
			},
		},
	},
	xu_guyi: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "phaseEnd",
		},
		filter(event, player) {
			return player.hasHistory("damage", evt => evt.num > 0);
		},
		async cost(event, trigger, player) {
			const choiceList = ["交给" + get.translation(player) + "一张【桃】", "视为对" + get.translation(player) + "使用一张【决斗】"];
			const choices = ["选项一", "选项二"];
			if (!_status.currentPhase?.countCards("hs", i => i.name == "tao")) {
				choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
				choices.remove("选项一");
			}
			if (!_status.currentPhase?.canUse({ name: "juedou", isCard: true }, player)) {
				choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
				choices.remove("选项二");
			}
			if (!choices.length) return;
			event.result = await _status.currentPhase
				.chooseControl()
				.set("controls", choices)
				.set("choiceList", choiceList)
				.set("prompt", "请选择一项")
				.set("ai", () => {
					var choices = _status.event.controls.slice();
					return choices.randomGet();
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = _status.currentPhase;
			if (event.control == "选项一") {
				await target
					.chooseToGive(player, "he", true, (card, player) => card.name == "tao")
					.set("ai", get.unuseful)
					.set("prompt", "请交给" + get.translation(player) + "一张【桃】");
			} else {
				const card = get.autoViewAs({ name: "juedou", isCard: true });
				if (target.hasUseTarget(card)) {
					await target.useCard(card, player);
					if (player.hasHistory("sourceDamage", evt => evt.getParent(3) == event) && target.isIn()) {
						await target.addSkills(event.name + "_use");
					} else {
						const card = get.cardPile(function (card) {
							return card.name == "sha";
						});
						if (card) {
							await player.gain(card, "draw");
						} else {
							player.chat("不是哥们，杀呢");
						}
					}
				}
			}
		},
		subSkill: {
			use: {
				audio: "xu_guyi",
				trigger: {
					global: "phaseEnd",
				},
				locked: false,
				forced: true,
				filter(event, player) {
					return player.hasHistory("damage", evt => evt.num > 0);
				},
				async content(event, trigger, player) {
					const target = _status.currentPhase;
					const card = get.autoViewAs({ name: "juedou", isCard: true });
					if (target.hasUseTarget(card)) {
						await target.useCard(card, player);
						player.removeSkills(event.name);
					}
				},
			},
		},
		ai: {
			order: 9.8,
			result: {
				player: 1,
			},
		},
	},
	xu_xinghuo: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			return player != target;
		},
		selectTarget: -1,
		multitarget: true,
		multiline: true,
		async content(event, trigger, player) {
			player.addTempSkill(event.name + "_mark", { player: "phaseChange" });
			while (event.targets.length) {
				const target = event.targets.shift();
				const result = await target
					.chooseToGive(player, "he")
					.set("ai", card => 3.49 - get.value(card))
					.set("prompt", "请交给" + get.translation(player) + "一张牌")
					.forResult();
				if (!result.bool) {
					player.markAuto(event.name, target);
				} else {
					player.markAuto(event.name + "_card", result.cards);
				}
			}
			if (!player.getStorage(event.name).length || player.getStorage(event.name).length == game.filterPlayer(i => i != player).length) return;
			if (player.getStorage(event.name + "_card").length) {
				const card = get.autoViewAs({ name: "nanman" }, player.getStorage(event.name + "_card"));
				const targets = game.filterPlayer(i => player.getStorage("xu_xinghuo").includes(i));
				const next = player.useCard(card, player.getStorage(event.name + "_card"), targets);
				await next;
				let num = player.getHistory("sourceDamage", evt => evt.getParent(3) == event && evt.card == next.card).reduce((sum, evt) => sum + evt.num, 0);
				if (num > 0) {
					let cards = next.card.cards;
					while (num--) {
						if (cards.length) {
							const result = await player
								.chooseCardButton("兴祸:请选择获得一张牌", cards)
								.set("ai", button => get.player().getUseValue(button.link))
								.forResult();
							if (result.links) {
								cards.remove(result.links[0]);
								await player.gain(result.links[0], "gain2");
							}
						}
					}
				}
			}
		},
		ai: {
			order: 7.4,
			result: {
				player: 1,
			},
		},
		subSkill: {
			mark: {
				charlotte: true,
				onremove(player, skill) {
					delete player.storage.xu_xinghuo;
					delete player.storage.xu_xinghuo_card;
				},
			},
		},
	},
	// 诸葛亮 - 南德
	xu_chushan: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "roundStart",
			player: "damageEnd",
			source: "damageSource",
		},
		filter(event, player, name) {
			if (event.name === "damage") {
				const evt = name === "damageSource" ? "sourceDamage" : "damage";
				return player.getRoundHistory(evt).indexOf(event) == 0;
			}
			return true;
		},
		forced: true,
		locked: true,
		mark: true,
		intro: {
			content(event, player) {
				const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
				const currentSkills = player.getStorage("xu_chushan_current_skills") || {};
				const selected = player.getStorage("xu_chushan_selected");
				const chumouState = player.getStorage("xu_chushan_chumou") || {};

				let displayText = "";

				// 检查是否处于出谋状态
				const isChumouActive = chumouState && Object.keys(chumouState).length > 0;

				if (!selected || Object.keys(hpCharMap).length === 0) {
					displayText = "尚未选择武将";
					return displayText;
				}

				const currentHp = player.hp;

				if (isChumouActive) {
					// 出谋状态下的显示
					displayText = "出谋状态：<br/>";
					displayText += `🎯 已获得所有技能<br/>`;

					// 显示所有出谋的武将
					if (chumouState.allChars && chumouState.allChars.length > 0) {
						displayText += `<br/>出谋武将：<br/>`;
						for (const charName of chumouState.allChars) {
							const charDisplayName = get.translation(charName) || charName;
							displayText += `✅ ${charDisplayName}<br/>`;
						}
					}

					// 显示当前获得的技能
					if (chumouState.allSkills && chumouState.allSkills.length > 0) {
						displayText += `<br/>当前获得技能：<br/>`;

						// 按武将分组显示技能
						const charSkills = {};
						for (const [hp, charName] of Object.entries(chumouState.originalHpCharMap || {})) {
							const skills = lib.character[charName] ? lib.character[charName][3] || [] : [];
							charSkills[charName] = skills;
						}

						for (const [charName, skills] of Object.entries(charSkills)) {
							if (skills.length > 0) {
								const charDisplayName = get.translation(charName) || charName;
								displayText += `${charDisplayName}：`;
								const skillNames = skills.map(skill => get.translation(skill) || skill).join("、");
								displayText += skillNames + "<br/>";
							}
						}
					}

					displayText += `<br/>当前勾玉：${currentHp}`;
					displayText += `<br/><br/>💡 效果：有角色死亡时失去所有出谋技能`;
				} else {
					// 正常出山状态显示
					displayText = "出山状态：<br/>";

					for (const [hp, charName] of Object.entries(hpCharMap)) {
						const numHp = parseInt(hp);
						const isActivated = currentSkills[hp] === charName;
						const isCurrentHp = currentHp === numHp;

						let status = "";
						if (isActivated) {
							status = "✅已激活";
						} else if (isCurrentHp) {
							status = "🎯待激活";
						} else {
							status = "⏳未激活";
						}

						const charDisplayName = get.translation(charName) || charName;
						const hpIndicator = isCurrentHp ? `【${hp}】` : hp;

						displayText += `第${hpIndicator}个勾玉：${charDisplayName} (${status})<br/>`;
					}

					displayText += `<br/>当前勾玉：${currentHp}`;

					const activatedSkills = Object.values(currentSkills);
					if (activatedSkills.length > 0) {
						displayText += `<br/><br/>当前获得技能：`;

						for (const charName of activatedSkills) {
							const charDisplayName = get.translation(charName) || charName;
							const skills = lib.character[charName] ? lib.character[charName][3] || [] : [];

							if (skills.length > 0) {
								displayText += `<br/>${charDisplayName}：`;
								const skillNames = skills.map(skill => get.translation(skill) || skill).join("、");
								displayText += skillNames;
							}
						}
					} else {
						const hasPendingActivation = Object.keys(hpCharMap).some(hp => parseInt(hp) === currentHp && !currentSkills[hp]);

						if (hasPendingActivation) {
							displayText += `<br/><br/>🎯 当前勾玉有对应武将，满足条件即可激活`;
						} else {
							displayText += `<br/><br/>尚未获得任何技能`;
						}
					}
				}

				return displayText;
			},
			markcount: (content, player) => {
				const currentSkills = player.getStorage("xu_chushan_current_skills") || {};
				const chumouState = player.getStorage("xu_chushan_chumou") || {};

				// 如果在出谋状态，标记数量为出谋武将的数量
				if (chumouState && Object.keys(chumouState).length > 0) {
					return chumouState.allChars ? chumouState.allChars.length : 0;
				}

				// 正常状态下为激活技能数量
				return Object.keys(currentSkills).length;
			},
		},
		async content(event, trigger, player) {
			// 第一次触发，进行选择
			let list = [];

			if (_status.characterlist) {
				list = _status.characterlist.filter(name => lib.character[name]);
			} else if (_status.connectMode) {
				list = get.charactersOL(i => lib.character[i]);
			} else {
				list = get.gainableCharacters();
			}

			const players = [...game.players, ...game.dead];
			const usedNames = new Set();

			players.forEach(p => {
				if (p.name) usedNames.add(p.name);
				if (p.name1) usedNames.add(p.name1);
				if (p.name2) usedNames.add(p.name2);
			});

			list = list.filter(name => !usedNames.has(name));
			list = list.randomGets(3);

			if (list.length === 0) {
				return;
			}

			// 第一步：选择武将
			const charResult = await player
				.chooseButton(["出山：<br/>请选择一个武将", [list, "character"]])
				.set("ai", () => {
					const choice = list.randomGet();
					return choice;
				})
				.forResult();

			if (!charResult.bool) {
				return;
			}

			const selectedChar = charResult.links[0];

			if (!selectedChar || !lib.character[selectedChar]) {
				return;
			}

			// 第二步：选择数字（最大为体力上限）
			const maxNumber = player.maxHp;
			const numberOptions = [];

			for (let i = 1; i <= maxNumber; i++) {
				numberOptions.push([i, `第 ${i} 个勾玉`]);
			}

			const numberResult = await player
				.chooseButton([`出山：<br/>请选择一个勾玉数 (1-${maxNumber})，当体力值达到该勾玉数时获得技能`, [numberOptions, "textbutton"]])
				.set("ai", () => {
					return get.event().getRand();
				})
				.forResult();

			if (!numberResult.bool) {
				return;
			}

			const targetHp = numberResult.links[0];

			// 存储选择结果
			player.setStorage("xu_chushan_selected", true);
			player.setStorage("xu_chushan_character", selectedChar);
			player.setStorage("xu_chushan_targetHp", targetHp);
			player.setStorage("xu_chushan_activated", false);

			// 存储勾玉数对应武将的映射
			let hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
			hpCharMap[targetHp] = selectedChar;
			player.setStorage("xu_chushan_hp_char_map", hpCharMap);

			game.log(player, "选择了", get.translation(selectedChar), "，将在体力值达到第", targetHp, "个勾玉时获得其技能");
			await player.useSkill("xu_chushan_activate");
		},
		ai: {
			order: 7.7,
			result: {
				player: 1,
			},
		},
		group: ["xu_chushan_activate", "xu_chushan_adjust"],
		subSkill: {
			activate: {
				trigger: {
					player: ["changeHp", "xu_chushanAfter"],
				},
				lastDo: true,
				filter: function (event, player) {
					const hasSelected = player.getStorage("xu_chushan_selected");
					if (!hasSelected) {
						return false;
					}

					const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
					if (Object.keys(hpCharMap).length === 0) {
						return false;
					}

					const currentHp = player.hp;
					const hasCharForCurrentHp = hpCharMap.hasOwnProperty(currentHp.toString());
					if (!hasCharForCurrentHp) {
						return false;
					}

					const currentSkills = player.getStorage("xu_chushan_current_skills") || {};
					const isAlreadyActivated = currentSkills.hasOwnProperty(currentHp.toString());
					if (isAlreadyActivated) {
						return false;
					}

					return true;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const currentHp = player.hp;
					const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
					const selectedChar = hpCharMap[currentHp.toString()];

					if (!selectedChar || !lib.character[selectedChar]) {
						return;
					}

					const currentSkills = player.getStorage("xu_chushan_current_skills") || {};

					// 如果该勾玉数已经有对应技能，先移除
					if (currentSkills[currentHp.toString()]) {
						const oldChar = currentSkills[currentHp.toString()];
						const oldSkills = lib.character[oldChar][3] || [];

						for (let skill of oldSkills) {
							player.removeSkill(skill);
						}

						game.log(player, "替换了第", currentHp, "个勾玉对应的武将:", get.translation(oldChar), "→", get.translation(selectedChar));
					}

					// 添加新技能
					const skills = lib.character[selectedChar][3] || [];
					for (let skill of skills) {
						player.addSkill(skill);
					}

					// 更新当前技能记录
					currentSkills[currentHp.toString()] = selectedChar;
					player.setStorage("xu_chushan_current_skills", currentSkills);

					game.log(player, "的", "#g〖出山〗", "条件达成，获得了", get.translation(selectedChar), "的技能");
				},
				ai: {
					order: 7.7,
					result: {
						player: 1,
					},
				},
			},
			adjust: {
				trigger: {
					player: ["changeHp", "loseMaxHpEnd", "gainMaxHpEnd", "xu_chushanAfter"],
				},
				firstDo: true,
				filter: function (event, player) {
					const hasSelected = player.getStorage("xu_chushan_selected");
					if (!hasSelected) {
						return false;
					}

					const currentSkills = player.getStorage("xu_chushan_current_skills") || {};
					if (Object.keys(currentSkills).length === 0) {
						return false;
					}

					return true;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const currentHp = player.hp;
					const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
					let currentSkills = player.getStorage("xu_chushan_current_skills") || {};

					// 找出所有需要取消的技能（勾玉数与当前体力值不匹配的）
					const skillsToRemove = [];
					for (const [hp, charName] of Object.entries(currentSkills)) {
						const numHp = parseInt(hp);
						if (currentHp !== numHp) {
							skillsToRemove.push({ hp: numHp, charName });
						}
					}

					// 移除所有需要取消的技能
					for (const { hp, charName } of skillsToRemove) {
						const skills = lib.character[charName][3] || [];
						for (let skill of skills) {
							player.removeSkill(skill);
						}

						// 从当前技能记录中移除
						delete currentSkills[hp.toString()];
						game.log(player, "体力值变化，失去了", get.translation(charName), "的技能");
					}

					// 更新存储
					player.setStorage("xu_chushan_current_skills", currentSkills);

					// 检查是否有当前体力值对应的武将可以激活
					const hasCharForCurrentHp = hpCharMap.hasOwnProperty(currentHp.toString());
					const isAlreadyActivated = currentSkills.hasOwnProperty(currentHp.toString());

					// 如果有对应武将且未激活，触发激活
					if (hasCharForCurrentHp && !isAlreadyActivated) {
						await player.useSkill("xu_chushan_activate");
					}
				},
				ai: {
					order: 7.7,
					result: {
						player: 1,
					},
				},
			},
		},
	},
	xu_chumou: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseBegin",
		},
		filter: function (event, player) {
			const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
			if (Object.keys(hpCharMap).length === 0) {
				return false;
			}
			return game.findPlayer(current => get.info("xu_chumou").isFirst(current)).isDamaged();
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
			const targetHp = 114514;

			// 获取所有选择的武将（包括已激活和未激活的）
			const currentSkillsMap = player.getStorage("xu_chushan_current_skills") || {};

			// 收集所有武将的技能
			const allSkills = [];
			const allChars = [];

			for (const [hp, charName] of Object.entries(hpCharMap)) {
				const skills = lib.character[charName][3] || [];
				allSkills.push(...skills);
				allChars.push(charName);
			}

			// 移除所有当前已激活的技能
			for (const [hp, charName] of Object.entries(currentSkillsMap)) {
				const skills = lib.character[charName][3] || [];
				for (const skill of skills) {
					player.removeSkill(skill);
				}
			}

			// 创建出谋状态存储
			const chumouState = {
				targetHp: targetHp,
				originalHpCharMap: { ...hpCharMap }, // 保存原始映射
				originalCurrentSkills: { ...currentSkillsMap }, // 保存原始激活状态
				allChars: allChars,
				allSkills: allSkills,
			};

			player.setStorage("xu_chushan_chumou", chumouState);

			// 清空原始映射和激活状态
			player.setStorage("xu_chushan_hp_char_map", {});
			player.setStorage("xu_chushan_current_skills", {});

			// 创建新的出谋映射
			const newHpCharMap = {};
			newHpCharMap[targetHp] = "出谋状态"; // 标记为出谋状态
			player.setStorage("xu_chushan_hp_char_map", newHpCharMap);

			// 立即获得所有武将技能
			for (const skill of allSkills) {
				player.addSkill(skill);
			}

			// 更新激活状态
			const newCurrentSkills = {};
			newCurrentSkills[targetHp] = "出谋状态";
			player.setStorage("xu_chushan_current_skills", newCurrentSkills);

			// 添加死亡监听技能
			await player.addSkill("xu_chumou_death");
			await player.tempBanSkill("xu_chushan", { global: "dieAfter" });
			await player.tempBanSkill("xu_chushi", { global: "dieAfter" });

			game.log(player, "发动了", "#g〖出谋〗", "获得了所有", "#g〖出山〗", "武将牌技能");
		},
		ai: {
			order: 7.8,
			result: {
				player: 1,
			},
		},
		subSkill: {
			death: {
				trigger: {
					global: "dieAfter",
				},
				filter: function (event, player) {
					// 检查是否有出谋状态
					const chumouState = player.getStorage("xu_chushan_chumou");
					return chumouState && event.player !== player;
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					const chumouState = player.getStorage("xu_chushan_chumou");

					// 移除所有出谋技能
					for (const skill of chumouState.allSkills) {
						player.removeSkill(skill);
					}

					// 恢复原始状态
					player.setStorage("xu_chushan_hp_char_map", chumouState.originalHpCharMap);
					player.setStorage("xu_chushan_current_skills", chumouState.originalCurrentSkills);

					// 清除出谋状态
					player.setStorage("xu_chushan_chumou", null);

					// 移除死亡监听技能
					player.removeSkill("xu_chumou_death");

					// 根据当前体力重新激活合适的技能
					await player.useSkill("xu_chushan_adjust");

					game.log(player, "由于有角色死亡，失去了所有出谋的技能");
				},
				ai: {
					order: 7.7,
					result: {
						player: 1,
					},
				},
			},
		},
		limited: true,
		skillAnimation: true,
		animationColor: "metal",
		isFirst(player) {
			let bool = function (target) {
				if (game.hasPlayer(current => current.getSeatNum() > 0)) {
					return target.getSeatNum() == 1;
				}
				return target == _status.roundStart;
			};
			return game
				.filterPlayer(target => {
					switch (get.mode()) {
						case "identity":
							return target.isZhu;
						case "guozhan":
							return get.is.jun(target);
						case "versus": {
							if (["three", "four", "guandu"].includes(_status.mode)) {
								return target.identity == "zhu";
							}
							return bool(target);
						}
						case "doudizhu":
						case "boss":
							return target.identity == "zhu";
						default:
							return bool(target);
					}
				})
				.includes(player);
		},
	},
	xu_chushi: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		filterTarget(card, player, target) {
			return player !== target;
		},
		filter(event, player) {
			// 检查是否有可交给其他角色的技能
			const list = [
				["feiyang", "飞扬"],
				["bahu", "跋扈"],
			];
			const skills = player.getSkills(null, false, false).filter(skill => {
				if (list.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
				const info = get.info(skill);
				return !info || !info.charlotte;
			});
			return skills.length > 0;
		},
		prompt(event, player) {
			let str = "";
			const list = [
				["feiyang", "飞扬"],
				["bahu", "跋扈"],
			];
			const skills = _status.currentPhase?.getSkills(null, false, false).filter(skill => {
				if (list.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
				const info = get.info(skill);
				return !info || !info.charlotte;
			});

			// 显示可分配技能列表
			str += "📚 可分配技能：";
			const skillNames = skills.map(skill => get.translation(skill)).join("、");
			str += skillNames;

			// 检查是否有上一个出师技能
			const chushiHistory = _status.currentPhase.getStorage("xu_chushi_history") || {};
			if (chushiHistory.skill && chushiHistory.target) {
				const prevTarget = chushiHistory.target;
				const prevSkillName = get.translation(chushiHistory.skill);
				const targetName = get.translation(prevTarget);

				str += "<br/>⚠️ 上一个技能：" + prevSkillName;
				str += "（" + targetName + "）";
				str += "<br/>❌ 选择新技能将移除上一个";
			}

			return str;
		},
		async content(event, trigger, player) {
			// 获取目标角色
			const target = event.target;
			// 获取可交给的技能列表
			const list = [
				["feiyang", "飞扬"],
				["bahu", "跋扈"],
			];
			let skills = player.getSkills(null, false, false).filter(skill => {
				if (list.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
				const info = get.info(skill);
				return !info || !info.charlotte;
			});

			if (target && skills.length) {
				// 过滤掉目标已有的技能
				skills = skills.filter(skill => !target.hasSkill(skill));

				if (skills.length > 0) {
					// 移除之前通过出师交给的技能
					const chushiHistory = player.getStorage("xu_chushi_history") || {};
					if (chushiHistory.skill && chushiHistory.target) {
						const prevTarget = game.findPlayer(current => current === chushiHistory.target);
						if (prevTarget && prevTarget.hasSkill(chushiHistory.skill)) {
							await prevTarget.removeSkill(chushiHistory.skill);
							game.log(prevTarget, "失去了之前通过〖出师〗获得的", get.translation(chushiHistory.skill), "技能");
						}
					}

					// 选择要交给的技能
					const resultx = await player
						.chooseControl(skills)
						.set("prompt", "你对" + get.translation(target) + "发动了〖出师〗")
						.set("prompt2", "请选择要交给其的技能")
						.set("ai", () => {
							const choices = _status.event.controls.slice();
							return choices.randomGet();
						})
						.forResult();
					const control = resultx.control;
					if (control) {
						// 交给技能
						await player.removeSkill(control);
						await target.addSkill(control);

						// 记录出师历史
						player.setStorage("xu_chushi_history", {
							skill: control,
							target: target,
						});

						// 摸目标技能数量张牌
						const targetSkillCount = target.getSkills(null, false, false).filter(skill => get.info(skill) && !get.info(skill).charlotte).length;
						await player.draw(targetSkillCount);

						// 失去当前出山武将牌（技能）
						const currentSkills = player.getStorage("xu_chushan_current_skills") || {};
						const hpCharMap = player.getStorage("xu_chushan_hp_char_map") || {};
						const currentHp = player.hp;

						// 找到当前体力对应的武将技能并移除
						if (hpCharMap[currentHp] && currentSkills[currentHp]) {
							const currentChar = hpCharMap[currentHp];
							const charSkills = lib.character[currentChar] ? lib.character[currentChar][3] || [] : [];

							// 移除当前武将的所有技能
							for (const skill of charSkills) {
								if (player.hasSkill(skill)) {
									player.removeSkill(skill);
								}
							}

							// 从当前技能记录中移除
							delete currentSkills[currentHp];
							player.setStorage("xu_chushan_current_skills", currentSkills);

							// 从勾玉映射中移除该武将
							delete hpCharMap[currentHp];
							player.setStorage("xu_chushan_hp_char_map", hpCharMap);
							player.update();
							game.log(player, "发动〖出师〗，失去了", get.translation(currentChar), "的技能");
						}

						game.log(player, "对", target, "发动〖出师〗，交给了", get.translation(control), "技能，并摸", targetSkillCount, "张牌");
					}
				} else {
					game.log(player, "发动〖出师〗，但目标已拥有所有可交给的技能");
				}
			}
		},
		ai: {
			order: 8.4,
			result: {
				player: 1,
			},
		},
	},
	xu_yice: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: ["phaseEnd"],
		},
		mark: true,
		marktext: "奕",
		intro: {
			content(storage, player) {
				return "当前类别：" + get.info("xu_yice").slotsText(player);
			},
		},
		init(player) {
			const had = Array.isArray(player.storage.xu_yice_slots) && player.storage.xu_yice_slots.length == 3;
			get.info("xu_yice").slots(player);
			if (!had) player.syncStorage("xu_yice_slots");
		},
		// ---- 技能内部工具：get.info("xu_yice").xxx ----
		slotNames: { basic: "基本", trick: "锦囊", equip: "装备" },
		slots(player) {
			if (!Array.isArray(player.storage.xu_yice_slots) || player.storage.xu_yice_slots.length != 3) {
				player.storage.xu_yice_slots = ["basic", "trick", "equip"];
			}
			return player.storage.xu_yice_slots;
		},
		slotsText(player) {
			const defaults = ["basic", "trick", "equip"];
			const names = get.info("xu_yice").slotNames;
			return get
				.info("xu_yice")
				.slots(player)
				.map((type, index) => {
					const label = names[type] || type;
					return type !== defaults[index] ? `<span class="bluetext">${label}</span>` : label;
				})
				.join(" / ");
		},
		// 牌 → 奕侧类别（get.type2 会把延时锦囊映射为 trick；没有类别的牌不计）
		typeOf(card) {
			const type = get.type2(card);
			if (type == "basic" || type == "trick" || type == "equip") return type;
			return null;
		},
		// 该角色本回合使用过的前三张牌类别
		usedTypes(player) {
			const list = [];
			for (const evt of player.getHistory("useCard")) {
				if (!evt || !evt.card) continue;
				const type = get.info("xu_yice").typeOf(evt.card);
				if (type) list.push(type);
				if (list.length >= 3) break;
			}
			return list;
		},
		filter(event, player) {
			const target = event.player;
			if (!target || target == player || !target.isIn()) return false;
			const used = get.info("xu_yice").usedTypes(target);
			if (!used.length) return false;
			const slots = get.info("xu_yice").slots(player);
			return used.some((type, index) => type == slots[index]);
		},
		async cost(event, trigger, player) {
			const target = trigger.player;
			const result = await player
				.chooseBool(get.prompt("xu_yice"), "令" + get.translation(target) + "分配牌堆顶四张牌给你们？")
				.set("ai", () => true)
				.forResult();
			event.result = result;
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			const cards = get.cards(4);
			if (!cards.length) return;
			await game.cardsGotoOrdering(cards);
			// 分配者能看到这四张牌，任选自己要拿走的牌（其余归技能拥有者）
			const result = await target
				.chooseButton(["奕侧：选择你获得的牌（其余归" + get.translation(player) + "）", [cards, "card"]])
				.set("selectButton", [0, cards.length])
				.set("ownerx", player)
				.set("ai", () => (get.attitude(_status.event.player, _status.event.ownerx) > 0 ? 1 : 10))
				.forResult();
			const chosen = result?.bool && Array.isArray(result.links) ? result.links : [];
			const theirs = cards.filter(card => chosen.includes(card));
			const mine = cards.filter(card => !chosen.includes(card));
			if (theirs.length && target.isIn()) await target.gain(theirs, "draw");
			if (mine.length && player.isIn()) await player.gain(mine, "draw");
			game.log(player, "发动〖奕侧〗，令", target, "分配了牌堆顶四张牌");
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_qisi: {
		audio: "ext:虚界/audio:2",
		group: ["xu_qisi_use", "xu_qisi_change"],
		// ---- 技能内部工具：get.info("xu_qisi").xxx ----
		// 牌名 → 即时牌类别（get.type：基本为 basic、普通锦囊为 trick、延时锦囊为 delay、装备为 equip）
		// 注意：不能用 get.type2 —— 它会把延时锦囊映射成 trick
		immediateType(name) {
			const type = get.type(name);
			if (type == "basic" || type == "trick") return type;
			return null;
		},
		// 该牌类别对应〖奕侧〗的槽位下标（找不到返回 -1）
		findSlot(player, name) {
			const type = get.info("xu_qisi").immediateType(name);
			if (!type) return -1;
			return get.info("xu_yice").slots(player).indexOf(type);
		},
		// 当前可（视为）使用的即时牌名
		getNames(player, event) {
			const info = get.info("xu_qisi");
			const list = [];
			for (const name of lib.inpile) {
				if (!info.immediateType(name)) continue;
				if (info.findSlot(player, name) < 0) continue;
				const vcard = { name: name, isCard: true };
				if (typeof event.filterCard == "function" && !event.filterCard(vcard, player, event)) continue;
				if (event.type == "phase" && !player.hasUseTarget(vcard)) continue;
				if (!list.includes(name)) list.push(name);
			}
			return list;
		},
		subSkill: {
			use: {
				audio: "xu_qisi",
				enable: "chooseToUse",
				hiddenCard(player, name) {
					return get.info("xu_qisi").findSlot(player, name) >= 0;
				},
				filter(event, player) {
					return get.info("xu_qisi").getNames(player, event).length > 0;
				},
				chooseButton: {
					dialog(event, player) {
						const list = get
							.info("xu_qisi")
							.getNames(player, event)
							.map(name => [get.type(name), "", name]);
						return ui.create.dialog("奇思：视为使用一张基本牌或普通锦囊牌", [list, "vcard"]);
					},
					filter(button, player) {
						const name = button.link[2];
						const parent = _status.event.getParent();
						if (!parent || typeof parent.filterCard != "function") return false;
						const vcard = { name: name, isCard: true };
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
							audio: "xu_qisi",
							filterCard: () => false,
							selectCard: -1,
							viewAs: { name: links[0][2], isCard: true },
							popname: true,
							async precontent(event, trigger, player) {
								const name = event.result?.card?.name;
								const type = get.info("xu_qisi").immediateType(name);
								if (!type) return;
								const slots = get.info("xu_yice").slots(player);
								const matches = [];
								slots.forEach((slot, index) => {
									if (slot == type) matches.push(index);
								});
								if (!matches.length) return;
								let index = matches[0];
								// 有多个同类别的槽位时由玩家自选，仅一个就直接改
								if (matches.length > 1) {
									const labels = matches.map(i => "第" + get.cnNumber(i + 1) + "个");
									const result = await player
										.chooseControl(labels)
										.set("prompt", "奇思：将哪个“" + get.info("xu_yice").slotNames[type] + "”类别改为“装备”？")
										.set("defaultLabel", labels[0])
										.set("ai", () => _status.event.defaultLabel)
										.forResult();
									const chosen = labels.indexOf(result?.control);
									if (chosen >= 0) index = matches[chosen];
								}
								slots[index] = "equip";
								player.storage.xu_yice_slots = slots;
								player.syncStorage("xu_yice_slots");
								player.markSkill("xu_yice");
								game.log(player, "发动〖奇思〗，将〖奕侧〗第", get.cnNumber(index + 1), "个类别改为“装备”");
							},
						};
					},
					prompt(links) {
						return "奇思：视为使用【" + get.translation(links[0][2]) + "】";
					},
				},
				ai: {
					order: 7,
					save: true,
					respondShan: true,
					respondSha: true,
					skillTagFilter(player, tag) {
						const info = get.info("xu_qisi");
						if (tag == "save") return info.findSlot(player, "tao") >= 0;
						if (tag == "respondShan") return info.findSlot(player, "shan") >= 0;
						if (tag == "respondSha") return info.findSlot(player, "sha") >= 0;
						return info.findSlot(player, "sha") >= 0 || info.findSlot(player, "wuzhong") >= 0;
					},
					result: {
						player: 1,
					},
				},
				sub: true,
				sourceSkill: "xu_qisi",
			},
			change: {
				audio: "xu_qisi",
				trigger: { global: ["roundStart"] },
				forced: false,
				async cost(event, trigger, player) {
					const result = await player
						.chooseBool(get.prompt("xu_qisi"), "将〖奕侧〗一个类别改为另一类别？")
						.set("ai", () => true)
						.forResult();
					event.result = result;
				},
				async content(event, trigger, player) {
					const yice = get.info("xu_yice");
					const slots = yice.slots(player);
					const names = yice.slotNames;
					const cats = ["basic", "trick", "equip"];
					// 第一排：〖奕侧〗当前的三个类别（link 用槽位下标，避免同类类别按钮重复冲突）
					const slotsRow = slots.map((type, index) => [index, names[type] || type]);
					// 第二排：本局牌堆（含弃牌堆）中实际存在的类别；取不到时退回写死三个类别
					const inPile = type => {
						for (const pile of [ui.cardPile, ui.discardPile]) {
							if (!pile || !pile.childNodes) continue;
							for (const card of pile.childNodes) {
								if (get.type2(card) == type) return true;
							}
						}
						return false;
					};
					const available = cats.filter(inPile);
					const catRow = (available.length ? available : cats).map(type => [type, names[type]]);
					const result = await player
						.chooseButton(
							[
								"###奇思###<div class='text center'>先选择要修改的〖奕侧〗类别，再选择替换为的类别；类别相同不可选</div>",
								'<div class="text center">〖奕侧〗当前类别</div>',
								[slotsRow, "tdnodes"],
								'<div class="text center">替换为</div>',
								[catRow, "tdnodes"],
							],
							2
						)
						.set("slots", slots)
						.set("complexSelect", true)
						.set("filterButton", button => {
							const { link } = button;
							const selected = ui.selected.buttons;
							// 同一排只能选一个
							if (selected.some(but => typeof but.link == typeof link)) return false;
							if (typeof link == "number") {
								// 已选第二排时不能再改第一排
								return !selected.length;
							}
							// 第二排必须先选第一排，且不能选与当前类别相同的按钮
							const first = selected.find(but => typeof but.link == "number");
							if (!first) return false;
							const curSlots = get.event().slots;
							return link != curSlots[first.link];
						})
						.set("ai", () => 1 + get.event().getRand())
						.forResult();
					if (!result.bool || !Array.isArray(result.links) || result.links.length < 2) return;
					const index = result.links.find(link => typeof link == "number");
					const cat = result.links.find(link => typeof link == "string");
					if (typeof index != "number" || typeof cat != "string") return;
					if (!cats.includes(cat) || cat == slots[index]) return;
					slots[index] = cat;
					player.storage.xu_yice_slots = slots;
					player.syncStorage("xu_yice_slots");
					player.markSkill("xu_yice");
					game.log(player, "发动〖奇思〗，将〖奕侧〗第", get.cnNumber(index + 1), "个类别改为“" + (names[cat] || cat) + "”");
				},
				sub: true,
				sourceSkill: "xu_qisi",
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_xunxi: {
		round: 1,
		trigger: {
			target: "useCardToTarget",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (!event.targets) return false;
			if (!get.is.damageCard(event.card)) return false;
			return game.hasPlayer(target => target !== player && !event.targets.includes(target) && lib.filter.targetEnabled(event.card, event.player, target));
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget("寻隙：选择至多两个目标为此牌增加目标", [1, 2], (card, player, target) => {
					const trig = _status.event.getTrigger();
					return target !== player && Array.isArray(trig.targets) && !trig.targets.includes(target) && lib.filter.targetEnabled(trig.card, trig.player, target);
				})
				.set("ai", target => -get.attitude(get.player(), target))
				.forResult();
		},
		async content(event, trigger, player) {
			const evtx = trigger.getParent();
			const selectedTargets = event.targets || [];
			if (!selectedTargets.length) return;
			const removeTargets = (array, targetsToRemove) => array.filter(item => !targetsToRemove.includes(item));

			trigger.targets = [...selectedTargets, ...removeTargets(trigger.targets || [], selectedTargets)];
			evtx.targets = [...selectedTargets, ...removeTargets(evtx.targets || [], selectedTargets)];
			if (evtx.triggeredTargets4) {
				evtx.triggeredTargets4 = [...selectedTargets, ...removeTargets(evtx.triggeredTargets4, selectedTargets)];
			}

			player.setStorage("xu_xunxi_data", {
				card: trigger.card,
				selectedTargets,
			});
			player.addTempSkill("xu_xunxi_listen", { global: "useCardAfter" });
			game.log(player, "发动〖寻隙〗，为", trigger.card, "增加了", selectedTargets, "并优先结算");
		},
		ai: {
			order: 8.6,
			result: {
				target: -1,
			},
		},
		subSkill: {
			listen: {
				trigger: {
					global: "damageEnd",
				},
				silent: true,
				charlotte: true,
				forced: true,
				onremove(player) {
					player.setStorage("xu_xunxi_data", null);
				},
				filter(event, player) {
					const xunxiData = player.getStorage("xu_xunxi_data");
					return Boolean(
						xunxiData &&
							xunxiData.card === event.card &&
							Array.isArray(xunxiData.selectedTargets) &&
							xunxiData.selectedTargets.includes(event.player)
					);
				},
				async content(event, trigger, player) {
					const parentEvent = trigger.getParent("useCard");
					if (parentEvent && parentEvent.excluded) {
						parentEvent.excluded.add(player);
						game.log(player, "因〖寻隙〗取消了成为", trigger.card, "的目标");
					}
					player.removeSkill("xu_xunxi_listen");
				},
			},
		},
	},
	xu_jinping: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "useCardAfter",
		},
		group: ["xu_jinping_use", "xu_jinping_round"],
		filter(event, player) {
			if (!event.card || get.color(event.card) !== "black") return false;
			if (!event.player || !event.targets?.length) return false;
			if (event.targets.includes(player)) return false;
			if (!event.cards?.filterInD().length) return false;

			for (const target of event.targets) {
				const shortest = lib.TGtool.pathUtils.getShortestPath(event.player, target, {
					onlyAlive: true,
					includeEndpoints: false,
				});
				const onShortest = shortest.isUnique ? shortest.path?.includes(player) || false : shortest.paths.some(p => p.includes(player));
				if (onShortest) return true;
			}
			return false;
		},
		async content(event, trigger, player) {
			const cards = trigger.cards.filterInD();
			if (!cards.length) return;
			const next = player.gain(cards, "gain2");
			next.gaintag.add("xu_jinping");
			await next;
		},
		ai: {
			order: 7.1,
			result: {
				player: 1,
			},
		},
		subSkill: {
			mark: {
				charlotte: true,
				mark: true,
				marktext: "萍",
				onremove: true,
				intro: {
					content: "本轮你的黑色牌不计入手牌上限",
				},
				mod: {
					ignoredHandcard(card, player) {
						if (get.color(card, player) == "black") return true;
					},
					cardDiscardable(card, player, name) {
						if (name == "phaseDiscard" && get.color(card, player) == "black") return false;
					},
				},
			},
			round: {
				charlotte: true,
				silent: true,
				forced: true,
				trigger: {
					player: "xu_jinpingAfter",
				},
				async content(event, trigger, player) {
					player.addTempSkill("xu_jinping_mark", "roundEnd");
				},
			},
			use: {
				audio: "ext:虚界/audio:2",
				enable: "chooseToUse",
				filter(event, player) {
					if (!player.countCards("hes", i => i.hasGaintag("xu_jinping"))) return false;
					if (_status.currentPhase != player) {
						return event.filterCard(get.autoViewAs({ name: "shan" }, "unsure"), player, event);
					}
					return event.filterCard(get.autoViewAs({ name: "jiedao" }, "unsure"), player, event);
				},
				filterCard(card, player) {
					return card.hasGaintag("xu_jinping");
				},
				viewAs(cards, player) {
					return { name: _status.currentPhase != player ? "shan" : "jiedao" };
				},
				selectCard: 1,
				position: "hes",
				hiddenCard(player, name) {
					if (!player.countCards("hes", i => i.hasGaintag("xu_jinping"))) return false;
					return _status.currentPhase != player ? name == "shan" : name == "jiedao";
				},
				prompt() {
					const player = get.player();
					return _status.currentPhase != player ? "将一张“劲萍”牌当【闪】使用" : "将一张“劲萍”牌当【借刀杀人】使用";
				},
				check(card) {
					return 10 - get.value(card);
				},
				ai: {
					respondShan: true,
					order: 6.6,
					threaten: 1.2,
					result: {
						player(player) {
							if (_status.event.dying) {
								return get.attitude(player, _status.event.dying);
							}
							return 1;
						},
					},
				},
			},
		},
	},
	xu_shuzui: {
		trigger: {
			player: "phaseDrawBegin1",
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		init(player) {
			if (!player.storage.xu_shuzui) player.storage.xu_shuzui = 0;
		},
		filter(event, player) {
			return !event.numFixed;
		},
		async content(event, trigger, player) {
			trigger.changeToZero();
			if (!player.storage.xu_shuzui_1) player.storage.xu_shuzui_1 = 0;
			if (!player.storage.xu_shuzui_2) player.storage.xu_shuzui_2 = 0;
			if (!player.storage.xu_shuzui_3) player.storage.xu_shuzui_3 = 0;
			player.addTempSkill(event.name + "_mark", "roundEnd");
			player.addTempSkill(event.name + "_phase", "phaseAfter");
			let list = [],
				history = player.actionHistory;
			let num1 = 0,
				num2 = 0,
				num3 = 0;
			if (history?.length > 1) {
				for (let i = history.length - 2; i >= 0; i--) {
					//  if (history[i].isSkipped) continue;
					if (history[i].isMe) {
						for (let evt of history[i].lose) {
							if (evt.type == "discard") {
								num2 += evt.cards2.length;
							}
						}
						num1 += history[i].sourceDamage.length;
						break;
					}
				}
			}
			const evts = game.getAllGlobalHistory("everything", evt => {
				if (evt.name != "cardsDiscard" && evt.name != "lose") {
					return false;
				}
				return evt.player != player && evt.cards.some(i => get.is.damageCard(i));
			});
			player.storage.xu_shuzui += num1;
			if (evts?.length > 1) {
				if (evts.at(-2).player) {
					num3++;
					game.log(player, "满足第一条效果（其他角色失去过伤害牌）");
					player.storage.xu_shuzui_1++;
				}
			}
			if (num1 > 0) {
				num3++;
				game.log(player, "满足第二条效果（你造成过伤害）（本轮+" + player.storage.xu_shuzui + ")");
				player.storage.xu_shuzui_2++;
			}
			if (num2 == 0) {
				num3++;
				game.log(player, "满足第三条效果（你未弃置过牌）");
				player.storage.xu_shuzui_3++;
			}
			if (num3 == 0) {
				await player.loseMaxHp();
				num3 = 3;
				game.log(player, "条件均不满足，减少一点体力上限发动了背水来强制满足");
			}
			await player.draw(num3 + player.storage.xu_shuzui);
		},
		subSkill: {
			phase: {
				charlotte: true,
				onremove(player, skill) {
					player.storage.xu_shuzui_1 = 0;
					player.storage.xu_shuzui_2 = 0;
					player.storage.xu_shuzui_3 = 0;
				},
			},
			mark: {
				charlotte: true,
				onremove(player, skill) {
					player.storage.xu_shuzui = 0;
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_shuzuix: {
		init(player) {
			player.addAdditionalSkill("xu_shuzuix", "kongcheng");
		},
		trigger: {
			player: "phaseEnd",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let skill = player.getStockSkills(true, true).filter(skill => {
				const info = get.info(skill);
				if (skill != "kongcheng") return false;
				return info.persevereSkill || !info.charlotte;
			});
			return skill.length || !player.hasSkill("kongcheng") || game.countPlayer(i => i.isDamaged()) > game.countPlayer(i => !i.isDamaged());
		},
		forced: true,
		async content(event, trigger, player) {
			let skill = player.getStockSkills(true, true).filter(skill => {
				const info = get.info(skill);
				if (skill != "kongcheng") return false;
				return info.persevereSkill || !info.charlotte;
			});
			if (skill.length || !player.hasSkill("kongcheng")) {
				const card = new lib.element.VCard({ name: "juedou", isCard: true });
				if (player.hasUseTarget(card)) {
					player.removeAdditionalSkill("xu_shuzuix");
					await player.chooseUseTarget(card, false, true);
				}
			} else if (game.countPlayer(i => i.isDamaged()) > game.countPlayer(i => !i.isDamaged())) {
				const result = await player
					.chooseVCardButton(["wanjian", "juedou"], "赎罪：请选择一个要使用的锦囊", 1)
					.set("ai", button => {
						return player.getUseValue({
							name: button.link[2],
						});
					})
					.forResult();
				if (result.bool) {
					const card = get.autoViewAs(result.links[0]);
					if (player.hasUseTarget(card)) {
						await player.chooseUseTarget(card, true);
						player.removeAdditionalSkill("xu_shuzuix");
					}
				}
			}
		},
		onremove(player) {
			player.removeAdditionalSkill("xu_shuzuix");
		},
		derivation: "kongcheng",
		locked: true,
		skill_id: "xu_shuzuix",
		_priority: 0,
		ai: {
			threaten: 1.3,
		},
	},
	xu_sanyan: {
		enable: "phaseUse",
		init: function (player) {
			player.storage.xu_sanyan = 0;
		},
		mark: true,
		intro: {
			content(event, player) {
				let currentIndex = player.storage.xu_sanyan,
					effects = ["与一名其他角色横置并各摸一张牌", "与一名处于横置状态的其他角色拼点并各视为使用一张【酒】", "视为使用一张火【杀】并重置此技能"];
				return `当前效果：<br/>${effects[currentIndex]}`;
			},
			markcount: (content, player) => player.storage.xu_sanyan + 1,
		},
		filter: function (event, player) {
			let currentIndex = player.storage.xu_sanyan;
			if (currentIndex === 0) return game.hasPlayer(target => target != player && !target.isLinked());
			if (currentIndex === 1) return game.hasPlayer(target => target != player && target.isLinked());
			if (currentIndex === 2) return player.hasUseTarget({ name: "sha", isCard: true }, true, true);
			return true;
		},
		audio: "ext:虚界/audio:2",
		async content(event, trigger, player) {
			let currentIndex = player.storage.xu_sanyan;
			switch (currentIndex) {
				case 0:
					const targetResult = await player
						.chooseTarget(true, get.prompt("xu_sanyan"), `与一名其他角色横置并各摸一张牌`, function (card, player, target) {
							return target != player && !target.isLinked();
						})
						.forResult();
					if (targetResult.bool) {
						const target = targetResult.targets[0];
						player.logSkill("xu_sanyan", target);
						await player.link(true);
						await target.link(true);
						await player.draw();
						await target.draw();
					} else return;
					break;
				case 1:
					const targetResult2 = await player
						.chooseTarget(true, get.prompt("xu_sanyan"), `与一名处于横置状态的其他角色拼点并各视为使用一张【酒】`, function (card, player, target) {
							return target != player && target.isLinked() && player.canCompare(target);
						})
						.forResult();
					if (targetResult2.bool) {
						const target = targetResult2.targets[0];
						player.logSkill("xu_sanyan", target);
						let next = player.chooseToCompare(target);
						const resultx = await next.forResult();
						for (const targetx of [player, target]) {
							if (resultx.winner != targetx) {
								await targetx.addTempSkill("xu_sanyan_kill");
								const list = targetx.getSkills(null, false, false).filter(skill => {
									var info = get.info(skill);
									if (!info || info.charlotte || info.persevereSkill || get.skillInfoTranslation(skill, targetx).length == 0) {
										return false;
									}
									if (targetx.getStorage("xu_sanyan_baiban")?.includes(skill)) {
										return false;
									}
									return true;
								});
								if (list.length) {
									const dialog = ui.create.dialog(`令${get.translation(targetx)}的一个技能失效`, [list, "skill"]);
									const next = player.chooseButton(dialog, true);
									const result = await next.forResult();
									if (result.bool) {
										targetx.addTempSkill("xu_sanyan_baiban");
										targetx.markAuto("xu_sanyan_baiban", [result.links[0]]);
									}
								}
							}
						}
						await player.useCard({ name: "jiu", isCard: true }, player);
						await target.useCard({ name: "jiu", isCard: true }, target);
					} else return;
					break;
				case 2:
					const targetResult3 = await player
						.chooseTarget(true, get.prompt("xu_sanyan"), `视为对一名其他角色使用一张火【杀】`, function (card, player, target) {
							return target != player;
						})
						.forResult();
					if (targetResult3.bool) {
						const target = targetResult3.targets[0];
						await player.useCard({ name: "sha", nature: "fire", isCard: true }, target, true);
					} else return;
					break;
			}
			player.storage.xu_sanyan = (currentIndex + 1) % 3;
			player.updateMarks();
		},
		ai: {
			order: 7.5,
			result: {
				player: 1,
			},
		},
		subSkill: {
			kill: {
				charlotte: true,
				mark: true,
				marktext: "禁",
				intro: {
					content: "不能响应牌",
				},
				trigger: {
					global: "useCard1",
				},
				forced: true,
				popup: false,
				async content(event, trigger, player) {
					trigger.directHit.add(player);
				},
				init(player, skill) {
					player.addTip(skill, "三宴 无法响应");
				},
				onremove(player, skill) {
					player.removeTip(skill);
				},
				sub: true,
				sourceSkill: "xu_sanyan",
				_priority: 0,
			},
			baiban: {
				init(player, skill) {
					player.storage[skill] = [];
					player.addSkillBlocker(skill);
				},
				onremove(player, skill) {
					player.storage[skill] = [];
					player.removeSkillBlocker(skill);
				},
				charlotte: true,
				skillBlocker(skill, player) {
					return player.getStorage("xu_sanyan_baiban").includes(skill);
				},
				mark: true,
				intro: {
					content(storage, player, skill) {
						const list = player.getSkills(null, false, false).filter(i => {
							return lib.skill.xu_sanyan_baiban.skillBlocker(i, player);
						});
						if (list.length) {
							return "失效技能：" + get.translation(list);
						}
						return "无失效技能";
					},
				},
				sub: true,
				sourceSkill: "xu_sanyan",
				_priority: 0,
			},
		},
		ai: {
			order: 10,
		},
		_priority: 0,
	},
	xu_guqu: {
		trigger: {
			player: "damageBegin4",
		},
		audio: "ext:虚界/audio:2",
		prompt2(event, player) {
			return "是否防止此伤害并重置武将牌";
		},
		filter(event, player) {
			return player.isIn() && player.isLinked();
		},
		async content(event, trigger, player) {
			await trigger.cancel();
			if (player.isTurnedOver()) await player.turnOver(false);
			if (player.isLinked()) await player.link(false);
		},
		ai: {
			order: 6.9,
			result: {
				player: 1,
			},
		},
		group: "xu_guqu_add",
		subSkill: {
			add: {
				trigger: {
					player: "compare",
					target: "compare",
				},
				filter(event, player) {
					if (event.player == player) {
						return !event.iwhile;
					}
					return true;
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					const num = game.countPlayer(current => current.isLinked()),
						targetNum = player == trigger.player ? "num1" : "num2";
					trigger[targetNum] = Math.max(trigger[targetNum] - num, 1);
					game.log(player, "的拼点牌点数-", num);
				},
				sub: true,
				sourceSkill: "xu_guqu",
				_priority: 0,
			},
		},
	},
};
