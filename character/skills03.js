import { lib, game, ui, get, ai, _status } from "../../../noname.js";
export default {
	xu_kangkai: {
		trigger: {
			global: ["loseAfter", "cardsDiscardAfter", "loseAsyncAfter"],
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		filter(event, player) {
			if (event.name.indexOf("lose") == 0) {
				if (event.getlx === false || event.position != ui.discardPile) {
					return false;
				}
			} else {
				var evt = event.getParent();
				if ((evt.relatedEvent && evt.relatedEvent.name == "useCard") || evt.relatedEvent.name == "respond") {
					return false;
				}
			}
			for (var i of event.cards) {
				var owner = false;
				if (event.hs && event.hs.includes(i)) {
					owner = event.player;
				}
				var type = get.type(i, null, owner);
				if (type != "basic") {
					return true;
				}
			}
			return false;
		},
		usable() {
			if (lib.config.extension_虚界_xu_caoang == "false") return Infinity;
			return 2;
		},
		forced: true,
		async content(event, trigger, player) {
			const cards = trigger.cards.filter(i => get.type(i) != "basic");
			await player.turnOver();
			let card = get.autoViewAs({ name: "sha" }, cards);
			if (player.hasUseTarget("sha", false, true)) {
				await player.chooseUseTarget(card, cards, "nodistance", true);
			}
			if (player.hasHistory("sourceDamage", evt => evt.getParent(4) == event)) {
				const targets = game.filterPlayer2(current => {
					return current.hasHistory("damage", evt => evt.getParent(4) == event);
				});
				const choiceList = ["令受伤角色回复一点体力", "获得受伤角色区域内至多一张牌"];
				const choices = ["选项一", "选项二"];
				for (const target of targets) {
					event.target = target;
				}
				if (event.target.getDamagedHp() == 0 || !event.target.isIn()) {
					choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
					choices.remove("选项一");
				}
				if (!event.target.countCards("hej")) {
					choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
					choices.remove("选项二");
				}
				if (!choices.length) return;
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
				if (result.control == "选项一") {
					await event.target.recover();
				} else {
					const result = await player.gainPlayerCard(event.target, "hej").forResult();
					if (result?.cards?.length) {
						if (player.hasUseTarget(result.cards[0], true, true)) await player.chooseUseTarget(result.cards[0], true);
					}
				}
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_wanlan: {
		unique: true,
		limited: true,
		skillAnimation: true,
		animationColor: "thunder",
		trigger: {
			global: "damageBegin",
		},
		audio: "ext:虚界/audio:2",
		derivation: ["xu_jueyin", "feiying", "jiewei"],
		filter(event, player) {
			return event.num >= event.player.hp && event.player.isIn();
		},
		check(event, player) {
			return get.attitude(player, event.player) > 0;
		},
		async content(event, trigger, player) {
			player.awakenSkill("xu_wanlan");
			player.disableEquip(3);
			player.disableEquip(4);
			trigger.player.addSkills(["xu_jueyin", "feiying"]);
			player.addSkill("jiewei");
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
	},
	xu_jueyin: {
		forced: true,
		trigger: {
			player: "damageBegin",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return event.source && event.source.isIn();
		},
		async content(event, trigger, player) {
			if (!trigger.source.hasSkill("xu_kangkai")) {
				trigger.cancel();
				await player.addTempSkill(event.name + "_remove", "phaseJieshuBegin");
			}
		},
		subSkill: {
			remove: {
				onremove(player, skill) {
					player.removeSkill("xu_jueyin");
				},
				charlotte: true,
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_chunwu: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		marktext: "舞",
		intro: {
			name: "唇舞",
			markcount(storage) {
				return Array.isArray(storage) ? storage.length : 0;
			},
			content(storage, player) {
				const list = Array.isArray(storage) ? storage : [];
				const evts = player.getAllHistory("useCard", evt => evt.skill == "xu_chunwu_backup");
				const lastX = evts.length ? evts[evts.length - 1]?.targets?.length || 0 : 0;
				return `当前可用牌（${list.length}种）：${list.map(n => `【${get.translation(n)}】`).join("") || "无"}<br>下次发动需拼点次数X：${lastX}`;
			},
		},
		init(player) {
			const tricks = lib.inpile.filter(name => get.type(name) == "trick");
			if (!player.getStorage("xu_chunwu").length && tricks.length) {
				player.markAuto("xu_chunwu", tricks);
			}
		},
		onremove(player) {
			player.unmarkAuto("xu_chunwu", player.getStorage("xu_chunwu"));
		},
		getUsableList(event, player) {
			const pool = player.getStorage("xu_chunwu");
			if (!pool.length) return [];
			return get
				.inpileVCardList(info => pool.includes(info[2]) && player.hasUseTarget({ name: info[2], nature: info[3], isCard: true }))
				.filter(card => event.filterCard(get.autoViewAs({ name: card[2], nature: card[3] }, "unsure"), player, event));
		},
		filter(event, player) {
			return get.info("xu_chunwu").getUsableList(event, player).length > 0;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.info("xu_chunwu").getUsableList(event, player);
				return ui.create.dialog("唇舞", [list, "vcard"]);
			},
			check(button) {
				const player = get.player();
				return player.getUseValue({ name: button.link[2], nature: button.link[3], isCard: true });
			},
			backup(links, player) {
				return {
					audio: "xu_chunwu",
					filterCard: () => false,
					selectCard: -1,
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						isCard: true,
					},
					async precontent(event, trigger, player) {
						player.addTempSkill("xu_chunwu_buff");
					},
				};
			},
			prompt(links, player) {
				return "视为使用一张【" + (get.translation(links[0][3]) || "") + get.translation(links[0][2]) + "】";
			},
		},
		subSkill: {
			buff: {
				trigger: { player: "useCardAfter" },
				silent: true,
				charlotte: true,
				filter(event, player) {
					return event.skill == "xu_chunwu_backup";
				},
				async content(event, trigger, player) {
					const evts = player.getAllHistory("useCard", evt => evt.skill == "xu_chunwu_backup");
					const num = evts.length >= 2 ? evts[evts.length - 2]?.targets?.length || 0 : 0;
					let compareCount = 0;
					if (num > 0) {
						const targets = game.filterPlayer(current => current != player && player.canCompare(current));
						if (targets.length > 0) {
							const result = await player
								.chooseTarget(`唇舞：选择${get.cnNumber(Math.min(num, targets.length))}名其他角色依次拼点`, Math.min(num, targets.length), true)
								.set("targetsx", targets)
								.set("filterTarget", (card, player, target) => get.event().targetsx.includes(target))
								.set("ai", target => {
									const p = get.player();
									return -get.attitude(p, target) + (target.countCards("h") <= 2 ? 1 : 0);
								})
								.forResult();
							if (result.bool && result.targets?.length) {
								const compareTargets = result.targets.sortBySeat();
								player.line(compareTargets);
								for (const target of compareTargets) {
									if (player.isAlive() && target.isAlive() && player.canCompare(target)) {
										compareCount++;
										await player.chooseToCompare(target);
									}
								}
							}
						}
					}
					if (compareCount < num && player.isAlive()) {
						await player.loseHp(num - compareCount);
					}
				},
			},
			backup: {},
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
	},
	xu_jiaoshi: {
		audio: "ext:虚界/audio:2",
		locked: true,
		forced: true,
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		filter(event, player) {
			if (player.countCards("h") > 0) return false;
			if (!player.hasSkill("xu_chunwu") || !player.getStorage("xu_chunwu").length) return false;
			const hs = event.getl?.(player)?.hs || [];
			if (!hs.length) return false;
			const pool = player.getStorage("xu_chunwu");
			return hs.some(card => !pool.includes(card.name) && ["basic", "trick"].includes(get.type(card)));
		},
		async content(event, trigger, player) {
			const pool = player.getStorage("xu_chunwu");
			const hs = (trigger.getl?.(player)?.hs || []).filter(card => !pool.includes(card.name) && ["basic", "trick"].includes(get.type(card)));
			if (!hs.length || !pool.length) return;

			let newCardName = hs[0].name;
			if (hs.length > 1) {
				const res1 = await player
					.chooseCardButton("校释：选择一张即时牌替换〖唇舞〗中的一张牌", hs, true)
					.set("ai", button => get.player().getUseValue(button.link))
					.forResult();
				if (res1.bool && res1.links?.length) {
					newCardName = res1.links[0].name;
				}
			}

			const vcards = pool.map(name => [get.type(name), "", name]);
			const res2 = await player
				.chooseButton(["校释：请选择要被替换的〖唇舞〗牌名", [vcards, "vcard"]], true)
				.set("newType", get.type(newCardName))
				.set("ai", button => {
					const p = get.player();
					const sameTypeBonus = button.link[0] == get.event().newType && p.isDamaged() ? 8 : 0;
					return sameTypeBonus - p.getUseValue({ name: button.link[2], isCard: true });
				})
				.forResult();

			if (res2.bool && res2.links?.length) {
				const oldName = res2.links[0][2];
				player.unmarkAuto("xu_chunwu", oldName);
				player.markAuto("xu_chunwu", newCardName);
				game.log(player, "将〖唇舞〗中的", `#y【${get.translation(oldName)}】`, "替换为", `#y【${get.translation(newCardName)}】`);
				if (get.type(oldName) == get.type(newCardName)) {
					await player.recover();
				}
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_bumie: {
		group: ["xu_bumie_1", "xu_bumie_2", "xu_bumie_3"],
		audio: "buqu",
		trigger: {
			player: "dying",
		},
		init(player) {
			if (!player.storage.xu_bumie) player.storage.xu_bumie = 0;
		},
		forced: true,
		async content(event, trigger, player) {
			await player.draw();
			let num;
			if (lib.config.extension_虚界_xuj_zhoutai == "false") {
				num = Math.random() < 0.77;
			} else num = Math.random() < 0.6;
			if (num) {
				player.storage.xu_bumie++;
				player.hp = player.maxHp;
				player.update();
			}
			await player.turnOver(false);
			if (Math.random() < 0.44) {
				var result = await player
					.chooseTarget(get.prompt2("xu_bumie"), lib.filter.notMe)
					.set("ai", function (target) {
						return target != _status.event.player;
					})
					.forResult();
			} else return;
			if (result.bool) {
				player.logSkill("xu_bumie", result.targets[0]);
				await result.targets[0].damage("nocard");
				player.say("哈哈!!我是不灭的");
			} else return;
		},
		ai: {
			maixie: true,
			maixie_hp: true,
		},
		subSkill: {
			1: {
				audio: "buqu",
				mod: {
					targetEnabled: function (card, player, target) {
						if (get.type(card) == "delay") return false;
					},
				},
				trigger: {
					global: "damageEnd",
				},
				forced: true,
				filter(event, player) {
					return event.player != player;
				},
				async content(event, trigger, player) {
					if (Math.random() < 0.55) {
						player.draw();
					}
				},
			},
			2: {
				trigger: { global: "roundStart" },
				mod: {
					maxHandcard: function (player, num, storage) {
						return num + player.storage.xu_bumie1;
					},
				},
				forced: true,
				forceDie: true,
				filter(event, player) {
					return player.isDead();
				},
				init: function (player) {
					if (!player.storage.xu_bumie1) player.storage.xu_bumie1 = 0;
				},
				async content(event, trigger, player) {
					player.revive();
					player.storage.xu_bumie1++;
					player.say("哈哈哈，我不灭!!!");
				},
			},
			3: {
				forced: true,
				charlotte: true,
				trigger: {
					global: "phaseBefore",
					player: ["gainMaxHpBegin", "loseMaxHpBegin", "enterGame"],
				},
				filter(event, player) {
					let bool = player.maxHp !== 2;
					if (event.name === "phase") {
						return bool && game.phaseNumber === 0;
					}
					return true;
				},
				async content(event, trigger, player) {
					if (["gainMaxHp", "loseMaxHp"].includes(trigger.name)) {
						trigger.cancel();
					} else {
						player.maxHp = 2;
						player.update();
					}
				},
			},
		},
	},
	xu_chongsheng: {
		unique: true,
		enable: "chooseToUse",
		mark: true,
		skillAnimation: true,
		animationStr: "重生",
		limited: true,
		animationColor: "yellow",
		init: function (player) {
			player.storage.xu_chongsheng = false;
		},
		filter(event, player) {
			if (event.type == "dying") {
				if (player != event.dying) return false;
				return true;
			}
			return false;
		},
		async content(event, trigger, player) {
			player.storage.xu_chongsheng = true;
			await player.awakenSkill("xu_chongsheng");
			player.turnOver(false);
			player.recover(player.maxHp - player.hp);
		},
		ai: {
			order: 1,
			skillTagFilter: function (player, arg, target) {
				if (player != target || player.storage.xu_chongsheng) return false;
			},
			save: true,
			result: {
				player: function (player) {
					if (player.hp <= 0) return 10;
					if (player.hp <= 2 && player.countCards("he") <= 1) return 10;
					return 0;
				},
			},
			threaten: function (player, target) {
				if (!target.storage.xu_chongsheng) return 0.6;
			},
		},
		intro: {
			content: "limited",
		},
	},
	xu_shenwu: {
		mod: {
			targetInRange: function (card, player) {
				if (card.name == "sha" && get.number(card) > 5) return true;
				if (card.name == "sha" && get.number(card) == 5) return true;
			},
			cardUsable: function (card, player) {
				if (card.name == "sha" && get.number(card) < 5) return Infinity;
				if (card.name == "sha" && get.number(card) == 5) return Infinity;
			},
		},
		trigger: {
			player: "useCardToTargeted",
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		filter: function (event, player) {
			var num = get.number(event.card);
			if (num != 5) return false;
			if (event.card.name != "sha") return false;
			return true;
		},
		async content(event, trigger, player) {
			trigger.getParent().directHit.push(trigger.target);
			trigger.target.addTempSkill("qinggang2");
			trigger.target.storage.qinggang2.add(trigger.card);
			trigger.target.markSkill("qinggang2");
		},
		ai: {
			unequip_ai: true,
			skillTagFilter: function (player, tag, arg) {
				if (arg && arg.name == "sha") return true;
				return false;
			},
		},
	},
	xu_wumou: {
		mod: {
			cardname: function (card, player) {
				if (["trick", "delay"].includes(lib.card[card.name].type)) return "sha";
			},
			cardnumber: function (card, player) {
				if (["trick", "delay"].includes(lib.card[card.name].type)) return 5;
			},
		},
		async content(event, trigger, player) {},
	},
	xu_shenji: {
		trigger: {
			global: "damageEnd",
		},
		audio: "ext:虚界/audio:2",
		superCharlotte: true,
		charlotte: true,
		forced: true,
		filter(event, player) {
			return event.player != player && event.player.countCards("he");
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			const result = await player
				.choosePlayerCard(target, "he", "选择一张牌置于" + get.translation(target) + "的武将牌上作为「戟」")
				.set("ai", button => {
					const { player, target } = get.event(),
						att = get.attitude(player, target);
					return -att;
				})
				.forResult();
			if (result?.bool) {
				await target.addToExpansion(result.cards, target, "give").gaintag.add("xu_shenji");
			}
			if (target.getExpansions("xu_shenji").length >= get.characterSurname(target).length) {
				await player.gain(target.getExpansions("xu_shenji"), "gain2", "fromStorage");
				await target.damage("notrigger", target.hp);
			}
		},
		intro: {
			content: "expansion",
			markcount: "expansion",
		},
		onremove(player, skill) {
			let cards = player.getExpansions(skill);
			if (cards.length) player.loseToDiscardpile(cards);
		},
		marktext: "戟",
		ai: {
			threaten: 1.3,
		},
	},
	xu_jieao: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "damageBegin",
		},
		forced: true,
		check(event, player) {
			return get.attitude(player, event.player) > 3;
		},
		async content(event, trigger, player) {
			trigger.cancel();
			await player.loseHp();
			await player.drawTo(5);
			var next = player.phaseUse();
			event.next.remove(next);
			trigger.next.push(next);
			if (trigger.source && trigger.source.isIn()) {
				await player.gain(trigger.source.getExpansions("xu_shenji"), "gain2", "fromStorage");
				const skill = trigger.source
					.getSkills(null, false, false)
					.filter(skill => {
						const info = get.info(skill);
						return info && !info.charlotte;
					})
					.randomGet();
				if (skill) {
					await trigger.source.removeSkills(skill);
				}
				player.say("蝼蚁妄想弑神？");
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_mzhiheng: {
		enable: "phaseUse",
		audio: "ext:虚界/audio:2",
		usable: 1,
		position: "he",
		filterCard(card, player, event) {
			event = event || _status.event;
			if (typeof event != "string") event = event.getParent().name;
			var mod = game.checkMod(card, player, event, "unchanged", "cardDiscardable", player);
			if (mod != "unchanged") return mod;
			return true;
		},
		discard: false,
		lose: false,
		delay: false,
		selectCard: [1, Infinity],
		check(card) {
			var player = _status.event.player;
			if (
				get.position(card) == "h" &&
				!player.countCards("h", "du") &&
				(player.hp > 2 ||
					!player.countCards("h", function (card) {
						return get.value(card) >= 8;
					}))
			) {
				return 1;
			}
			return 6 - get.value(card);
		},
		async content(event, trigger, player) {
			await player.discard(event.cards);
			const cardxs = player.getCards("h");
			if (["red", "black"].includes(get.color(cardxs, player))) {
				const suits = [];
				const colorx = get.color(cardxs, player);
				player.getCards("h", card => suits.add(get.suit(card)));
				const num = suits.length;
				let res;
				if (player.countCards("h") == num) {
					res = await player.chooseBool("制衡：您是否要于相应时机触发摸牌效果？").forResult();
				} else {
					res = await player
						.chooseCard("制衡：你可以保留每种花色的牌各一张并于相应时机摸牌", "h", num, function (card, player) {
							return !ui.selected.cards.filter(function (i) {
								return get.suit(i, player) == get.suit(card, player);
							}).length;
						})
						.set("complexCard", true)
						.forResult();
				}
				if (res?.bool) {
					if (res.cards && res.cards.length > 0) {
						const cardsx = player.getCards("h", function (card) {
							return lib.filter.cardDiscardable(card, player, "xu_mzhiheng") && !res.cards.includes(card);
						});
						if (cardsx.length) await player.discard(cardsx);
					}
					const suits2 = [];
					player.getCards("h", card => suits2.add(get.suit(card)));
					if (colorx == "black") {
						await player.draw(suits2.length);
					} else {
						player.storage.xu_mzhiheng_red = suits2.length;
						player.syncStorage("xu_mzhiheng_red");
						player.addTempSkill("xu_mzhiheng_" + colorx);
					}
				}
			}
			await player.draw(event.cards.length);
		},
		subSkill: {
			red: {
				trigger: {
					player: "phaseJieshuBegin",
				},
				silent: true,
				charlotte: true,
				onremove: true,
				filter(event, player) {
					return player.countCards("h");
				},
				async content(event, trigger, player) {
					player.draw(player.storage.xu_mzhiheng_red);
					player.removeSkill(event.name);
				},
				sub: true,
				forced: true,
				popup: false,
			},
			black: {
				silent: true,
				charlotte: true,
				filter(event, player) {
					return player.countCards("h");
				},
				async content(event, trigger, player) {
					var suits = [];
					player.getCards("h", card => suits.add(get.suit(card)));
					player.draw(suits.length);
					player.removeSkill(event.name);
				},
				sub: true,
				forced: true,
				popup: false,
			},
		},
		ai: {
			order: 5,
			result: {
				player: 1,
			},
			threaten: 1.5,
		},
	},
	xu_mtongye: {
		trigger: {
			player: "xu_mzhihengEnd",
		},
		init(player) {
			player.storage.xu_mtongye = 1;
		},
		filter(event, player) {
			var suits = [],
				types = [];
			player.getCards("hej", function (card) {
				suits.add(get.suit(card));
				types.add(get.type2(card));
			});
			return (suits.length >= 4 && player.countCards("he") >= 2) || types.length >= 3;
		},
		usable() {
			if (lib.config.extension_虚界_xu_msunquan == "false") return Infinity;
			return 3;
		},
		direct: true,
		async content(event, trigger, player) {
			let loged = false;
			const suits = [],
				types = [];
			player.getCards("hej", function (card) {
				suits.add(get.suit(card));
				types.add(get.type2(card));
			});
			const countX = suits.length;
			const countY = types.length;
			if (countY >= 3) {
				const num = 1;
				const resBool = await player.chooseBool(get.prompt("xu_mtongye")).set("prompt2", `摸${get.cnNumber(num)}张牌`).forResult();
				if (resBool?.bool) {
					loged = true;
					player.logSkill("xu_mtongye");
					await player.draw(num);
				}
			}
			if (countX >= 4) {
				if (countY >= 3) {
					delete player.getStat("skill")["xu_mzhiheng"];
					game.log(player, "重置了", "#g〖制衡〗");
				}
				const next = player
					.chooseToDiscard(get.prompt("xu_mtongye"), "弃置两张花色相同的牌视为你使用一张无次数限制的基本牌", "he", 2, function (card, player) {
						if (!ui.selected.cards.length) return true;
						return get.suit(card, player) == get.suit(ui.selected.cards[0], player);
					})
					.set("complexCard", true);
				if (!loged) next.set("logSkill", "xu_mtongye");
				const resDiscard = await next.forResult();
				if (resDiscard?.bool) {
					const vcard = [];
					for (const i of lib.inpile) {
						const type = get.type(i);
						if (type == "basic" && player.hasUseTarget(i)) vcard.add(i);
						if (i == "sha") {
							for (const j of lib.inpile_nature) {
								if (player.hasUseTarget({ name: i, nature: j, isCard: true })) vcard.push(["基本", "", "sha", j]);
							}
						}
					}
					if (vcard.length) {
						const resBtn = await player.chooseButton(["选择要使用的牌", [vcard, "vcard"]], true).forResult();
						if (resBtn?.bool && resBtn.links?.length) {
							const card = { name: resBtn.links[0][2], nature: resBtn.links[0][3], isCard: true };
							await player.chooseUseTarget(card, false);
						}
					}
				}
			}
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_xuanfeng: {
		audio: "ext:虚界/audio:2",
		group: "xu_xuanfeng_damage",
		trigger: {
			player: "loseAfter",
		},
		forced: true,
		filter(event, player) {
			if (event.name == "lose") {
				var evt = event.getParent();
				return evt.name != "useCard";
			}
			return true;
		},
		async content(event, trigger, player) {
			const resTargets = await player
				.chooseTarget("弃置至多" + get.cnNumber(player.hp) + "名其他角色的1张牌", [1, player.hp], function (card, player, target) {
					if (player == target) return false;
					return target.countDiscardableCards(player, "he");
				})
				.set("ai", function (target) {
					return -get.attitude(_status.event.player, target);
				})
				.forResult();
			if (!resTargets?.bool || !resTargets.targets?.length) return;
			player.logSkill("xu_xuanfeng", resTargets.targets);
			const targets = resTargets.targets.slice();
			if (targets.length == player.hp) {
				await player.moveCard();
			}
			for (const t of targets) {
				if (t.isIn()) await player.discardPlayerCard(t, "he", true);
			}
			const list = [];
			game.getGlobalHistory("cardMove", function (evt) {
				if (evt.name == "lose") {
					if (evt.position == ui.discardPile) {
						for (const i of evt.cards) {
							if (get.position(i, true) == "d") list.add(i);
						}
					}
				} else if (evt.name == "cardsDiscard") {
					for (const i of evt.cards) {
						if (get.position(i, true) == "d") list.add(i);
					}
				}
			});
			if (list.length) {
				const resBtn = await player
					.chooseCardButton(list, "请选择要使用的牌")
					.set("filterButton", function (button) {
						return _status.event.player.hasUseTarget({ name: button.link.name });
					})
					.forResult();
				if (resBtn?.bool && resBtn.links?.length) {
					player.logSkill("xu_xuanfeng", player);
					await player.chooseUseTarget(resBtn.links[0], true);
				}
			}
			player.addMark("xu_xuanfeng");
			if (player.countMark("xu_xuanfeng") == player.hp) {
				player.removeMark("xu_xuanfeng", player.hp);
				const resDmg = await player
					.chooseTarget(get.prompt("xu_xuanfeng"), "对至多" + get.cnNumber(player.hp) + "名其他角色造成一点伤害", [1, player.hp], function (card, player, target) {
						return target != player;
					})
					.set("ai", function (target) {
						var player = _status.event.player;
						return get.damageEffect(target, player, player);
					})
					.forResult();
				if (resDmg?.bool && resDmg.targets?.length) {
					player.logSkill("xu_xuanfeng", resDmg.targets);
					const dmgTargets = resDmg.targets.slice().sortBySeat();
					for (const t of dmgTargets) {
						if (t.isIn()) await t.damage();
					}
				}
			}
		},
		intro: {
			name: "旋风",
			content: "mark",
		},
		subSkill: {
			damage: {
				forced: true,
				trigger: {
					player: "damageEnd",
				},
				async content(event, trigger, player) {
					const num = player.countMark("xu_xuanfeng") - player.hp;
					if (player.countMark("xu_xuanfeng") > player.hp) {
						player.removeMark("xu_xuanfeng", num);
					}
					if (player.countMark("xu_xuanfeng") == player.hp) {
						player.removeMark("xu_xuanfeng", player.hp);
						const res = await player
							.chooseTarget("对至多" + get.cnNumber(player.hp) + "名其他角色造成一点伤害", [1, player.hp], function (card, player, target) {
								return target != player;
							})
							.set("ai", function (target) {
								var player = _status.event.player;
								return get.damageEffect(target, player, player);
							})
							.forResult();
						if (res?.bool && res.targets?.length) {
							player.logSkill("xu_xuanfeng", res.targets);
							const targets = res.targets.slice().sortBySeat();
							for (const t of targets) {
								if (t.isIn()) await t.damage();
							}
						}
					}
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.6,
		},
	},
	xu_xuanfeng1: {
		direct: true,
		trigger: {
			global: "phaseEnd",
		},
		filter: function (event, player) {
			var list = [];
			game.getGlobalHistory("cardMove", function (evt) {
				if (evt.name == "lose") {
					if (evt.position == ui.discardPile) {
						for (var i of evt.cards) list.add(i);
					}
				} else {
					if (evt.name == "cardsDiscard") {
						for (var i of evt.cards) list.add(i);
					}
				}
			});
			return list.length;
		},
		async content(event, trigger, player) {
			const list = [];
			game.getGlobalHistory("cardMove", function (evt) {
				if (evt.name == "lose") {
					if (evt.position == ui.discardPile) {
						for (const i of evt.cards) {
							if (get.position(i, true) == "d") list.add(i);
						}
					}
				} else if (evt.name == "cardsDiscard") {
					for (const i of evt.cards) {
						if (get.position(i, true) == "d") list.add(i);
					}
				}
			});
			if (!list.length) return;
			const resBtn = await player
				.chooseCardButton(list, "请选择要使用的牌")
				.set("filterButton", function (button) {
					return _status.event.player.hasUseTarget({ name: button.link.name });
				})
				.forResult();
			if (!resBtn?.bool || !resBtn.links?.length) return;
			const card = resBtn.links[0];
			player.logSkill("xu_xuanfeng1", player);
			const resTarget = await player.chooseTarget("请选择一名角色使用此牌", true).forResult();
			if (resTarget?.bool && resTarget.targets?.length) {
				await resTarget.targets[0].chooseUseTarget(card, true);
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	/*"xu_yongjin2":{
                    forced:true,
                    trigger:{
                        player:"useCardAfter",
                    },
                    filter:function(event,player){
                    if(event.parent.name=='xu_yongjin2') return false;
            var card=game.createCard(event.card.name,event.card.suit,event.card.number,event.card.nature);
            for(var i=0;i<event.targets.length;i++){
                            if(event.targets[i].isAlive()&&player.canUse({name:event.card.name},event.targets[i],false,false)) return true;
                        }
            return false;
        },
                    async content(event, trigger, player) {
            var card=game.createCard(trigger.card.name,trigger.card.suit,trigger.card.number,trigger.card.nature);
                        var next=player.useCard(card,trigger.targets,false,'noai');
                        next.set('addCount',false);
                        next.set('animate',false);
                        next.set('audio', false);
                        next.set('nopopup',true);
                                player.actionHistory[player.actionHistory.length-1].useCard.pop();
        },
                },*/
	xu_baiban: {
		trigger: {
			global: "phaseBefore",
			player: "enterGame",
		},
		filter(event, player) {
			return event.name != "phase" || game.phaseNumber == 0;
		},
		firstDo: true,
		forced: true,
		async content(event, trigger, player) {
			event.delay = false;
			event.targets = game.filterPlayer();
			event.targets.remove(player);
			event.targets.sort(lib.sort.seat);
			event.targets2 = event.targets.slice(0);
			while (event.targets2.length) {
				const target = event.targets2.shift();
				target.addSkills("xu_baiban1");
				if (target.group == "wu") {
					var skills = target.getSkills(null, false, false).filter(function (i) {
						var info = get.info(i);
						return info && !info.charlotte;
					});
					skills.remove("xu_baiban1");
					if (skills.length) {
						player.addSkills(skills);
					}
				}
				await target.clearSkills();
				target.loseMaxHp(target.maxHp - 3);
			}
			/*for(const target of event.targets){
    /*const skills=target.getSkills(null,false,false).filter(function(i){
    return lib.skill.xu_baiban1.skillBlocker(i,player);
    });    
    skills.remove('xu_baiban1')
    
    }*/
		},
		_priority: Infinity,
		ai: {
			threaten: 1.3,
		},
	},
	xu_baiban1: {
		init(player, skill) {
			player.addSkillBlocker(skill);
		},
		onremove(player, skill) {
			player.removeSkillBlocker(skill);
		},
		charlotte: true,
		skillBlocker(skill, player) {
			return true;
		},
		mark: true,
		intro: {
			content(storage, player, skill) {
				var list = player.getSkills(null, false, false).filter(function (i) {
					//return lib.skill.xu_baiban1.skillBlocker(i,player);
				});
				if (list.length) return "失效技能：" + get.translation(list);
				return "所有技能已失效";
			},
		},
	},
	xu_jiba: {
		audio: "jiang",
		trigger: {
			global: "useCard",
		},
		filter(event, player) {
			return event.player.group != "wu";
		},
		forced: true,
		async content(event, trigger, player) {
			trigger.targets.length = 0;
			trigger.all_excluded = true;
			player.chat("允许你用了？");
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jiuchi: {
		mod: {
			cardUsable: function (card, player, num) {
				if (card.name == "jiu") return Infinity;
			},
		},
		group: ["xu_jiuchi1", "xu_jiuchi2"],
		audio: "jiuchi",
		enable: "chooseToUse",
		forced: true,
		filterCard: function (card) {
			return get.color(card) == "black";
		},
		viewAs: {
			name: "jiu",
		},
		position: "hes",
		viewAsFilter: function (player) {
			if (!player.countCards("hes", { color: "black" })) return false;
			return true;
		},
		check: function (cardx, player) {
			if (player && player == cardx.player) return true;
			if (_status.event.type == "dying") return 1;
			var player = _status.event.player;
			var shas = player.getCards("he", function (card) {
				return card != cardx && get.name(card, player) == "sha";
			});
			if (!shas.length) return -1;
			if (shas.length > 1 && (player.getCardUsable("sha") > 1 || player.countCards("he", "zhuge"))) {
				return 0;
			}
			shas.sort(function (a, b) {
				return get.order(b) - get.order(a);
			});
			var card = false;
			if (shas.length) {
				for (var i = 0; i < shas.length; i++) {
					if (shas[i] != cardx && lib.filter.filterCard(shas[i], player)) {
						card = shas[i];
						break;
					}
				}
			}
			if (card) {
				if (
					game.hasPlayer(function (current) {
						return (
							get.attitude(player, current) < 0 &&
							!current.hasShan() &&
							current.hp + current.countCards("he", { name: ["tao", "jiu"] }) > 1 + (player.storage.jiu || 0) &&
							player.canUse(card, current, true, true) &&
							!current.hasSkillTag("filterDamage", null, {
								player: player,
								card: card,
								jiu: true,
							}) &&
							get.effect(current, card, player) > 0
						);
					})
				) {
					return 4 - get.value(cardx);
				}
			}
			return -1;
		},
		ai: {
			threaten: 1.5,
			basic: {
				useful: function (card, i) {
					if (_status.event.player.hp > 1) {
						if (i == 0) return 4;
						return 1;
					}
					if (i == 0) return 7.3;
					return 3;
				},
				value: function (card, player, i) {
					if (player.hp > 1) {
						if (i == 0) return 5;
						return 1;
					}
					if (i == 0) return 7.3;
					return 3;
				},
			},
			order: function () {
				return get.order({ name: "sha" }) + 0.2;
			},
			result: {
				target: function (player, target) {
					if (target && target.isDying()) return 2;
					if (target && !target.isPhaseUsing()) return 0;
					if (lib.config.mode == "stone" && !player.isMin()) {
						if (player.getActCount() + 1 >= player.actcount) return 0;
					}
					var shas = player.getCards("he", "sha");
					if (shas.length > 1 && (player.getCardUsable("sha") > 1 || player.countCards("he", "zhuge"))) {
						return 0;
					}
					shas.sort(function (a, b) {
						return get.order(b) - get.order(a);
					});
					var card;
					if (shas.length) {
						for (var i = 0; i < shas.length; i++) {
							if (lib.filter.filterCard(shas[i], target)) {
								card = shas[i];
								break;
							}
						}
					} else if (player.hasSha() && player.needsToDiscard()) {
						if (player.countCards("he", "hufu") != 1) {
							card = { name: "sha" };
						}
					}
					if (card) {
						if (
							game.hasPlayer(function (current) {
								return (
									get.attitude(target, current) < 0 &&
									target.canUse(card, current, true, true) &&
									!current.hasSkillTag("filterDamage", null, {
										player: player,
										card: card,
										jiu: true,
									}) &&
									get.effect(current, card, target) > 0
								);
							})
						) {
							return 1;
						}
					}
					return 0;
				},
			},
			tag: {
				save: 1,
				recover: 0.1,
			},
		},
		prompt: "将一张黑色牌当酒使用",
	},
	xu_jiuchi1: {
		trigger: {
			player: "useCard",
		},
		marktext: "酒池",
		intro: {
			name: "酒池",
			content: "你喝了$桶酒",
		},
		filter: function (event, player) {
			if (event.card.name == "jiu") return true;
			return false;
		},
		frequent: true,
		async content(event, trigger, player) {
			player.gainMaxHp();
			player.addMark("xu_jiuchi1", 1, false);
			player.say(["此酒，甚烈!", "此酒，些许清淡"].randomGet());
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jiuchi2: {
		trigger: {
			global: "phaseAfter",
		},
		direct: true,
		async content(event, trigger, player) {
			player.removeMark("xu_jiuchi1", player.countMark("xu_jiuchi1"));
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_baonue: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		selectTarget: -1,
		filterTarget: function (card, player, target) {
			return target != player;
		},
		contentBefore() {
			event.getParent()._xu_baonue_count = [0, 0];
		},
		async content(event, trigger, player) {
			const target = event.target;
			const choiceList = ["将一张手牌交给" + get.translation(player), "本回合赋予即死效果并弃置一张牌"];
			const choices = ["选项一", "选项二"];
			if (target.countCards("h") == 0) {
				choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
				choices.remove("选项一");
			}
			const resCtrl = await target
				.chooseControl()
				.set("controls", choices)
				.set("choiceList", choiceList)
				.set("prompt", "请选择一项")
				.set("ai", () => {
					const choices = _status.event.controls.slice();
					if (!_status.event.player.countCards("h")) choices.remove("选项一");
					return choices.randomGet();
				})
				.forResult();
			if (resCtrl?.control == "选项一") {
				const resCard = await target.chooseCard("h", "暴虐：将一张手牌交给" + get.translation(player), true).forResult();
				if (resCard?.bool && resCard.cards?.length) {
					await target.give(resCard.cards, player);
					await player.gainMaxHp();
					event.getParent()._xu_baonue_count[0]++;
				}
			} else {
				target.addTempSkill("xu_baonue1");
				await target.chooseToDiscard("he", true);
				event.getParent()._xu_baonue_count[1]++;
			}
		},
		contentAfter() {
			var list = event.getParent()._xu_baonue_count;
			if (list[0] < list[1]) {
				player.skip("phaseJieshu");
				player.addMark("xu_baonue_mark");
				player.addTempSkill("xu_baonue_mark");
			} else player.useSkill("xu_benghuai");
		},
		subSkill: {
			mark: {
				marktext: "暴虐",
				intro: {
					content: "跳过你本回合的结束阶段<br>已跳过#个结束阶段",
				},
			},
		},
		ai: {
			order: "10",
			result: {
				player: 9,
				target: 1.5,
			},
		},
	},
	xu_baonue1: {
		trigger: {
			player: "dyingBefore",
		},
		forced: true,
		async content(event, trigger, player) {
			player.die();
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_benghuai: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "phaseJieshuBegin",
		},
		forced: true,
		check: function () {
			return false;
		},
		filter: function (event, player) {
			return !player.isMinHp();
		},
		async content(event, trigger, player) {
			const res = await player
				.chooseControl("失去体力", "减少上限", function (event, player) {
					if (player.hp == player.maxHp) return "失去体力";
					if (player.hp < player.maxHp - 1 || player.hp <= 2) return "减少上限";
					return "失去体力";
				})
				.set("prompt", "崩坏：失去2点体力或减2点体力上限")
				.forResult();
			if (res?.control == "失去体力") {
				await player.loseHp(2);
			} else {
				await player.loseMaxHp(true, 2);
			}
		},
		ai: {
			threaten: 0.5,
			neg: true,
		},
	},
	xu_chenglue: {
		mark: true,
		forced: true,
		zhuanhuanji: true,
		marktext: "☯",
		intro: {
			content: function (storage, player, skill) {
				var str = player.storage.xu_chenglue ? "摸牌阶段你改为观看牌堆底三张牌并获得其中两张牌，然后直到本回合结束，你使用与此牌花色相同的牌无距离和次数限制且你从另一端摸牌直至下次发动此技能" : "摸牌阶段你改为观看牌堆顶三张牌并获得其中两张牌，然后直到本回合结束，你使用与此牌花色相同的牌无距离和次数限制且你从另一端摸牌直至下次发动此技能";
				if (player.storage.xu_chenglue1) {
					str += "<br><li>当前花色：";
					str += get.translation(player.storage.xu_chenglue1);
				}
				return str;
			},
		},
		trigger: {
			player: "phaseDrawBegin",
		},
		audio: "ext:虚界/audio:2",
		async content(event, trigger, player) {
			trigger.cancel();
			let res;
			if (player.storage.xu_chenglue == true) {
				const card = get.bottomCards(3);
				await game.cardsGotoPile(card.slice());
				res = await player
					.chooseButton(["成略(牌堆底)：选择获得两张牌", card.slice(0)], true, 2)
					.set("ai", function (button) {
						return get.value(button.link, _status.event.player);
					})
					.forResult();
				player.addSkill("xu_shicai_mark");
				player.removeSkill("xu_chenglue_draw");
			} else if (!player.hasSkill("xu_chenglue_draw")) {
				const cards = get.cards(3);
				await game.cardsGotoPile(cards.slice().reverse(), "insert");
				res = await player
					.chooseButton(["成略(牌堆顶)：选择获得两张牌", cards.slice(0)], true, 2)
					.set("ai", function (button) {
						return get.value(button.link, _status.event.player);
					})
					.forResult();
				player.addSkill("xu_chenglue_draw");
				player.removeSkill("xu_shicai_mark");
			}
			player.changeZhuanhuanji("xu_chenglue");
			if (res?.bool && res.links?.length) {
				const next = player.gain(res.links, "gain2");
				next.gaintag.add("xu_chenglue");
				await next;
				player.storage.xu_chenglue1 = [];
				for (let i = 0; i < res.links.length; i++) {
					player.storage.xu_chenglue1.add(get.suit(res.links[i], player));
				}
				player.syncStorage("xu_chenglue1");
				player.markSkill("xu_chenglue");
				player.addTempSkill("xu_chenglue1");
			}
		},
		ai: {
			order: 2.7,
			result: {
				player: function (player) {
					if (!player.storage.xu_chenglue && player.countCards("h") < 3) return 0;
					return 1;
				},
			},
		},
	},
	xu_chenglue_draw: {
		trigger: {
			player: "drawBegin",
		},
		forced: true,
		async content(event, trigger, player) {
			trigger.bottom = true;
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_chenglue1: {
		mod: {
			cardUsable: function (card, player) {
				var cards = player.storage.xu_chenglue1;
				for (var i = 0; i < cards.length; i++) {
					if (cards[i] == get.suit(card)) return Infinity;
				}
			},
			targetInRange: function (card, player) {
				var cards = player.storage.xu_chenglue1;
				for (var i = 0; i < cards.length; i++) {
					if (cards[i] == get.suit(card)) return true;
				}
			},
		},
		onremove: true,
	},
	xu_shicai: {
		audio: "nzry_shicai_2",
		trigger: {
			player: ["useCardAfter"],
			target: "useCardToTargeted",
		},
		filter: function (event, player, name) {
			if (event.cards.filterInD().length <= 0) return false;
			var history = player.getHistory("useCard");
			var evt = name == "useCardAfter" ? event : event.getParent();
			for (var i = 0; i < history.length; i++) {
				if (history[i] != evt && get.suit(history[i].card) == get.suit(event.card)) return false;
				else if (history[i] == evt) return true;
			}
			return false;
		},
		prompt2: function (event, player) {
			var str = "",
				storage = player.getStorage("xu_shicai");
			/*for(var i=0;i<storage.length;i++){
                            str+=get.translation(storage[i]);
                        }*/
			if (player.hasSkill("xu_shicai_mark")) {
				str += "将" + get.translation(event.card) + "置于牌堆底";
			} else str += "将" + get.translation(event.card) + "置于牌堆顶";
			return str;
		},
		check: function (event, player) {
			if (get.type(event.card) == "equip") {
				if (get.subtype(event.card) == "equip6") return true;
				if (get.equipResult(player, event.target, event.card.name) <= 0) return true;
				var eff1 = player.getUseValue(event.card);
				var subtype = get.subtype(event.card);
				return (
					player.countCards("h", function (card) {
						return get.subtype(card) == subtype && player.getUseValue(card) >= eff1;
					}) > 0
				);
			}
			return true;
		},
		async content(event, trigger, player) {
			player.addTempSkill("xu_shicai_clear");
			let cards = trigger.cards.filterInD();
			if (cards.length > 1) {
				const next = player.chooseToMove("恃才：将牌按顺序置于牌堆顶");
				next.set("list", [["牌堆顶", cards]]);
				next.set("reverse", _status.currentPhase && _status.currentPhase.next ? get.attitude(player, _status.currentPhase.next) > 0 : false);
				next.set("processAI", function (list) {
					var cards = list[0][1].slice(0);
					cards.sort(function (a, b) {
						return (_status.event.reverse ? 1 : -1) * (get.value(b) - get.value(a));
					});
					return [cards];
				});
				const resMove = await next.forResult();
				if (resMove?.bool && resMove.moved && resMove.moved[0].length) {
					cards = resMove.moved[0].slice(0);
				}
			}
			if (!player.hasSkill("xu_shicai_mark")) {
				const topCards = cards.filter(c => get.position(c, true) == "o").reverse();
				if (topCards.length) {
					await game.cardsGotoPile(topCards, "insert");
					game.log(player, "将", topCards, "置于牌堆顶");
				}
			} else {
				const bottomCards = cards.slice().reverse();
				if (bottomCards.length) {
					await game.cardsGotoPile(bottomCards);
					player.popup("一下", "wood");
					game.log(player, "将", bottomCards.length, "张牌置于了牌堆底");
				}
			}
			await player.draw();
		},
		intro: {
			content: "已记录花色：$",
			onunmark: true,
		},
		group: "xu_shicai_count",
		subSkill: {
			mark: {},
			clear: {
				trigger: { global: "phaseUseAfter" },
				forced: true,
				charlotte: true,
				popup: false,
				async content(event, trigger, player) {
					player.unmarkSkill("xu_shicai");
					player.removeMark("xu_chenglue_mark", 4);
				},
			},
			count: {
				trigger: {
					player: "useCard",
				},
				forced: true,
				filter: function (event, player, name) {
					if (name != "useCard" && player == event.player) return false;
					var suit = get.suit(event.card);
					if (!lib.suit.includes(suit)) return false;
					//if(player.storage.xu_chenglue&&player.storage.xu_chenglue.contains(suit)) return false;
					return true;
				},
				async content(event, trigger, player) {
					player.markAuto("xu_shicai", [get.suit(trigger.card)]);
				},
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_cunmu: {
		enable: ["chooseToUse", "chooseToRespond"],
		audio: "ext:虚界/audio:2",
		filter: function (event, player) {
			if (
				player.getHistory("useSkill", evt => {
					return evt.skill == "xu_cunmu";
				}).length == 1
			)
				return false;
			const hs = player.getCards("he");
			if (!hs.length) return false;
			if (player.isMaxHp() && player.isMaxHandcard()) return false;
			for (var i of lib.inpile) {
				var type = get.type(i);
				if ((type == "basic" || type == "trick") && event.filterCard({ name: i }, player, event)) return true;
				if (i == "sha") {
					for (var j of lib.inpile_nature) {
						if (event.filterCard({ name: i, nature: j }, player, event)) return true;
					}
				}
			}
		},
		hiddenCard: function (player, name) {
			if (
				player.getHistory("useSkill", evt => {
					return evt.skill == "xu_cunmu";
				}).length == 1
			)
				return false;
			if (player.isMaxHp() && player.isMaxHandcard()) return false;
			return player.countCards("he") > 0;
		},
		chooseButton: {
			dialog: function (event, player) {
				var list = [];
				for (var i of lib.inpile) {
					var type = get.type(i);
					if (type == "basic" || type == "trick") {
						var card = { name: i, isCard: true };
						if (event.filterCard(card, player, event)) list.push([type, "", i]);
						if (i == "sha") {
							for (var j of lib.inpile_nature) {
								card.nature = j;
								if (event.filterCard(card, player, event)) list.push(["基本", "", "sha", j]);
							}
						}
					}
				}
				return ui.create.dialog("将一张牌当做即时牌使用", [list, "vcard"]);
			},
			check: function (button) {
				var player = _status.event.player;
				if (player.countCards("he", button.link[2]) > 0) return 0;
				if (button.link[2] == "wugu") return;
				var effect = player.getUseValue(button.link[2]);
				if (effect > 0) return effect;
				return 0;
			},
			backup: function (links, player) {
				return {
					filterCard: true,
					audio: "xu_cunmu",
					selectCard: 1,
					popname: true,
					check: function (card) {
						return 6 - get.value(card);
					},
					position: "he",
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						isCard: true,
					},
					onuse: function (links, player) {
						player.logSkill("xu_cunmu");
					},
				};
			},
			prompt: function (links, player) {
				return "将一张牌当做" + (get.translation(links[0][3]) || "") + get.translation(links[0][2]) + "使用";
			},
		},
		ai: {
			fireAttack: true,
			respondShan: true,
			respondSha: true,
			skillTagFilter: function (player) {
				if (player.countCards("he") > 0) return false;
			},
			order: 10,
			result: {
				player: function (player) {
					if (_status.event.dying) return get.attitude(player, _status.event.dying) > 0;
					return 1;
				},
			},
		},
	},
	xu_fuqi: {
		audio: "ext:虚界/audio:2",
		group: "xu_fuqi1",
		locked: true,
		forced: true,
		trigger: {
			player: "useCard",
		},
		mod: {
			cardUsable(card) {
				const color = get.color(card);
				if ((color === "black" || color === "unsure") && !card.isCard) return Infinity;
			},
		},
		filter(event, player) {
			return Boolean(event.card && event.targets?.some(t => t.hp >= player.hp));
		},
		async content(event, trigger, player) {
			trigger.directHit.addArray(game.filterPlayer(current => current.hp >= player.hp));
		},
		ai: {
			directHit_ai: true,
			skillTagFilter(player, tag, arg) {
				return Boolean(arg?.target && arg.target.hp >= player.hp);
			},
		},
	},
	xu_fuqi1: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		filterCard(card) {
			return get.type(card) == "equip";
		},
		viewAs: {
			name: "sha",
		},
		viewAsFilter(player) {
			return player.countCards("hes", { type: "equip" }) > 0;
		},
		hiddenCard(player, name) {
			return name == "sha" && player.countCards("hes", { type: "equip" }) > 0;
		},
		position: "hes",
		prompt: "将一张装备牌当【杀】使用",
		check(card) {
			const player = get.player();
			if (player.countCards("hes", { subtype: get.subtype(card) }) > 1) {
				return 11 - get.equipValue(card);
			}
			return 6 - get.equipValue(card);
		},
		ai: {
			respondSha: true,
			order() {
				return get.order({ name: "sha" }) + 0.5;
			},
			effect: {
				player_use(card, player) {
					if (_status.currentPhase != player) return;
					if (get.type(card) == "equip" && player.countCards("e", { subtype: get.subtype(card) }) && lib.filter.filterCard({ name: "sha" }, player)) {
						return 0;
					}
				},
			},
			threaten: 1.3,
		},
	},
	xu_xiandeng: {
		trigger: {
			global: "phaseBegin",
		},
		audio: "ext:虚界/audio:2",
		locked: true,
		forced: true,
		filter(event, player) {
			return event.player != player;
		},
		async content(event, trigger, player) {
			const isQuyi = player.name == "xu_quyi" || player.name2 == "xu_quyi";
			if (player.getSeatNum() == 1) {
				const alive = game.filterPlayer().sort((a, b) => b.getSeatNum() - a.getSeatNum());
				const lastPlayer = alive[0];
				if (lastPlayer && lastPlayer != player) {
					lastPlayer.addSkill("xu_xiandeng");
					game.log(player, "令末号位", lastPlayer, "获得了", "#g〖先登〗");
				}
				if (isQuyi) {
					await player.removeSkill("xu_xiandeng");
				} else {
					await player.loseHp();
				}
				return;
			}

			const firstDead = game.dead.some(p => p.getSeatNum() == 1);
			const prev = player.previous;
			if (!firstDead && prev && prev != player) {
				game.swapSeat(player, prev);
				game.log(player, "与上家", prev, "交换了座次");
				const phaseEvt = trigger.getParent("phase", true) || trigger;
				phaseEvt.finish();
				prev.addTempSkill("fengyin", { global: "phaseEnd" });
				game.delayx(0.5);
				player.insertPhase();
			} else {
				game.log("一号位已死亡，", player, "〖先登〗失效并失去1点体力");
				await player.loseHp();
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_forced: {
		init(player, skill) {
			player.addSkillBlocker(skill);
			player.addTip(skill, "锁定技失效");
		},
		onremove(player, skill) {
			player.removeSkillBlocker(skill);
			player.removeTip(skill);
		},
		charlotte: true,
		skillBlocker(skill, player) {
			return !lib.skill[skill].persevereSkill && !lib.skill[skill].charlotte && get.is.locked(skill, player);
		},
		mark: true,
		intro: {
			content(storage, player, skill) {
				var list = player.getSkills(null, false, false).filter(function (i) {
					return lib.skill.xu_forced.skillBlocker(i, player);
				});
				if (list.length) return "失效技能：" + get.translation(list);
				return "无失效技能";
			},
		},
	},
	xu_tiandao: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: ["damageBegin", "loseHpBegin", "loseMaxHpBegin"],
		},
		group: ["xu_tiandao_damage", "xu_tiandao_effect", "xu_tiandao_link"],
		forced: true,
		filter(event, player) {
			if (
				!game.hasPlayer(function (current) {
					return current != player && current.countCards("h") > 0;
				})
			)
				return false;
			return true;
		},
		async content(event, trigger, player) {
			const cards1 = player.showCards(get.cards(1)).cards;
			const result = await player
				.chooseTarget("展示一名其他角色的一张手牌", true, function (card, player, target) {
					if (player == target) return false;
					return target.countDiscardableCards(player, "h");
				})
				.set("ai", target => {
					if (player.isFriendOf(target)) return 0.4;
				})
				.forResult();
			game.log(get.color(cards1));
			const color1 = get.color(cards1);
			let map = {
				black: "黑色",
				red: "红色",
			};
			player.prompt(map[color1]);
			if (!result.bool) return;
			const target = result.targets[0];
			const resultx = await player.choosePlayerCard("h", target, true).forResult();
			if (!resultx.cards.length) return;
			const cards = resultx.cards;
			const card = cards[0];
			await player.showCards(cards, get.translation(player) + "发动了〖天道〗");
			const name = card.name;
			const color = get.color(card);
			if (get.color(cards1) == color) {
				await target.discard(card);
				await player.gain(cards1, "gain2");
				trigger.cancel();
			} else {
				await player.draw(get.translation(name).length);
				const targets = [player, target];
				for (let target of targets) {
					target.addTempSkill(event.name + "_feng");
					if (target.getStorage("xu_tiandao_feng").some(i => i[0] == color)) {
						let list = target.getStorage("xu_tiandao_feng").find(i => i[0] == color);
						list[1] = name;
					} else {
						target.markAuto("xu_tiandao_feng", [[color, name]]);
					}
				}
			}
		},
		subSkill: {
			feng: {
				charlotte: true,
				onremove(player, skill) {
					delete player.storage[skill];
				},
				mod: {
					cardname(card, player) {
						const storage = player.getStorage("xu_tiandao_feng");
						if (!storage.length) return;
						const list = storage.find(i => get.color(card, false) == i[0]);
						if (list) return list[1];
					},
				},
				intro: {
					content(storage, player) {
						return storage?.reduce((sum, list) => sum + "<li>" + get.translation(list) + "<br>", "");
					},
				},
			},
			damage: {
				trigger: {
					player: "damageEnd",
					source: "damageSource",
				},
				forced: true,
				async content(event, trigger, player) {
					player.addMark("xu_tiandao_damage");
				},
				marktext: "天",
				intro: {
					name: "天道",
					content: "你拥有#枚“天”",
				},
			},
			effect: {
				audio: "xu_tiandao",
				trigger: { global: "phaseBegin" },
				forced: true,
				async content(event, trigger, player) {
					let targets = game.filterPlayer();
					targets.remove(player);
					if (targets.length) {
						const target = targets.randomGet();
						if (!Array.isArray(player.storage.xu_tiandao_view)) {
							player.storage.xu_tiandao_view = [];
						}
						player.storage.xu_tiandao_view.add(target);
						target.markAuto("xu_tiandao_viewmark", player);
						player.addTempSkill("xu_tiandao_view");
					}
				},
			},
			link: {
				trigger: {
					global: "linkBegin",
				},
				forced: true,
				async content(event, trigger, player) {
					trigger.player.addTempSkill("fengyin");
				},
			},
			viewmark: {
				charlotte: true,
				marktext: "道",
				intro: {
					name: "天道",
					markcount: () => undefined,
					content(storage) {
						return "你已被洞悉";
					},
				},
				sub: true,
				sourceSkill: "xu_tiandao",
			},
			view: {
				charlotte: true,
				onremove(player, skill) {
					const targets = player.getStorage(skill);
					if (Array.isArray(targets)) {
						for (const target of targets) {
							if (target) target.unmarkAuto("xu_tiandao_viewmark", player);
						}
					}
					delete player.storage[skill];
				},
				ai: {
					viewHandcard: true,
					skillTagFilter(player, tag, arg) {
						if (!player.getStorage("xu_tiandao_view").includes(arg)) {
							return false;
						}
					},
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.6,
		},
	},
	xu_tianjie: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "roundStart",
		},
		mark: true,
		skillAnimation: true,
		animationStr: "天劫",
		animationColor: "golden",
		filter: function (event, player) {
			return player.countMark("xu_tiandao_damage") > 5;
		},
		async content(event, trigger, player) {
			player.say("审判之时已至!");
			const targets = game.filterPlayer(current => current != player).sort(lib.sort.seat);
			for (const target of targets) {
				if (target.isIn() && !target.isLinked()) {
					player.line(target, "green");
					await target.link();
				}
			}
			const num = Math.floor(player.countMark("xu_tiandao_damage") / 2);
			const res = await player.chooseTarget("对一名目标角色造成" + get.cnNumber(num) + "点雷电伤害", true, lib.filter.notMe).forResult();
			if (res?.bool && res.targets?.length) {
				await res.targets[0].damage("thunder", num);
				player.removeMark("xu_tiandao_damage", player.countMark("xu_tiandao_damage"));
			}
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_dunshi: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: ["damageEnd", "loseHpEnd"],
		},
		async content(trigger, event, player) {
			player.addTempSkill("xu_dunshi2", "roundStart");
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_dunshi2: {
		popup: false,
		nopop: true,
		mark: true,
		intro: {
			content: "你不能成为其他角色的牌的目标",
		},
		mod: {
			targetEnabled(card, player, target) {
				if (player != target) {
					return false;
				}
			},
		},
	},
	xu_gexi: {
		group: ["xu_gexi_trick", "xu_gexi_phase", "xu_gexi_draw"],
		audio: "ext:虚界/audio:2",
		subfrequent: "xu_gexi_phase",
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		frequent: true,
		filter(event, player) {
			//if(player == _status.currentPhase)return false
			if (player.countCards("h", card => card.hasGaintag("eternal_xu_gexi_tag")) == player.countCards("h")) return false;
			var evt = event.getl(player);
			return evt.cards2?.length && player.countCards("h") > 0 && event.getParent().name === "discard";
		},
		async content(trigger, event, player) {
			const result = await player
				.chooseCard(get.prompt("xu_gexi"), "将一张牌称为「席」", "h", function (card) {
					return !card.hasGaintag("eternal_xu_gexi_tag");
				})
				.set("ai", card => {
					return (
						(lib.card.list
							.slice()
							.map(list => list[2])
							.filter(name => {
								return card.name == name;
							}).length -
							1) /
						(get.value(card) || 0.5)
					);
				})
				.forResult();
			if (result.bool) {
				player.addGaintag(result.cards, "eternal_xu_gexi_tag");
			}
		},
		mod: {
			ignoredHandcard(card, player) {
				if (card.hasGaintag("eternal_xu_gexi_tag")) return true;
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && card.hasGaintag("eternal_xu_gexi_tag")) return false;
			},
			cardUsable(card) {
				if (get.number(card) === "unsure" || card.cards?.some(card => card.hasGaintag("eternal_xu_gexi_tag"))) return Infinity;
			},
			targetInRange(card, player, target) {
				if (get.number(card) === "unsure" || card.cards?.some(card => card.hasGaintag("eternal_xu_gexi_tag"))) return true;
			},
		},
		subSkill: {
			tag: {
				name: "席",
				sub: true,
				sourceSkill: "xu_gexi",
				_priority: 0,
			},
			draw: {
				trigger: {
					player: "phaseDrawBegin",
				},
				direct: true,
				filter(event, player) {
					return player.hasSkill("xu_dunshi2");
				},
				async content(event, trigger, player) {
					trigger.num = 0;
				},
			},
			phase: {
				trigger: {
					global: "phaseBegin",
				},
				filter(event, player) {
					return Array.from(ui.discardPile.childNodes || uicardPile.childNodes).some(card => card.hasGaintag("eternal_xu_gexi_tag"));
				},
				frequent: true,
				async content(event, trigger, player) {
					const cards = Array.from(ui.discardPile.childNodes || uicardPile.childNodes).filter(card => card.hasGaintag("eternal_xu_gexi_tag"));
					player.gain(cards, "gain2");
					player.when("phaseEnd").then(() => {
						player.loseToDiscardpile(player.getCards("hes", card => card.hasGaintag("eternal_xu_gexi_tag")));
					});
				},
			},
			trick: {
				trigger: { player: "useCardEnd" },
				filter(event, player) {
					if (!event.targets || event.targets.every(target => target == player)) return false;
					return (
						event.card &&
						get.type(event.card) == "trick" &&
						player.hasHistory("lose", evt => {
							if (evt.getParent() != event) return false;
							return Object.values(evt.gaintag_map).flat().includes("eternal_xu_gexi_tag");
						}) &&
						player.getAllHistory("useCard", function (evt) {
							if (!evt.isPhaseUsing(player)) return false;
							if (evt.targets.every(target => target == player)) return false;
							return true;
						})
					);
				},
				logTarget: "target",
				prompt2: "失去一点体力，本轮视为拥有一名其他角色的一个技能",
				async cost(event, trigger, player) {
					event.result = await player
						.chooseTarget(get.prompt2(event.skill), (card, player, target) => {
							return (
								player != target &&
								target.getSkills(null, false, false).filter(skill => {
									const info = get.info(skill);
									return info && !info.charlotte && !player.hasSkill(skill);
								}).length
							);
						})
						.set("ai", target => {
							if (get.attitude(get.player(), target) > 0) return get.event().getRand();
							return 0;
						})
						.forResult();
				},
				async content(event, trigger, player) {
					const target = event.targets[0];
					if (!target || !target.isIn()) return;
					await player.loseHp();
					const skills = target.getSkills(null, false, false).filter(skill => {
						const info = get.info(skill);
						return info && !info.charlotte && !player.hasSkill(skill);
					});
					if (!skills.length) return;
					const list = skills.map(skill => [
						skill,
						'<div class="popup text" style="width:calc(100% - 10px);display:inline-block"><div class="skill">' +
							(() => {
								let str = get.translation(skill);
								if (!lib.skill[skill]?.nobracket) str = "【" + str + "】";
								return str;
							})() +
							"</div><div>" +
							lib.translate[skill + "_info"] +
							"</div></div>",
					]);
					const result1 = await player
						.chooseButton(["选择获得一个技能", [list, "textbutton"]])
						.set("displayIndex", false)
						.set("ai", button => {
							const player = get.player();
							let info = get.info(button.link);
							if (info?.ai?.neg || info?.ai?.halfneg) return 0;
							return get.skillRank(button.link, "inout");
						})
						.forResult();
					if (!result1.links.length) return;
					await player.addTempSkills(result1.links[0], "roundStart");
					target.tempBanSkill(result1.links[0], "roundStart");
				},
			},
		},
		/*async cost(event,trigger,player){
    event.result = await player
                .chooseTarget(get.prompt("clanjiewu"), "令一名角色的手牌在本阶段对你可见")
                .set("ai", target => {
                    let items = target.getCards("h");
                    let count = [...new Set(items.map(item => get.suit(item, target)))].length;
                    const player = get.player();
                    return (4 - count) * get.effect(target, { name: "draw" }, target, player);
                })
                .forResult();
        },
        async content(event, trigger, player) {
            const target = event.targets[0];
            player.markAuto(event.name + "_effect", target);
            player.addSkill(event.name + "_effect");
            player
                .when({ global: "phaseUseAfter" })
                .filter(evt => evt === trigger)
                .then(() => player.removeSkill("clanjiewu_effect"));*/
		/*onremove: true,
        intro: {
            "name2": "席",
            markcount(storage, player) {
                return player.countMark("xu_gexi") - player.countMark("xu_gexi_used");
            },
            content(storage, player) {
                return `剩余可用${player.countMark("xu_gexi") - player.countMark("xu_gexi_used")}次`;
            },
        },
        subSkill: {
            used: {
                charlotte: true,
                onremove: true,
                sub: true,
                sourceSkill: "xu_gexi",
                "_priority": 0,
            },
        },*/
		ai: {
			threaten: 1.3,
		},
	},
	xu_zhuixi: {
		trigger: {
			player: "useCard1",
		},
		forced: true,
		popup: false,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return event.getParent(2).skill != "xu_zhuixi_use";
		},
		async content(event, trigger, player) {
			player.storage.xu_zhuixi++;
		},
		init: function (player) {
			if (!player.storage.xu_zhuixi) player.storage.xu_zhuixi = [];
		},
		mark: true,
		intro: {
			markcount: () => undefined,
			content: function (storage) {
				if (storage % 2 == 0) {
					return "下一张是奇数";
				}
				if (storage % 2 == 1) {
					return "下一张是偶数";
				}
				if (storage == 0) {
					return "未使用牌";
				}
			},
		},
		group: "xu_zhuixi_use",
		subSkill: {
			use: {
				trigger: {
					player: "useCard",
				},
				audio: "xu_zhuixi",
				forced: true,
				filter(event, player) {
					if (event.parent.name == "xu_zhuixi_use") return false;
					if (!event.targets || !event.card) return false;
					if (player.getAllHistory("useCard").indexOf(event) % 2 != 0) return false;
					return get.tag(event.card, "damage") > 0;
				},
				async content(event, trigger, player) {
					trigger.effectCount++;
					if (trigger.parent.addCount != false) {
						trigger.parent.addCount = false;
						player.getStat().card[get.name(trigger.card)]--;
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_lulve: {
		enable: "phaseUse",
		audio: "ext:虚界/audio:2",
		usable: 1,
		group: "xu_lulve_show",
		subfrequent: ["xu_lulve_show"],
		filterTarget: function (card, player, target) {
			return player != target;
		},
		async content(event, trigger, player) {
			const target = event.target;
			await player.turnOver();
			const choiceList = ["交给" + get.translation(player) + "所有牌", "令" + get.translation(player) + "翻回正面并令其获得一张伤害牌", "本回合不能使用/打出牌"];
			const choices = ["选项一", "选项二", "选项三"];
			if (target.countCards("hes") == 0) {
				choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
				choices.remove("选项一");
			}
			const res = await target
				.chooseControl()
				.set("controls", choices)
				.set("choiceList", choiceList)
				.set("prompt", "请选择一项")
				.set("ai", () => {
					const choices = _status.event.controls.slice();
					return choices.randomGet();
				})
				.forResult();
			if (res?.control == "选项一") {
				player.logSkill("xu_lulve", target);
				await target.give(target.getCards("hes"), player);
			} else if (res?.control == "选项二") {
				player.logSkill("xu_lulve", target);
				await player.turnOver(false);
				const card = get.cardPile2(card => get.tag(card, "damage"));
				if (card) await player.gain(card, "gain");
			} else if (res?.control == "选项三") {
				player.logSkill("xu_lulve", target);
				target.addTempSkill("xu_lulve1");
				game.log(target, "本回合不能使用/打出牌");
			}
		},
		ai: {
			order: 9,
			result: {
				player(player, target) {
					if (get.attitude(player, target) <= 0) return 1;
					return 0;
				},
			},
		},
		subSkill: {
			show: {
				trigger: {
					global: ["turnOverEnd", "linkEnd", "showCharacterEnd", "hideCharacterEnd", "removeCharacterEnd"],
				},
				audio: "xu_lulve",
				frequent: true,
				filter: function (event, player) {
					return player != event.player && event.player.countCards("h") > 0;
				},
				async content(event, trigger, player) {
					await trigger.player.showHandcards();
					const cards = trigger.player.getCards("h");
					if (!cards.length) return;
					const res = await player
						.chooseCardButton(cards, true, "掳掠：你获得" + get.translation(trigger.player) + "手牌中的一张牌并可使用之")
						.set("ai", function (button) {
							return get.value(button.link, _status.event.player);
						})
						.forResult();
					if (res?.bool && res.links?.length) {
						await player.gain(res.links, "gain2");
						await player.chooseUseTarget(res.links[0], false, "nodistance");
					}
				},
			},
		},
	},
	xu_lulve1: {
		mark: true,
		mod: {
			cardEnabled: function () {
				return false;
			},
			cardRespondable: function () {
				return false;
			},
			cardSavable: function () {
				return false;
			},
		},
		intro: {
			content: "不能使用或打出牌",
		},
	},
	xu_danshou: {
		trigger: {
			global: ["gainEnd", "loseEnd"],
		},
		popup: false,
		forced: true,
		group: ["xu_danshou_card", "xu_danshou_damage"],
		audio: "ext:虚界/audio:2",
		async content(event, trigger, player) {},
		marktext: "胆守",
		mark: true,
		intro: {
			markcount() {
				let num = 0;
				game.filterPlayer(function (current) {
					num += current.countCards("h");
				});
				let num1 = Math.ceil(num / game.filterPlayer().length);
				return num1;
			},
			content() {
				let num = 0;
				game.filterPlayer(function (current) {
					num += current.countCards("h");
				});
				let num1 = Math.ceil(num / game.filterPlayer().length);
				let str = "<li>当前均值：";
				return (str += num1);
			},
		},
		subSkill: {
			card: {
				trigger: {
					target: "useCardToTargeted",
				},
				audio: "xu_danshou",
				locked: true,
				filter(event, player) {
					return (event.player != player && player.countCards("he") >= event.player.countCards("h")) || (event.targets?.includes(player) && ["basic", "trick"].includes(get.type2(event.card))); /*&& !player.hasHistory("gain", evt => evt.getParent().name == "draw" && evt.getParent(2).name == "xu_danshou");*/
				},
				usable() {
					if (lib.config.extension_虚界_xu_zhuran == "false") return Infinity;
					return 4;
				},
				async cost(event, trigger, player) {
					const skillName = event.name.slice(0, -5);
					let num = 0;
					game.countPlayer2(current => {
						num += current.getHistory("useCard").filter(evt => ["basic", "trick"].includes(get.type2(evt.card)) && evt.targets?.includes(player)).length;
					});
					if (num > 3) num = 3;
					const prompt = trigger.targets.length > 1 ? "令" + get.translation(trigger.player) + "成为目标" : [];
					const result = await player
						.chooseBool(`${get.prompt(skillName)}（可摸${get.cnNumber(num)}张牌）`, get.translation(prompt))
						.set("ai", () => {
							return _status.event.choice;
						})
						.set(
							"choice",
							(function () {
								if (player.isPhaseUsing()) {
									if (
										player.countCards("h", function (card) {
											return ["basic", "trick"].includes(get.type(card, "trick")) && player.canUse(card, player, null, true) && get.effect(player, card, player) > 0 && player.getUseValue(card, null, true) > 0;
										})
									)
										return false;
									return true;
								}
								if (num > 2) return true;
								var card = trigger.card;
								if (get.tag(card, "damage") && player.hp <= trigger.getParent().baseDamage && (!get.tag(card, "respondShan") || !player.hasShan("all")) && (!get.tag(card, "respondSha") || !player.hasSha())) return true;
								var source = _status.currentPhase;
								if (source?.isIn()) {
									var todis = source.countCards("h") - source.needsToDiscard();
									if (
										todis <=
											Math.max(
												Math.min(
													2 + (source.hp <= 1 ? 1 : 0),
													player.countCards("he", function (card) {
														return get.value(card, player) < Math.max(5.5, 8 - todis);
													})
												),
												player.countCards("he", function (card) {
													return get.value(card, player) <= 0;
												})
											) &&
										get.damageEffect(source, player, player) > 0
									)
										return false;
									if (!source.isPhaseUsing() || get.attitude(player, source) > 0) return true;
									if (card.name == "sha" && !source.getCardUsable("sha")) return true;
								}
								return Math.random() < num / 3;
							})()
						)
						.forResult();
					event.result = {
						bool: result.bool,
						cost_data: num,
					};
				},
				async content(event, trigger, player) {
					var num = event.cost_data;
					await player.draw(num);
					if (trigger.targets && trigger.targets.length > 1) {
						await trigger.targets.remove(player);
						trigger.getParent().targets.push(trigger.player);
						game.log(trigger.player, "代替", player, "成为", "#g【" + get.translation(trigger.card) + "】", "的目标");
					}
					var num1 = 0;
					game.countPlayer(function (current) {
						num1 += current.countCards("h");
					});
					var num2 = Math.ceil(num1 / game.filterPlayer().length);
					game.log(num2);
					var num3 = player.countCards("h") - num2;
					if (player.isMinHandcard()) {
						await player.drawTo(num2);
					}
					if (player.isMaxHandcard() && num3 > 0) {
						player.chooseToDiscard(true, num3);
					}
				},
			},
			ai: {
				threaten: 0.7,
				effect: {
					target: function (card, player, target, current) {
						if (typeof card != "object" || !["basic", "trick"].includes(get.type(card, "trick"))) return;
						var num = 0;
						game.countPlayer2(function (current) {
							var history = current.getHistory("useCard");
							for (var j = 0; j < history.length; j++) {
								if (["basic", "trick"].includes(get.type(history[j].card, "trick")) && history[j].targets && history[j].targets.includes(player)) num++;
							}
						});
						if (player == target && current > 0) return [1.1, num];
						return [0.9, num];
					},
				},
			},
			mark: {
				charlotte: true,
				onremove(player, skill) {
					player.clearMark("xu_danshou_damage", false);
				},
			},
			damage: {
				trigger: {
					player: "gainAfter",
				},
				forced: true,
				filter: function (event, player) {
					if (event.getParent(2).skill == "xu_danshou_card") return false;
					if (event.getg(player).length < 2) return false;
					return true;
				},
				async content(event, trigger, player) {
					player.addTempSkill("xu_danshiu_damage", "phaseEnd");
					const num = player.countSkill(event.name);
					if (num > 3) {
						const result = await player
							.chooseTarget(true, [1, num], function (card, player, target) {
								return target != player;
							})
							.set("ai", function (target) {
								return -get.attitude(_status.event.player, target);
							})
							.forResult();
						if (result?.bool) {
							for (const target of result.targets) {
								target.damage();
							}
						}
					} else player.addMark(event.name, 1, false);
				},
				mod: {
					maxHandcard(player, num) {
						return num + player.countMark("xu_danshou_damage");
					},
				},
				markimage: "image/card/handcard.png",
				intro: {
					content: "手牌上限+#",
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jxqd: {
		trigger: {
			global: ["logSkill", "useSkillAfter"],
		},
		forced: true,
		charlotte: true,
		superCharlotte: true,
		audio: "ext:虚界/audio:3",
		group: ["xu_jxqd_view", "xu_jxqd_discard"],
		filter: function (event, player) {
			let skill = event.sourceSkill || event.skill;
			let info = get.info(skill);
			while (true) {
				if (!info || info.equipSkill) return false;
				if (info && !info.sourceSkill) break;
				skill = info.sourceSkill;
				info = get.info(skill);
			}
			return player != event.player;
		},
		async content(event, trigger, player) {
			lib.skill.pingjian.initList();
			const list = _status.characterlist.randomGets(5);
			const res = await player.chooseButton(["金星驱动:请选择一个武将获得其全部技能", [list, "character"]]).forResult();
			if (!res?.bool || !res.links?.length) return;
			const name = res.links[0];
			if (name && lib.character[name]) {
				const skills = lib.character[name][3];
				game.broadcastAll(
					function (name, player) {
						player.maxHp = get.infoMaxHp(lib.character[name][2]);
						player.hp = get.infoHp(lib.character[name][2]);
						player.node.name.dataset.nature = get.groupnature(player.group);
					},
					name,
					player
				);
				player.update();
				player.addAdditionalSkill("xu_shenquan", skills);
				game.log(player, "获得了", "#g【" + get.translation(res.links) + "】", "的全部技能");
				game.playAudio("..", "extension", "虚界", "image", "audio", "xu_jxqd");
			}
		},
		subSkill: {
			view: {
				firstDo: true,
				forced: true,
				trigger: {
					player: "dying",
				},
				usable: 1,
				async content(event, trigger, player) {
					player.hp = player.maxHp;
				},
			},
			discard: {
				trigger: {
					player: "loseBegin",
				},
				forced: true,
				charlotte: true,
				filter: function (event, player) {
					return event.type == "discard";
				},
				async content(event, trigger, player) {
					trigger.cancel();
				},
			},
			/*recover:{
     trigger:{
      player:'recoverBegin'  
     },   
     async content(event, trigger, player) {
      trigger.num+=2;  
     },
    },*/
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_shensu: {
		trigger: {
			player: ["phaseZhunbeiBefore", "phaseJieshuBefore"],
		},
		audio: "ext:虚界/audio:2",
		firstDo: true,
		check() {
			return true;
		},
		async content(event, trigger, player) {
			const list = ["判定", "摸牌", "出牌", "弃牌"];
			const choice = list.randomGet();
			const res = await player
				.chooseControl(choice)
				.set("prompt", "神速：这是你替换的阶段")
				.set("ai", function () {
					return 0;
				})
				.set("target", player)
				.forResult();
			const map = {
				phaseZhunbei: "准备阶段",
				phaseJieshu: "结束阶段",
			};
			switch (res?.control) {
				case "判定": {
					trigger.cancel();
					const next = player.phaseJudge();
					event.next.remove(next);
					trigger.next.push(next);
					game.log(player, "将", map[trigger.name], "#g", "改为", "#g" + res.control, "#g阶段");
					player.addTempSkill("xu_shensu_respond");
					await player.chooseUseTarget({ name: "sha", isCard: true }, true, "nodistance");
					const delayList = get.inpile("delay");
					const card = game.createCard(delayList.randomGet());
					await player.addJudge(card);
					await player.turnOver();
					break;
				}
				case "摸牌": {
					trigger.cancel();
					const next = player.phaseDraw();
					event.next.remove(next);
					trigger.next.push(next);
					game.log(player, "将", map[trigger.name], "#g", "改为", "#g" + res.control, "#g阶段");
					player.addMark("xu_shensu");
					player.addTempSkill("xu_shensu_clear");
					await player.chooseUseTarget({ name: "sha", isCard: true }, true, "nodistance");
					break;
				}
				case "出牌": {
					trigger.cancel();
					const next = player.phaseUse();
					event.next.remove(next);
					trigger.getParent("phase").next.push(next);
					game.log(player, "将", map[trigger.name], "#g", "改为", "#g" + res.control, "#g阶段");
					await player.chooseUseTarget({ name: "sha", isCard: true }, true, false, "nodistance");
					await player.turnOver(true);
					break;
				}
				case "弃牌": {
					trigger.cancel();
					const next = player.phaseDiscard();
					event.next.remove(next);
					trigger.next.push(next);
					game.log(player, "将", map[trigger.name], "#g", "改为", "#g" + res.control, "#g阶段");
					player.addSkill("xu_shensu_lose");
					await player.chooseUseTarget({ name: "sha", isCard: true }, true, "nodistance");
					break;
				}
			}
		},
		mod: {
			selectTarget: function (card, player, range) {
				if (range[1] == -1) return;
				if (card.name == "sha" && player.hasMark("xu_shensu")) range[1]++;
			},
		},
		ai: {
			order: 8,
		},
		subSkill: {
			lose: {
				trigger: {
					player: "useCardToPlayered",
				},
				logTarget: "target",
				filter: function (event, player) {
					if (event.card.name != "sha") return false;
					return true;
				},
				silent: true,
				direct: true,
				async content(event, trigger, player) {
					player.discardPlayerCard("hej", trigger.target);
					player.removeSkill("xu_shensu_lose");
				},
			},
			clear: {
				trigger: {
					player: "useCard",
				},
				filter: function (event, player) {
					if (event.card.name != "sha") return false;
					return true;
				},
				firstDo: true,
				silent: true,
				direct: true,
				async content(event, trigger, player) {
					player.removeMark("xu_shensu", player.countMark("xu_shensu"));
				},
			},
			respond: {
				trigger: {
					player: "useCardToPlayered",
				},
				logTarget: "target",
				filter: function (event, player) {
					if (event.card.name != "sha") return false;
					return true;
				},
				silent: true,
				direct: true,
				async content(event, trigger, player) {
					trigger.directHit.addArray(
						game.filterPlayer(function (current) {
							return current != player;
						})
					);
					player.removeSkill("xu_shensu_respond");
				},
			},
		},
	},
	xu_shebian: {
		trigger: {
			global: ["turnOverEnd", "linkEnd"],
		},
		audio: "ext:虚界/audio:2",
		frequent: true,
		filter: function (event, player) {
			if (event.name == "link") return event.player.isLinked();
			return true;
		},
		async content(event, trigger, player) {
			var list = ["摸牌", "回血"];
			if (lib.config.extension_虚界_xu_xiahouyuan != "false") list.remove("回血");
			if (trigger.player.isHealthy()) list.remove("回血");
			const result = await player
				.chooseControl(list)
				.set("prompt", "神速：摸一张牌或令" + get.translation(trigger.player) + "回复一点体力")
				.set("ai", () => {
					var choices = _status.event.controls.slice();
					if (trigger.player.isHealthy()) choices.remove("选项二");
					return choices.randomGet();
				})
				.forResult();
			if (result.control == "摸牌") {
				await player.draw();
			} else await trigger.player.recover();
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_sheyan: {
		group: "xu_sheyan_lose",
		trigger: {
			global: "useCardToPlayered",
		},
		time() {
			let date = new Date();
			return date.getHours() >= 14 && date.getHours() < 24;
		},
		usable(skill, player) {
			if (lib.config.extension_虚界_xu_dongyun == "false") return player.hp;
			return 1;
		},
		init(player, skill) {
			player.storage[skill] = 0;
		},
		currenttime() {
			let date = new Date();
			let hour = date.getHours();
			var hour1 = 0;
			if (hour < 14) hour1 = 14 - hour;
			return hour1;
		},
		mark: true,
		intro: {
			markcount: () => undefined,
			content(num, player, storage) {
				var num = player.hp,
					str = "①剩余可用次数：",
					num1 = Math.max(0, num - player.getHistory("useSkill", evt => evt.skill === "xu_sheyan").length);
				var str1 = "<br>②剩余可用次数：";
				var num2 = Math.max(0, num - player.getHistory("useSkill", evt => evt.skill === "xu_sheyan_lose").length);
				if (lib.config.extension_虚界_xu_dongyun == "false") return (str += num1) + (str1 += num2);
				return "请去扩展设置解锁完全体";
			},
		},
		audio: "ext:虚界/audio:2",
		frequent: true,
		findSkill(event) {
			let skill = "",
				count = 0;
			do {
				count++;
				let name = event.getParent(count)?.name;
				if (!name) break;
				if (name.startsWith("pre_")) name = name.slice(4);
				if (name.endsWith("_backup")) name = name.slice(0, name.lastIndexOf("_backup"));
				if (name.endsWith("ContentBefore")) name = name.slice(0, name.lastIndexOf("ContentBefore"));
				if (name.endsWith("ContentAfter")) name = name.slice(0, name.lastIndexOf("ContentAfter"));
				if (name.endsWith("_cost")) name = name.slice(0, name.lastIndexOf("_cost"));
				skill = get.sourceSkillFor(name);
				const info = get.info(skill);
				if (!info || !Object.keys(info).length || info.charlotte || info.equipSkill || lib.skill.global.includes(skill)) continue;
				return skill;
			} while (true);
			return null;
		},
		filter(event, player) {
			const skill = lib.skill.xu_sheyan.findSkill(event);
			if (!event.targets) return false;
			if (!event.isFirstTarget) return false;
			var info = get.info(event.card);
			if (info.type != "basic" && info.type != "trick") return false;
			return (
				game.hasPlayer(function (current) {
					return !event.targets.includes(current) && lib.filter.targetEnabled2(event.card, event.player, current);
				}) && !skill
			);
		},
		async cost(event, trigger, player) {
			var target = game.filterPlayer();
			target.remove(player);
			const choiceList = ["为" + get.translation(trigger.card) + "增加一个目标", "为" + get.translation(trigger.card) + "减少一个目标"];
			const choices = ["选项一", "选项二", "cancel2"];
			if (trigger.targets.length == 1 && target.length == 1) {
				choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
				choices.remove("选项一");
			}
			const result = await player
				.chooseControl()
				.set("controls", choices)
				.set("choiceList", choiceList)
				.set("ai", function (player, event) {
					var trigger = _status.event.getTrigger();
					var player = _status.event.player;
					return get.effect(trigger.player, trigger.card, player, player);
				})
				.set("targets", trigger.targets)
				.set("card", trigger.card)
				.forResult();
			if (result.control == "cancel2") {
				player.restoreSkill("xu_sheyan");
			} else {
				event.result = {
					bool: true,
					cost_data: result.control,
				};
			}
		},
		async content(event, trigger, player) {
			const control = event.cost_data;
			game.log(control);
			if (control == "选项一") {
				event.type = "add";
			} else event.type = "remove";
			if (event.type == "add") {
				var result = await player
					.chooseTarget(event.unchosen ? get.prompt("xu_sheyan") : null, "为" + get.translation(trigger.card) + "增加一个目标", function (card, player, target) {
						var trigger = _status.event.getTrigger();
						return !trigger.targets.includes(target) && lib.filter.targetEnabled2(trigger.card, trigger.player, target);
					})
					.set("ai", function (target) {
						var trigger = _status.event.getTrigger();
						return get.effect(target, trigger.card, trigger.player, _status.event.player);
					})
					.forResult();
			} else {
				var result = await player
					.chooseTarget(event.unchosen ? get.prompt("xu_sheyan") : null, "为" + get.translation(trigger.card) + "减少一个目标", function (card, player, target) {
						return _status.event.targets.includes(target);
					})
					.set("ai", function (target) {
						var trigger = _status.event.getTrigger();
						return -get.effect(target, trigger.card, trigger.player, _status.event.player);
					})
					.set("targets", trigger.targets)
					.forResult();
			}
			if (!result.bool) return;
			event.target = result.targets[0];
			if (event.type == "add") {
				trigger.targets.add(event.target);
			} else {
				trigger.getParent().excluded.add(event.target);
			}
		},
		ai: {
			expose: 0.2,
		},
		subSkill: {
			lose: {
				trigger: {
					global: "loseAfter",
				},
				audio: "xu_sheyan",
				usable(skill, player) {
					if (lib.skill.xu_sheyan.time()) return player.hp;
					return 1;
				},
				filter(event, player) {
					var evt = event.getl(event.player);
					const skill = lib.skill.xu_sheyan_lose.findSkill(event);
					return evt.cards2 && evt.cards2.length > 0 && skill;
				},
				findSkill(event) {
					let skill = "",
						count = 0;
					do {
						count++;
						let name = event.getParent(count)?.name;
						if (!name) break;
						if (name.startsWith("pre_")) name = name.slice(4);
						if (name.endsWith("_backup")) name = name.slice(0, name.lastIndexOf("_backup"));
						if (name.endsWith("ContentBefore")) name = name.slice(0, name.lastIndexOf("ContentBefore"));
						if (name.endsWith("ContentAfter")) name = name.slice(0, name.lastIndexOf("ContentAfter"));
						if (name.endsWith("_cost")) name = name.slice(0, name.lastIndexOf("_cost"));
						skill = get.sourceSkillFor(name);
						const info = get.info(skill);
						if (!info || !Object.keys(info).length || info.charlotte || info.equipSkill || lib.skill.global.includes(skill)) continue;
						return skill;
					} while (true);
					return null;
				},
				prompt: "是否发动〖舍宴〗？",
				prompt2: function (event, player) {
					return "使用一张目标为" + get.translation(event.getl(event.player).cards2.length) + "【五谷丰登】";
				},
				async content(event, trigger, player) {
					var num = trigger.getl(trigger.player).cards2.length;
					if (num > 0) {
						var result = await player
							.chooseTarget(
								[1, num],
								function (card, player, target) {
									return player.canUse({ name: "wugu" }, target);
								},
								"舍宴：请选择【五谷丰登】的目标",
								true
							)
							.set("ai", function (target) {
								var player = _status.event.player;
								return get.effect(target, { name: "wugu" }, player, player);
							})
							.forResult();
					} else return;
					if (result.bool) {
						await player.useCard({ name: "wugu", isCard: true }, result.targets);
					}
				},
				ai: {
					order: 7.5,
					expose: 0.2,
				},
			},
		},
	},
	xu_bingzheng: {
		trigger: {
			global: "loseAfter",
		},
		usable(skill, player) {
			return player.hp - 1;
		},
		init(player, skill) {
			player.storage[skill] = 0;
		},
		mark: true,
		intro: {
			markcount: () => undefined,
			content(num, player) {
				var num = player.hp - 1,
					str = "剩余可用次数：",
					num1 = Math.max(0, num - player.getHistory("useSkill", evt => evt.skill === "xu_bingzheng").length);
				return (str += num1);
			},
		},
		filter(event, player) {
			const evt = event.getl(event.player);
			return evt.cards2 && evt.cards2.length > 0 && event.player.countCards("h") > player.countCards("h");
		},
		check(event, player) {
			return event.player.countCards("h") > player.countCards("h");
		},
		audio: "ext:虚界/audio:2",
		async content(event, trigger, player) {
			var num = player.hp;
			let cards = game.cardsGotoOrdering(get.cards(num)).cards;
			const basic = cards.filter(card => get.type(card, false) == "basic"),
				trick = cards.filter(card => ["trick", "delay"].includes(get.type(card, false))),
				equip = cards.filter(card => get.type(card, false) == "equip");
			event.videoId = lib.status.videoId++;
			const func = (id, basic, trick, equip) => {
				//创建新对话框
				const dialog = ui.create.dialog(`秉正：选择一名其他角色令其获得其中一种类型的牌`);
				//添加显示牌的部分，该部分不可点击
				dialog.addNewRow({ item: get.translation("basic"), retio: 1 }, { item: basic, ratio: 3 }, { item: get.translation("trick"), retio: 1 }, { item: trick, ratio: 3 }, { item: get.translation("equip"), retio: 1 }, { item: equip, ratio: 3 });
				//对移动端和PC端对话框高度分别做适配，加了addNewRow的默认高度有点高
				dialog.css({
					position: "absolute",
					top: get.is.phoneLayout() ? "35%" : "45%",
				});
				//正常添加按钮
				dialog.add([
					[
						["basic", "基本"],
						["trick", "锦囊"],
						["equip", "装备"],
					],
					"tdnodes",
				]);
				dialog.videoId = id;
				return dialog;
			};
			if (player.isOnline2()) {
				player.send(func, event.videoId, basic, trick, equip);
			} else func(event.videoId, basic, trick, equip);
			const result = await player
				.chooseButtonTarget({
					dialog: event.videoId,
					forced: true,
					basic: basic,
					trick: trick,
					equip: equip,
					filterButton(button) {
						return get.event()[button.link].length;
					},
					filterTarget(card, target, player) {
						return player != target;
					},
					ai1(button) {
						return get.event()[button.link].length;
					},
					ai2(target) {
						if (!get.event().used && get.player() == target) return 114514;
						return get.attitude(get.player(), target);
					},
				})
				.forResult();
			game.broadcastAll("closeDialog", event.videoId);
			if (result?.links && result?.targets) {
				const target = result.targets[0];
				var card = result.links[0];
				if (card == "basic") card = basic;
				if (card == "equip") card = equip;
				if (card == "trick") card = trick;
				game.log(card);
				await target.gain(card, "gain2");
				cards.removeArray(card);
				await player.gain(cards, "gain2");
			}
		},
		_priority: 2,
		ai: {
			order: 9,
		},
	},
	xu_wusheng: {
		audio: "ext:虚界/audio:3",
		frequent: true,
		getMap() {
			if (!_status.xu_wusheng_map) {
				_status.xu_wusheng_map = {
					name: {},
					info: {},
				};
				let list;
				if (_status.connectMode) {
					list = get.charactersOL();
				} else {
					list = get.gainableCharacters();
				}
				list.forEach(name => {
					if (name !== "xu_guanyu") {
						const skills = get.character(name, 3);
						skills.forEach(skill => {
							const info = get.info(skill);
							if (!info || (info.ai && info.ai.combo)) {
								return;
							}
							if (skill in _status.xu_wusheng_map) {
								return;
							}
							if (get.translation(skill).includes("武")) {
								_status.xu_wusheng_map.name[skill] = name;
							}
							if (get.translation(skill).includes("义")) {
								_status.xu_wusheng_map.info[skill] = name;
							}
							/*const voices = get.Audio.skill({ skill, name }).textList;
                            if (voices.some(data => data.includes("武"))) {
                                _status.xu_wusheng_map.info[skill] = name;
                            }*/
						});
					}
				});
			}
			return _status.xu_wusheng_map;
		},
		trigger: {
			player: "phaseBegin",
		},
		async content(event, trigger, player) {
			const map = lib.skill.xu_wusheng.getMap(),
				//type = ['name'].randomGet(),
				list = Object.keys(map["name"]),
				list2 = Object.keys(map["info"]);
			let func = function (skill) {
				if (player.hasSkill(skill)) return false;
				return true;
			};
			let list1 = [];
			let list3 = [];
			for (let i = 0; i < list.length; i++) {
				if (func(list[i])) list1.add(list[i]);
			}
			for (let i = 0; i < list2.length; i++) {
				if (func(list2[i])) list3.add(list2[i]);
			}
			if (list.length + list2.length > 0) {
				let list4 = [];
				const skill = list1.randomGet(),
					skill1 = list3.randomGet();
				let skills = [];
				skills.push(skill, skill1);
				for (const skill of skills) {
					list4.push([skill, '<div class="popup text" style="width:calc(100%-10px);display:inline-block"><div class="skill">【' + get.translation(skill) + "】</div><div>" + lib.translate[skill + "_info"] + "</div></div>"]);
				}
				const result = await player
					.chooseButton(["武圣：请选择获得一个技能", [list4, "textbutton"]])
					.set("selectButton", 1)
					.set("ai", function (button) {
						return Math.random();
					})
					.set("skills", skills)
					.forResult();
				if (result.bool) {
					const skill = result.links[0];
					if (skill == undefined) return;
					const type = get.translation(skill).includes("武") ? "name" : "info",
						voiceMap = get.Audio.skill({ skill, player: map[type][skill] }).audioList;
					findaudio: for (let data of voiceMap) {
						if (!data.text) {
							continue;
						}
						player.chat(data.text);
						game.broadcastAll(file => game.playAudio(file), data.file);
						break findaudio;
					}
					player.flashAvatar("xu_wusheng", map[type][skill]);
					await player.addAdditionalSkills(`xu_wusheng`, skill);
				}
			}
		},
		group: ["xu_wusheng_skill", "xu_wusheng_die"],
		subSkill: {
			skill: {
				trigger: {
					global: ["useSkill", "logSkillAfter"],
				},
				audio: "xu_wusheng",
				filter(event, player) {
					if (["global", "equip"].includes(event.type)) {
						return false;
					}
					let skill = get.sourceSkillFor(event);
					let info = get.info(skill);
					if (!info || info.charlotte || info.equipSkill) {
						return false;
					}
					return get.translation(skill).includes("武") || get.translation(skill).includes("义");
				},
				frequent: true,
				async content(event, trigger, player) {
					player.draw();
				},
			},
			die: {
				trigger: {
					player: "damageBegin2",
					source: ["damageSource", "damageBegin1"],
				},
				frequent: true,
				filter(event, player, name) {
					if (lib.config.extension_虚界_xu_guanyu == "false") return name == "damageBegin1" || name == "damageBegin2";
					return name == "damageSource";
				},
				async content(event, trigger, player) {
					if (event.triggername == "damageBegin2") trigger.source = trigger.player;
					let characterList;
					characterList = [];
					for (let i in lib.character) {
						characterList.push(i);
					}
					characterList = characterList.randomSort();
					const skills = [];
					for (const name of characterList) {
						if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1) continue;
						const skills2 = get.character(name).skills || [];
						for (const skill of skills2) {
							if (skills.includes(skill)) {
								continue;
							}
							if (player.hasSkill(skill, null, false, false) || player.hasStorage(event.name, skill)) {
								continue;
							}
							const list = [skill];
							game.expandSkills(list);
							for (const skill2 of list) {
								const info = lib.skill[skill2];
								if (get.is.zhuanhuanji(skill2, trigger.source)) continue;
								if (!info || !info.trigger || !info.trigger.source || info.silent || info.limited || info.juexingji || info.hiddenSkill || info.dutySkill || (info.zhuSkill && !trigger.source.isZhu2())) {
									continue;
								}
								if (info.trigger.source == event.triggername || (Array.isArray(info.trigger.source) && info.trigger.source.includes(event.triggername))) {
									if (info.ai && ((info.ai.combo && !trigger.source.hasSkill(info.ai.combo)) || info.ai.notemp || info.ai.neg)) continue;
									if (info.init) continue;
									if (info.filter) {
										let indexedData;
										if (typeof info.getIndex === "function") {
											indexedData = info.getIndex(trigger, trigger.source, event.triggername);
											if (Array.isArray(indexedData)) {
												if (
													!indexedData.some(target => {
														try {
															const bool = info.filter(trigger, trigger.source, event.triggername, target);
															if (bool) return true;
															return false;
														} catch (e) {
															return false;
														}
													})
												) {
													continue;
												}
											} else if (typeof indexedData === "number" && indexedData > 0) {
												try {
													const bool = info.filter(trigger, trigger.source, event.triggername, true);
													if (!bool) continue;
												} catch (e) {
													continue;
												}
											}
										} else {
											try {
												const bool = info.filter(trigger, trigger.source, event.triggername, true);
												if (!bool) continue;
											} catch (e) {
												continue;
											}
										}
									}
									skills.add(skill);
									if (skills.length > 2) break;
								}
							}
						}
						if (skills.length > 2) break;
					}
					if (!skills.length) {
						return;
					}
					const buttons = skills.map(i => [i, '<div class="popup pointerdiv" style="width:80%;display:inline-block"><div class="skill">【' + get.translation(i) + "】</div><div>" + lib.translate[i + "_info"] + "</div></div>"]);
					const result = await trigger.source
						.chooseButton(["选择要发动的技能", [buttons, "textbutton"]])
						.set("ai", button => get.skillRank(button.link, "out"))
						.forResult();
					if (!result?.bool) {
						return;
					}
					const skill = result.links[0];
					player.markAuto(event.name, [skill]);
					if (event.triggername == "damageBegin2") {
						trigger.source.addTempSkill(skill, { player: ["damageEnd", "damageCancelled", "damageZero", "damageAfter"] });
					} else if (event.triggername == "damageBegin1") {
						trigger.source.addTempSkill(skill, { source: ["damageBegin4", "damageBegin3"] });
					} else if (event.triggername == "damageSource") {
						trigger.source.addTempSkill(skill, { source: "damageAfter" });
					}
					const arrange = event.getParent("arrangeTrigger", true);
					if (arrange) {
						const { doingList, doing } = arrange;
						const num1 = doingList.indexOf(doing),
							num2 = doingList.findIndex(i => i.player == trigger.source);
						if (num1 > num2) {
							const skills2 = game.expandSkills([skill]),
								toadds = [];
							for (let skill2 of skills2) {
								const info = lib.skill[skill2];
								if (typeof info.getIndex === "function") {
									const indexedResult = info.getIndex(trigger, trigger.source, event.triggername);
									if (Array.isArray(indexedResult)) {
										indexedResult.forEach(indexedData => {
											toadds.push({ indexedData, skill2 });
										});
									} else if (typeof indexedResult === "number" && indexedResult > 0) {
										for (let i = 0; i < indexedResult; i++) {
											toadds.push({ indexedData: true, skill2 });
										}
									}
								} else {
									toadds.push({ indexedData: true, skill2 });
								}
							}
							for (let i of toadds) {
								const { indexedData, skill2 } = i;
								if (lib.filter.filterTrigger(trigger, trigger.source, event.triggername, skill2, indexedData)) {
									await game.createTrigger(event.triggername, skill2, trigger.source, trigger, indexedData);
								}
							}
						}
					}
					/*   const control = await player
                .chooseControl(Object.values(list).flat())
                .set("dialog", ["武圣", "请选择要发动的技能", [Object.keys(list), "character"]])
                .set("ai", function () {
                    return 0;
                })
                .forResultControl();
            const flashName = Object.entries(list).find(i => i[1].includes(control))[0];
            player.flashAvatar(null, flashName);
            player.markAuto(event.name, [control]);
            let expire = "damageAfter";
            player.addTempSkill(control, expire);*/
				},
				ai: {
					maixie: true,
					maixie_hp: true,
					effect: {
						target(card, player, target) {
							if (get.tag(card, "damage")) {
								if (player.hasSkillTag("jueqing", false, target)) return [1, -2];
								if (!target.hasFriend()) return;
								let num = 1;
								if (get.attitude(player, target) > 0) {
									if (player.needsToDiscard()) num = 0.7;
									else num = 0.5;
								}
								if (target.hp >= 4) return [1, num * 2];
								if (target.hp == 3) return [1, num * 1.5];
								if (target.hp == 2) return [1, num * 0.5];
							}
						},
					},
				},
				_priority: 2,
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.6,
		},
	},
	xu_yijue: {
		trigger: {
			player: "dying",
		},
		mark: true,
		intro: {
			content: "players",
		},
		audio: "ext:虚界/audio:2",
		async cost(event, trigger, player) {
			let num = player.getAllHistory("useSkill", evt => evt.skill == "xu_yijue").length + 1;
			event.result = await player
				.chooseCardTarget({
					prompt: "将" + get.cnNumber(num) + "张牌交给一名其他角色",
					filterCard: true,
					filterTarget(card, player, target) {
						return player != target && !player.getStorage("xu_yijue").includes(target);
					},
					selectCard: num,
					position: "hes",
					ai1(card) {
						return 6 - get.value(card);
					},
					ai2(target) {
						return get.attitude(_status.event.player, target);
					},
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const num = player.getAllHistory("useSkill", evt => evt.skill == "xu_yijue").length;
			player.line(event.targets[0], "green");
			await event.targets[0].gain(event.cards, player);
			player.$give(event.cards.length, event.targets[0]);
			if (num > player.maxHp) player.gainMaxHp(num - player.maxHp);
			await player.recoverTo(num);
			player.markAuto(event.name, event.targets[0]);
			player.addTempSkill(event.name + "_effect", "roundStart");
		},
		ai: {
			order: 8,
			result: {
				player: -1,
			},
		},
		subSkill: {
			effect: {
				onremove(player) {
					delete player.storage["xu_yijue"];
				},
				mod: {
					playerEnabled(card, player, target) {
						if (player.getStorage("xu_yijue").includes(target)) {
							return false;
						}
					},
				},
			},
		},
	},
	xu_duorui: {
		trigger: {
			source: "damageSource",
		},
		audio: "ext:虚界/audio:2",
		group: "xu_duorui_dying",
		frequent: true,
		init(player) {
			if (!player.storage.xu_duorui) player.storage.xu_duorui = [];
		},
		filter(event, player) {
			if (event.player == player) return false;
			if (event.player.isDead()) return false;
			var list = [];
			var listm = [];
			var listv = [];
			if (event.player.name1 != undefined) listm = lib.character[event.player.name1][3];
			else listm = lib.character[event.player.name][3];
			if (event.player.name2 != undefined) listv = lib.character[event.player.name2][3];
			listm = listm.concat(listv);
			var func = function (skill) {
				var info = get.info(skill);
				if (!info || info.charlotte) return false;
				return true;
			};
			for (var i = 0; i < listm.length; i++) {
				if (func(listm[i])) list.add(listm[i]);
			}
			return list.length > 0;
		},
		check(event, player) {
			if (get.attitude(_status.event.player, event.player) >= 0) return false;
			return true;
		},
		async content(evevnt, trigger, player) {
			var list = [];
			var listm = [];
			var listv = [];
			if (trigger.player.name1 != undefined) listm = lib.character[trigger.player.name1][3];
			else listm = lib.character[trigger.player.name][3];
			if (trigger.player.name2 != undefined) listv = lib.character[trigger.player.name2][3];
			listm = listm.concat(listv);
			var func = function (skill) {
				if (player.hasSkill(skill)) return false;
				return true;
			};
			for (var i = 0; i < listm.length; i++) {
				if (func(listm[i])) list.add(listm[i]);
			}
			const result = await player
				.chooseControl(list)
				.set("prompt", "选择" + get.translation(trigger.player) + "武将牌上的一个技能并令其失效")
				.set("ai", function () {
					var choices = _status.event.controls.slice();
					return choices.randomGet();
				})
				.forResult();
			if (!result) return;
			if (result.control) {
				const target = trigger.player;
				await target.disableSkill("xu_duorui_re", result.control);
				target.addSkill("xu_duorui_re");
				await player.addSkills(result.control);
				player.markAuto("xu_duorui", result.control);
				game.log(player, "选择了", target, "的技能", "#g【" + get.translation(result.control) + "】");
				player
					.when({ player: "damageEnd" })
					.filter(evt => evt.source == target)
					.then(() => {
						target.removeSkill("xu_duorui_re");
						const skill = [];
						for (const i of target.getSkills()) {
							if (player.getStorage("xu_duorui").includes(i)) {
								skill.push(i);
							}
						}
						/* const skill = target.getSkills(null, false, false).filter(i=>{
                                  return player.storage.xu_duorui.includes(i)
                                  })
                                if (skill.length) {
                                     player.removeSkill(skill);
                                }*/
						player.removeSkills(skill);
						player.unmarkAuto("xu_duorui", [skill]);
						player.update();
					})
					.vars({ target: target });
			}
		},
		subSkill: {
			/*phase:{
        trigger:{
            source:'damageSource',
        },
        firstDo:true,
        direct:true,
        filter(event,player){
            if(event.player==player)return false;
            if(event.player.isDead()) return false;
           return event.player.getStorage('xu_duorui');
        },
        async content(event, trigger, player) {
            game.countPlayer(function (current) {
                if (current.hasSkill('xu_duorui_re')) {
                    current.removeSkill('xu_duorui_re');
                }
            });
            player.removeSkills(player.storage.xu_duorui);
            player.unmarkAuto('xu_duorui', [player.storage.xu_duorui]);
            delete player.storage.xu_duorui;
            player.storage.xu_duorui = [];
        },
    },*/
			dying: {
				trigger: {
					player: "damageBegin4",
				},
				audio: "xu_duorui",
				unique: true,
				limited: true,
				skillAnimation: true,
				animationColor: "water",
				frequent: true,
				init: function (player) {
					player.storage.xu_duorui_dying = false;
				},
				check: function (event, player) {
					return get.attitude(player, event.player) > 3;
				},
				filter: function (event, player) {
					if (event.player != player) return false;
					if (event.num < player.hp) return false;
					return (
						game.countPlayer(function (current) {
							return current.hasSkill("xu_duorui_re");
						}) && !player.storage.xu_duorui_dying
					);
				},
				async content(event, trigger, player) {
					player.awakenSkill("xu_duorui_dying");
					player.storage.xu_duorui_dying = true;
					game.countPlayer(function (current) {
						if (current.hasSkill("xu_duorui_re")) {
							if (trigger.source) current.damage(trigger.source, trigger.nature, trigger.num).set("card", trigger.card).set("cards", trigger.cards);
							else current.damage("nosource", trigger.nature, trigger.num).set("card", trigger.card).set("cards", trigger.cards);
						}
					});
					trigger.cancel();
				},
				mark: true,
				intro: {
					content: "limited",
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_duorui_re: {
		onremove(player, skill) {
			player.enableSkill(skill);
		},
		locked: true,
		mark: true,
		charlotte: true,
		intro: {
			content(storage, player, skill) {
				var list = [];
				for (var i in player.disabledSkills) {
					if (player.disabledSkills[i].includes(skill)) list.push(i);
				}
				if (list.length) {
					var str = "失效技能：";
					for (var i = 0; i < list.length; i++) {
						if (lib.translate[list[i] + "_info"]) str += get.translation(list[i]) + "、";
					}
					return str.slice(0, str.length - 1);
				}
			},
		},
	},
	xu_zhiti: {
		trigger: { global: "useCard" },
		forced: true,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (player == event.player) return false;
			if (!event.player.isDamaged()) return false;
			if (event.player.countCards("h") < 0) return false;
			return true;
		},
		async content(event, trigger, player) {
			await trigger.player.chooseToDiscard("h", true);
		},
		ai: {
			threaten: 1.3,
		},
	},
	/*xu_huasheng:{
    trigger:{
    global:"roundStart"    
    }, 
    direct:true,
    async content(event, trigger, player) {
        'step 0'
        var list=_status.characterlist.randomGets(5);
                        var skills=[];
        for(var i of list){
        skills.addArray(lib.character[i][3].slice(0));
        };
                            var skillsx=skills.slice(0);
                            for(var i=0;i<skills.length;i++){
                            skills[i]=[skills[i],get.translation(skills[i])];
                            };
                            player.chooseButton([
                            "金星驱动:请选择一个武将获得其全部技能",
                            [list,"character"],
                            ]);
                            'step 1'
                            if(result.bool){
                                var name=result.links[0];
                                var name1=player.name;
                                player.reinit(name,name1);
                                /*if(name&&lib.character[name]){
                                    var skills=lib.character[name][3];
                                    var str=lib.character[name].slice(lib.character[name].indexOf('/')+1);
                                game.broadcastAll(function(name,player){   
                                    player.sex=lib.character[name][0];
                                    player.group=lib.character[name][1];               
                                    player.maxHp=get.infoMaxHp(lib.character[name][2]);
                                    player.hp=get.infoHp(lib.character[name][2]);
                                    player.node.name.dataset.nature=get.groupnature(player.group);
                                },name,player);
                                player.update();
                                player.addAdditionalSkill('xu_huasheng',skills);
                            game.log(player,"获得了","#g【"+get.translation(result.links)+"】","的全部技能");
                            }
                        }
    },   
    },*/
	xu_gongao: {
		trigger: {
			global: "dying",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return event.name == "dying" && !player.storage.xu_gongao;
		},
		forced: true,
		logTarget: "player",
		async content(event, trigger, player) {
			player.gainMaxHp();
			player.recover();
			if (event.source != undefined && player == trigger.source) {
				let num = player.getStat("damage") || 0;
				player.draw(num);
			}
		},
		group: ["xu_gongao_rewrite", "xu_gongao_damage"],
		subSkill: {
			rewrite: {
				trigger: {
					global: "dying",
				},
				audio: "xu_gongao",
				filter(event, player) {
					return event.name == "dying" && player.storage.xu_gongao;
				},
				forced: true,
				logTarget: "player",
				async content(event, trigger, player) {
					player.gainMaxHp();
					player.recover();
				},
			},
			damage: {
				trigger: {
					source: "damageBegin",
					player: "damageBegin",
				},
				audio: "xu_gongao",
				forced: true,
				filter(event, player) {
					if (!event.player.isIn() || !event.card) return false;
					if (
						!player.hasCard(card => {
							var cardx = event.card;
							return card != cardx && card.name == cardx.name;
						}, "he")
					)
						return false;
					return player.storage.xu_gongao;
				},
				async content(event, trigger, player) {
					const result = await player
						.chooseCard(`功獒：重铸一张同名牌`, "he", true, card => {
							return get.name(card) == get.name(trigger.card);
						})
						.forResult();
					if (result.bool) {
						await player.logSkill("xu_gongao");
						player.recast(result.cards);
						trigger.num++;
					} else return;
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_juyi: {
		trigger: {
			global: "roundStart",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return player.maxHp > game.countPlayer();
		},
		derivation: "xu_weizhong",
		unique: true,
		forced: true,
		juexingji: true,
		skillAnimation: true,
		animationColor: "thunder",
		async content(event, trigger, player) {
			await player.awakenSkill("xu_juyi");
			var num = 0;
			game.countPlayer(function (current) {
				num += current.maxHp;
			});
			var num4 = 0;
			game.countPlayer(function (current) {
				num4 += current.countCards("h");
			});
			var num1 = Math.floor(num / game.filterPlayer().length);
			var num2 = player.maxHp - num1;
			var num3 = num1 - player.maxHp;
			if (game.hasPlayer(current => current.maxHp < player.maxHp)) {
				player.loseMaxHp(num2);
				player.recover(player.maxHp);
				player.storage.xu_gongao = true;
			} else {
				player.gainMaxHp(num3);
				player.recover(player.maxHp);
				player.storage.xu_gongao = true;
			}
			player.addSkill("xu_weizhong");
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_weizhong: {
		trigger: {
			player: ["gainMaxHpEnd", "loseMaxHpEnd"],
			global: "roundStart",
		},
		audio: "ext:虚界/audio:1",
		forced: true,
		async content(event, trigger, player) {
			var num = 0;
			game.countPlayer(function (current) {
				num += current.maxHp;
			});
			var num1 = Math.floor(num / game.filterPlayer().length);
			var num2 = player.maxHp - num1;
			var num3 = num1 - player.maxHp;
			if (event.triggername == "roundStart") {
				if (game.hasPlayer(current => current.maxHp < player.maxHp)) {
					await player.loseMaxHp(num2);
				} else {
					await player.gainMaxHp(num3);
				}
			}
			if (trigger.num > 0 && [event.triggername == "gainMaxHpEnd" || event.triggername == "loseMaxHpEnd"]) {
				player.draw(trigger.num);
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
};
