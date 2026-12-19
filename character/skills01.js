import { lib, game, ui, get, ai, _status } from "../../../noname.js";

function getWohengStats(player) {
	const players = game.filterPlayer();
	const count = Math.max(1, players.length);
	let totalHand = 0;
	let totalEquip = 0;
	for (const current of players) {
		totalHand += current.countCards("h");
		totalEquip += current.countCards("e");
	}
	const handMark = player.countMark("xu_woheng_hand");
	const equipMark = player.countMark("xu_woheng_equip");
	const avgHand = Math.ceil(totalHand / count) + handMark;
	const avgEquip = Math.ceil(totalEquip / count) + equipMark;
	return {
		avgHand,
		avgEquip,
		handMark,
		equipMark,
		handDiff: player.countCards("h") - avgHand,
		equipDiff: player.countCards("e") - avgEquip,
	};
}

async function equipFromPile(target, num) {
	const cards = [];
	while (cards.length < num) {
		const card = get.cardPile2(c => {
			if (cards.includes(c)) return false;
			return get.type(c, false) == "equip" && target.canUse(c, target) && !get.cardtag(c, "gifts");
		});
		if (!card) break;
		cards.push(card);
	}
	for (const card of cards) {
		await target.equip(card);
	}
}

function getZhitongTricks(player) {
	const seen = new Set();
	const tricks = [];
	for (const current of game.filterPlayer()) {
		current.getHistory("useCard", evt => {
			if (!evt.card || get.type(evt.card) != "trick") return;
			const key = `${evt.card.name}|${evt.card.nature || ""}`;
			if (seen.has(key)) return;
			const vcard = { name: evt.card.name, nature: evt.card.nature };
			if (game.hasPlayer(target => player.canUse(vcard, target))) {
				seen.add(key);
				tricks.push(vcard);
			}
		});
	}
	return tricks;
}

export default {
	xu_juliao: {
		audio: "ext:虚界/audio:2",
		locked: true,
		mod: {
			globalTo(from, to, distance) {
				if (from !== to && !from.hasMark("xu_taomie")) {
					return distance + game.countGroup();
				}
			},
			globalFrom(from, to) {
				if (from !== to && to.hasMark("xu_taomie")) {
					return -Infinity;
				}
			},
		},
	},
	xu_taomie: {
		audio: "ext:虚界/audio:3",
		marktext: "讨",
		intro: {
			name: "讨灭",
			content: "已被标记为“讨灭”角色",
		},
		trigger: {
			source: "damageSource",
			player: "damageEnd",
		},
		filter(event, player, name) {
			const target = name === "damageSource" ? event.player : event.source;
			if (!target || target === player || !target.isIn()) return false;
			if (target.hasMark("xu_taomie")) {
				return (
					player.hasCard(card => get.name(card, player) === "sha" && player.canUse(card, target, false, false), "hs") ||
					(player.hasSkillTag("respondSha", null, "use") && player.canUse({ name: "sha", isCard: true }, target, false, false))
				);
			}
			return !target.storage.xu_duandao_ban;
		},
		async cost(event, trigger, player) {
			const target = event.triggername === "damageSource" ? trigger.player : trigger.source;
			if (!target || !target.isIn()) return;
			if (target.hasMark("xu_taomie")) {
				const next = player.chooseToUse(
					function (card, player, event) {
						if (get.name(card) != "sha") return false;
						return lib.filter.filterCard.apply(this, arguments);
					},
					`讨灭：是否对${get.translation(target)}使用一张【杀】（无距离限制）？`
				);
				next.set("targetRequired", true);
				next.set("complexSelect", true);
				next.set("filterTarget", function (card, player, target) {
					if (target != _status.event.sourcex) return false;
					return lib.filter.targetEnabled.apply(this, arguments);
				});
				next.set("sourcex", target);
				next.set("addCount", false);
				next.set("logSkill", ["xu_taomie", target]);
				await next;
				event.result = { bool: false };
			} else {
				const result = await player
					.chooseBool(get.prompt("xu_taomie", target), `令${get.translation(target)}获得“讨灭”标记`)
					.set("ai", () => {
						const p = _status.event.player;
						const t = _status.event.targetx;
						return get.attitude(p, t) < 0;
					})
					.set("targetx", target)
					.forResult();
				event.result = {
					bool: result.bool,
					targets: [target],
				};
			}
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (target && target.isIn() && !target.hasMark("xu_taomie") && !target.storage.xu_duandao_ban) {
				target.addMark("xu_taomie", 1);
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.6,
		},
	},
	xu_duandao: {
		audio: "ext:虚界/audio:3",
		trigger: {
			player: "useCardToPlayered",
		},
		filter(event, player) {
			return (
				get.tag(event.card, "damage") &&
				event.target &&
				event.target.isIn() &&
				event.target.hasMark("xu_taomie")
			);
		},
		async cost(event, trigger, player) {
			const target = trigger.target;
			const list = [
				["draw", "摸两张牌"],
				["damage", "令其受到此牌的伤害+1"],
				["extra", "令此牌对其额外结算一次"],
			];
			const result = await player
				.chooseButton(
					[
						`断纛：是否移去${get.translation(target)}的“讨灭”标记并选择一至两项执行？`,
						'<div class="text center">（若选择两项，本局游戏其不能再获得“讨灭”标记）</div>',
						[list, "textbutton"],
					],
					[1, 2]
				)
				.set("targetx", target)
				.set("ai", button => {
					const p = _status.event.player;
					const t = _status.event.targetx;
					if (get.attitude(p, t) >= 0) return 0;
					if (ui.selected.buttons.length === 1 && t.hp > 2) return 0;
					if (button.link === "extra") return 3;
					if (button.link === "damage") return 2.5;
					return 1.5;
				})
				.forResult();
			if (result?.bool && result.links?.length) {
				event.result = {
					bool: true,
					targets: [target],
					cost_data: result.links,
				};
			}
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (!target || !target.isIn()) return;
			target.clearMark("xu_taomie");
			const chosen = Array.isArray(event.cost_data) ? event.cost_data : [];
			if (chosen.length >= 2) {
				target.storage.xu_duandao_ban = true;
				target.syncStorage("xu_duandao_ban");
				game.log(target, "本局游戏不能再获得“讨灭”标记");
			}
			const useEvent = trigger.getParent("useCard");
			if (chosen.includes("draw")) {
				await player.draw(2);
			}
			if (chosen.includes("damage") && useEvent) {
				if (!useEvent._xu_duandao_dmg) useEvent._xu_duandao_dmg = [];
				useEvent._xu_duandao_dmg.push(target);
				game.log(target, "受到", trigger.card, "的伤害+1");
			}
			if (chosen.includes("extra") && useEvent) {
				if (useEvent.targets.length <= 1) {
					useEvent.effectCount = (useEvent.effectCount || 1) + 1;
				} else {
					if (!useEvent._xu_duandao_extra) useEvent._xu_duandao_extra = [];
					useEvent._xu_duandao_extra.push(target);
				}
				game.log(trigger.card, "对", target, "额外结算一次");
			}
		},
		group: ["xu_duandao_dmg", "xu_duandao_extra"],
		subSkill: {
			dmg: {
				trigger: {
					global: "damageBegin2",
				},
				forced: true,
				silent: true,
				filter(event, player) {
					const useEvent = event.getParent("useCard");
					return useEvent?._xu_duandao_dmg?.includes(event.player);
				},
				async content(event, trigger, player) {
					const useEvent = trigger.getParent("useCard");
					const count = useEvent._xu_duandao_dmg.filter(p => p === trigger.player).length;
					trigger.num += count;
				},
				sub: true,
				sourceSkill: "xu_duandao",
			},
			extra: {
				trigger: {
					global: "useCardToTargeted",
				},
				forced: true,
				silent: true,
				filter(event, player) {
					const useEvent = event.getParent("useCard");
					return (
						useEvent &&
						useEvent.player === player &&
						useEvent._xu_duandao_extra?.length &&
						useEvent.triggeredTargets4?.length >= useEvent.targets.filter(t => t.isIn()).length
					);
				},
				async content(event, trigger, player) {
					const useEvent = trigger.getParent("useCard");
					const extras = useEvent._xu_duandao_extra.filter(t => t.isIn());
					delete useEvent._xu_duandao_extra;
					if (extras.length) {
						useEvent.targets.push(...extras);
					}
				},
				sub: true,
				sourceSkill: "xu_duandao",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_qingdi: {
		trigger: {
			player: "phaseZhunbei",
		},
		filter(event, player) {
			return player.isDamaged();
		},
		frequent: true,
		audio: "ext:虚界/audio:2",
		group: "xu_qingdi_after",
		async content(event, trigger, player) {
			let prompt = "是否回复一点体力";
			if (lib.config.extension_虚界_xu_huaxiong == "false") prompt += "并摸一张牌";
			const result = await player
				.chooseBool("轻敌", prompt)
				.set("qingdiDraw", lib.config.extension_虚界_xu_huaxiong == "false")
				.set("ai", () => {
					const evt = _status.event;
					const p = evt.player;
					// 濒死/低血量优先回血保命；带摸牌配置且有足够牌抵消回合末弃牌时也值得发动
					if (p.hp <= 2) return true;
					const cards = p.countCards("he");
					if (evt.qingdiDraw) return cards >= 2;
					return cards >= 4 && p.getDamagedHp() >= 2;
				})
				.forResult();
			if (result.bool) {
				await player.recover();
				if (lib.config.extension_虚界_xu_huaxiong == "false") player.draw();
				player.when({ player: "phaseEnd" }).step(async (evt, trigger, player) => {
					if (player.countCards("he") < 2) {
						await player.loseHp();
					} else {
						const result = await player
							.chooseToDiscard("he", 2)
							.set("ai", function (card) {
								return 8 - get.value(card);
							})
							.forResult();
						if (!result.bool) await player.loseHp();
					}
				});
			}
		},
		subSkill: {
			after: {
				trigger: {
					global: "phaseAfter",
				},
				filter(event, player) {
					return !player.getHistory("sourceDamage").length && player.getHistory("damage").length;
				},
				audio: "xu_qingdi",
				forced: true,
				locked: false,
				prompt2: "失去一点体力并从牌堆中获得一张伤害牌",
				async content(event, trigger, player) {
					if (player.hp > 1) {
						player.loseHp();
					}
					let num = player.getHistory("damage").length;
					let cards = [];
					while (num--) {
						let card = get.cardPile2(function (card) {
							if (cards.includes(card)) {
								return false;
							}
							return get.tag(card, "damage");
						});
						if (card) {
							cards.push(card);
						} else {
							break;
						}
						if (cards.length) {
							player.gain(cards, "gain2").gaintag.add("xu_kuangzhan_zhang");
						} else player.chat("妈的，怎么没牌？");
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_kuangzhan: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "recoverEnd",
		},
		filter(event, player) {
			return event.num > 0;
		},
		forced: true,
		locked: false,
		getIndex: event => event.num,
		async content(event, trigger, player) {
			const hp = player.hp,
				maxhp = player.maxHp;
			await player.draw();
			if (hp == maxhp) {
				await player.loseHp();
				if (lib.config.extension_虚界_xu_huaxiong == "false") {
					player.draw(2);
				} else {
					player.draw();
				}
				await player.chooseUseTarget({ name: "jiu", isCard: true }, true, false);
			}
		},
		group: ["xu_kuangzhan_zhan", "xu_kuangzhan_dying"],
		subSkill: {
			dying: {
				silent: true,
				forced: true,
				charlotte: true,
				superCharlotte: true,
				trigger: {
					global: "dying",
				},
				async content(event, trigger, player) {
					player.markAuto("xu_kuangzhan_d", trigger.player);
					player.when("dyingAfter").then(() => {
						if (player.getStorage("xu_kuangzhan_d").includes(trigger.player)) {
							delete player.storage.xu_kuangzhan_d;
							player.update();
						}
					});
				},
			},
			zhan: {
				enable: "chooseToUse",
				filter(event, player) {
					if (player.hasStorage("xu_kuangzhan_d")) return player.getCards("h", i => i.hasGaintag("xu_kuangzhan_zhang") && get.color(i, player) == "black").length >= 1 && event.filterCard(get.autoViewAs({ name: "jiu" }, "unsure"), player, event);
					return player.getCards("h", i => get.color(i, player) == "red" && i.hasGaintag("xu_kuangzhan_zhang")).length >= 1 && event.filterCard(get.autoViewAs({ name: "juedou" }, "unsure"), player, event);
				},
				filterCard(card, player) {
					if (player.hasStorage("xu_kuangzhan_d")) return card.hasGaintag("xu_kuangzhan_zhang") && get.color(card, player) == "black";
					return card.hasGaintag("xu_kuangzhan_zhang") && get.color(card, player) == "red";
				},
				viewAs(cards, player) {
					let name;
					if (get.color(cards[0], player) == "black" && player.hasStorage("xu_kuangzhan_d")) {
						name = "jiu";
					} else {
						name = "juedou";
					}
					if (name) {
						return { name: name };
					}
					return null;
				},
				viewAsFilter(player) {
					if (player.hasStorage("xu_kuangzhan_d")) return player.getCards("h", i => get.color(i, player) == "black" && i.hasGaintag("xu_kuangzhan_zhang")).length >= 1;
					return player.getCards("h", i => get.color(i, player) == "red" && i.hasGaintag("xu_kuangzhan_zhang")).length >= 1;
				},
				selectCard: 1,
				prompt() {
					const player = get.player();
					if (player.hasStorage("xu_kuangzhan_d")) return "将一张黑色‘战’当做【酒】使用";
					return "将一张红色‘战’当【决斗】使用";
				},
				check(card, player) {
					return 0 + lib.skill.oljiuchi?.check?.(card, player);
				},
				ai: {
					jiuOther: true,
					combo: "xu_kuangzhan_zhan",
					save: true,
					skillTagFilter(player, tag) {
						if (tag === "save") {
							return (
								player.hasStorage("xu_kuangzhan_d") &&
								player.getCards("h", i => get.color(i, player) == "black" && i.hasGaintag("xu_kuangzhan_zhang")).length >= 1
							);
						}
					},
					basic: {
						useful: (card, i) => {
							if (_status.event.player.hp > 1) {
								if (i === 0) {
									return 4;
								}
								return 1;
							}
							if (i === 0) {
								return 7.3;
							}
							return 3;
						},
						value: (card, player, i) => {
							if (player.hp > 1) {
								if (i === 0) {
									return 5;
								}
								return 1;
							}
							if (i === 0) {
								return 7.3;
							}
							return 3;
						},
					},
					order(item, player) {
						if (_status.event.dying) {
							return 9;
						}
						let sha = get.order({ name: "sha" });
						if (sha <= 0) {
							return 0;
						}
						let usable = player.getCardUsable("sha");
						if (
							usable < 2 &&
							player.hasCard(i => {
								return get.name(i, player) == "zhuge";
							}, "hs")
						) {
							usable = Infinity;
						}
						let shas = Math.min(usable, player.mayHaveSha(player, "use", item, "count"));
						if (shas != 1 || (lib.config.mode === "stone" && !player.isMin() && player.getActCount() + 1 >= player.actcount)) {
							return 0;
						}
						return sha + 0.2;
					},
					skillTagFilter(player, tag, arg) {
						if (!player.countCards("h", i => i.hasGaintag("xu_kuangzhan_zhang") && get.color(i) == "black")) return false;
					},
					result: {
						target: (player, target, card) => {
							if (target && target.isDying()) {
								return 2;
							}
							if (!target || target._jiu_temp || !target.isPhaseUsing()) {
								return 0;
							}
							let effs = { order: 0 },
								temp;
							target.getCards("hs", i => {
								if (get.name(i) !== "sha" || ui.selected.cards.includes(i)) {
									return false;
								}
								temp = get.order(i, target);
								if (temp < effs.order) {
									return false;
								}
								if (temp > effs.order) {
									effs = { order: temp };
								}
								effs[i.cardid] = {
									card: i,
									target: null,
									eff: 0,
								};
							});
							delete effs.order;
							for (let i in effs) {
								if (!lib.filter.filterCard(effs[i].card, target)) {
									continue;
								}
								game.filterPlayer(current => {
									if (
										get.attitude(target, current) >= 0 ||
										!target.canUse(effs[i].card, current, null, true) ||
										current.hasSkillTag("filterDamage", null, {
											player: target,
											card: effs[i].card,
											jiu: true,
										})
									) {
										return false;
									}
									temp = get.effect(current, effs[i].card, target, player);
									if (temp <= effs[i].eff) {
										return false;
									}
									effs[i].target = current;
									effs[i].eff = temp;
									return false;
								});
								if (!effs[i].target) {
									continue;
								}
								if (
									target.hasSkillTag(
										"directHit_ai",
										true,
										{
											target: effs[i].target,
											card: i,
										},
										true
									) ||
									//(Math.min(target.getCardUsable("sha"), target.mayHaveSha(player, "use", item, "count")) === 1 && (
									target.needsToDiscard() > Math.max(0, 3 - target.hp) ||
									!effs[i].target.mayHaveShan(player, "use")
									//))
								) {
									delete target._jiu_temp;
									return 1;
								}
							}
							delete target._jiu_temp;
							return 0;
						},
					},
					tag: {
						save: 1,
						recover: 0.1,
					},
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_hengjiang: {
		audio: "ext:虚界/audio:3",
		forced: true,
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		/*async cost(event,trigger,player){
    const num = game.filterPlayer(target => !target.isLinked())
            .reduce((sum, cur) => sum + cur, 0);
if(num>0){
event.result=await player.chooseTarget("请横置一名其他角色", function (card, player, target) {
                    return target != player && !target.isLinked();
                })
                .set("ai", target => {
                                            var att = get.attitude(_status.event.player, target);
                                            if (att > 0) return Math.sqrt(att) / 10;
                                            return 5 - att;
                })
                .forResult()
            }
},*/
		async content(event, trigger, player) {
			const num = game.filterPlayer(target => target != player && !target.isLinked()).length;
			if (num > 0) {
				const result = await player
					.chooseTarget(true, "请横置一名其他角色", function (card, player, target) {
						return target != player && !target.isLinked();
					})
					.set("ai", target => {
						var att = get.attitude(_status.event.player, target);
						if (att > 0) return Math.sqrt(att) / 10;
						return 5 - att;
					})
					.forResult();
				if (result.bool) {
					player.line(result.targets[0]);
					await player.link(true);
					await result.targets[0].link(true);
				}
			}
			const targets = game.filterPlayer(target => target != player && target.isLinked());
			game.log(targets);
			for (const target of targets) {
				const card = target.getCards("hes").randomGet();
				if (card) {
					await player.gain(card, target, "giveAuto").gaintag.add(event.name);
				} else player.chat("妈的，怎么没牌？");
			}
			await player.addTempSkill(event.name + "_effect");
		},
		subSkill: {
			effect: {
				direct: true,
				charlotte: true,
				trigger: {
					player: "phaseUseAfter",
				},
				async content(event, trigger, player) {
					const cards = player.getCards("hes", card => card.hasGaintag("xu_hengjiang"));
					if (cards.length) {
						await player.loseHp();
						await player.discard(cards);
					} else if (lib.config.extension_虚界_xu_zhouchu == "false") {
						await player.recover();
					} else await player.draw(3);
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_cuiren: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		usable: 1,
		filterCard(card) {
			return get.type(card) != "basic";
		},
		selectCard: -1,
		position: "hesj",
		complexCard: true,
		discard: false,
		lose: false,
		prompt: "重铸区域内所有非基本牌",
		filter(event, player) {
			return player.getCards("hesj", card => get.type(card) != "basic").length;
		},
		async content(event, trigger, player) {
			await player.recast(event.cards);
			const card = event.cards.filter(card => get.type(card) == "equip");
			if (card.length) {
				player.when({ player: "useCard" }).then(() => {
					trigger.directHit.addArray(game.players);
					game.log(trigger.card, "不可被响应");
				});
			}
		},
		ai: {
			order: 7.5,
			expose: 0.3,
			threaten: 1.8,
			result: {
				player(player) {
					const cards = player.getCards("hesj", c => get.type(c) != "basic");
					if (!cards.length) return 0;
					let score = 0;
					let hasEquip = false;
					for (const c of cards) {
						const pos = get.position(c);
						if (pos === "j") {
							score += 4; // 重铸判定区延时锦囊血赚
						} else {
							const val = get.value(c, player);
							if (get.type(c) === "equip") hasEquip = true;
							// 手牌/装备区重铸相当于以旧换新（约5分），低价值牌换牌赚，高价值牌亏
							score += (pos === "e" ? 4.5 : 5.2) - val;
						}
					}
					if (hasEquip && player.countCards("h", c => get.name(c, player) === "sha") > 0) {
						score += 2.5; // 换取下张牌不可响应强命
					}
					return score > 0.5 ? score : 0;
				},
			},
		},
		group: "xu_cuiren_damage",
		subSkill: {
			damage: {
				audio: "xu_cuiren",
				trigger: {
					global: "damageEnd",
				},
				check(event, player) {
					return get.damageEffect(event.player, player, player, "thunder") > 0;
				},
				prompt2(event, player) {
					return "解除自身横置并对" + get.translation(event.player) + "造成一点雷电伤害";
				},
				filter(event, player) {
					return event.player != player && event.player.isIn() && player.isLinked();
				},
				async content(event, trigger, player) {
					await player.link(false);
					await trigger.player.damage("thunder");
				},
				ai: {
					order: 8,
					result: {
						player(player, target) {
							return get.damageEffect(target, player, player, "thunder");
						},
					},
				},
			},
		},
	},
	xu_tiandu: {
		trigger: {
			global: "judgeEnd",
		},
		preHidden: true,
		audio: "ext:虚界/audio:2",
		frequent(event) {
			return event.result.card.name !== "du";
		},
		check(event) {
			return event.result.card.name !== "du";
		},
		filter(event, player) {
			return get.position(event.result.card, true) == "o";
		},
		async content(event, trigger, player) {
			await player.gain(trigger.result.card, "gain2").gaintag.add(event.name);
			await player.addTempSkill(event.name + "_effect");
		},
		subSkill: {
			effect: {
				silent: true,
				forced: true,
				charlotte: true,
				trigger: {
					global: "phaseEnd",
				},
				audio: "xu_tiandu",
				async content(event, trigger, player) {
					let cards = [];
					game.getGlobalHistory("everything", evt => {
						if (evt.name == "judge") {
							cards.push(evt.result.card);
						}
					});
					let cardsx = [];
					if (cards.length && game.filterPlayer(current => current.hasCard("hesj", card => cards.includes(card)))) {
						game.filterPlayer(current => {
							let card = current.getCards("hesj");
							for (let i of card) {
								if (cards.includes(i)) cardsx.push(i);
								if (i.hasGaintag("xu_tiandu") && !cardsx.includes(i)) cardsx.push(i);
							}
						});
						await player.discard(cardsx);
						if (cardsx && cardsx.some(card => player.hasUseTarget(card, true, true) && get.type2(card) == "trick")) {
							if (cardsx.length > 1) {
								const result = await player
									.chooseCardButton("天妒：请选择并使用一张牌", cardsx)
									.set("filterButton", button => get.player().hasUseTarget(button.link, true, true))
									.set("ai", button => get.player().getUseValue(button.link))
									.forResult();
								if (result?.bool && result.links?.length) {
									await player.chooseUseTarget(result.links);
								} else return;
							} else {
								await player.chooseUseTarget(cardsx[0]);
							}
						}
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_lunshi: {
		trigger: {
			target: "useCardToTarget",
		},
		audio: "ext:虚界/audio:2",
		frequent: true,
		init(player, skill) {
			player.storage[skill];
		},
		filter(event, player) {
			return get.type2(event.card) == "trick";
		},
		mark: true,
		intro: {
			content(storage) {
				let str = "上一次判定的颜色：";
				if (storage) return (str += get.translation(storage));
				return str + "无";
			},
		},
		async content(event, trigger, player) {
			const result = await player.judge().forResult();
			if (result?.color) {
				if (result.color == player.storage[event.name]) {
					let targets = game.players.filter(target => lib.filter.targetEnabled2(trigger.card, target, target));
					if (trigger.targets.length != targets.length && get.type(trigger.card) != "delay") {
						const result = await player
							.chooseTarget("请选择" + get.translation(trigger.card) + "的额外目标", (card, player, target) => {
								const event = get.event().getTrigger();
								if (event.targets.includes(target)) {
									return false;
								}
								return lib.filter.targetEnabled2(event.card, player, target);
							})
							.set("ai", target => {
								const player = get.player(),
									event = get.event().getTrigger();
								return get.effect(target, event.card, player, player);
							})
							.forResult();
						if (result?.bool && result.targets?.length) {
							player.line(result.targets);
							trigger.targets.addArray(result.targets);
							game.log(result.targets, "成为了", trigger.card, "的额外目标");
						}
					}
				} else {
					const result = await player
						.chooseTarget(get.prompt("xu_lunshi"), "令你与一名其他角色摸一张牌", lib.filter.notMe)
						.set("ai", target => {
							var player = get.player();
							if (target == player && player.needsToDiscard(1)) {
								return 1;
							}
							return get.effect(target, { name: "draw" }, player, player);
						})
						.forResult();
					if (result?.targets?.length) {
						game.asyncDraw([player, result.targets[0]]);
						// await result.targets[0].draw()
					}
				}
				player.storage[event.name] = result.color;
			}
		},
		group: "xu_lunshi_wuxie",
		subSkill: {
			wuxie: {
				enable: "chooseToUse",
				audio: "xu_lunshi",
				filter(event, player) {
					return _status.currentPhase != player && player.countCards("hes", card => !(get.tag(card, "damage") > 0.5) && get.type2(card) == "trick") > 0;
				},
				viewAsFilter(player) {
					return _status.currentPhase != player && player.countCards("hes", card => !(get.tag(card, "damage") > 0.5) && get.type2(card) == "trick") > 0;
				},
				filterCard(card, event, player) {
					return !(get.tag(card, "damage") > 0.5) && get.type2(card) == "trick";
				},
				position: "hes",
				viewAs: {
					name: "wuxie",
				},
				prompt: "将一张非伤害锦囊牌当【无懈可击】使用",
				check(card) {
					return 12 - get.value(card);
				},
				threaten: 1.2,
				ai: {
					basic: {
						useful: [6, 4, 3],
						value: [6, 4, 3],
					},
					result: {
						player: 1,
					},
					expose: 0.2,
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_geju: {
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		audio: "ext:虚界/audio:2",
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2(event.skill), lib.filter.notMe)
				.set("ai", target => {
					const player = get.player();
					return -get.attitude(player, target);
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			const result = await target
				.chooseToUse({
					filterCard(card, player, event) {
						if (card.name != "sha" || get.itemtype(card) != "card" || get.position(card) != "h") return false;
						return lib.filter.filterCard.apply(this, arguments) && player.hasUseTarget(card, null, true);
					},
					filterTarget(card, player, target) {
						if (target != _status.event.sourcex && !ui.selected.targets.includes(_status.event.sourcex)) return false;
						return lib.filter.filterTarget.apply(this, arguments);
					},
					prompt() {
						let str = "对" + get.translation(player) + "使用一张【杀】，或点取消";
						if (target.isDamaged() && target.countCards("he") >= target.getDamagedHp()) return str + "交给" + get.translation(player) + get.cnNumber(target.getDamagedHp()) + "张牌否则受到" + get.translation(player) + "造成的一点火焰伤害";
						return str + "受到" + get.translation(player) + "对你造成的1点火属性伤害";
					},
					sourcex: player,
					addCount: true,
					complexTarget: true,
					ai2(target) {
						const player = get.player();
						return get.damageEffect(player, _status.event.sourcex, _status.event.sourcex, "fire");
					},
				})
				.forResult();
			if (!result.bool) {
				if (target.isDamaged() && target.countCards("he") >= target.getDamagedHp()) {
					const result1 = await target
						.chooseToGive(player, target.getDamagedHp(), "he", "〖割据〗：交给" + get.translation(player) + get.cnNumber(target.getDamagedHp()) + "张牌否则受到" + get.translation(player) + "造成的一点火焰伤害")
						.set("ai", card => {
							return 11 - get.value(card);
						})
						.forResult();
					if (!result1.bool) await target.damage("fire");
				} else {
					await target.damage("fire");
				}
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_panli: {
		trigger: {
			source: "damageSource",
			player: "damageEnd",
		},
		audio: "ext:虚界/audio:2",
		mark: true,
		intro: {
			content: "players",
		},
		prompt2(event, player, name) {
			if (name == "damageSource") return "回复一点体力";
			else if (!player.getStorage("xu_panli").includes(event.source)) return "记录" + get.translation(event.source);
			else return "令" + get.translation(event.source) + "使用的下一张红色牌且不是响应牌的目标改为你（若此牌目标唯一且为你，将目标改为其）";
		},
		filter(event, player, name) {
			if (name == "damageSource" && !player.isDamaged()) return false;
			if (name == "damageSource" && _status.currentPhase == player) return player.getHistory("sourceDamage").indexOf(event) != 0 && !player.getStorage("xu_panli_used").includes(name);
			if (name == "damageSource" && _status.currentPhase != player) return !player.getStorage("xu_panli_used").includes(name);
			/*if(name=='damageEnd'&&player.getStorage('xu_panli').includes(event.source))return false*/
			if (name == "damageEnd" && !event.source?.isIn()) return false;
			return !player.getStorage("xu_panli_used").includes(name);
		},
		async content(event, trigger, player) {
			if (event.triggername == "damageSource") {
				player.addTempSkill(event.name + "_used");
				player.markAuto(event.name + "_used", event.triggername);
				await player.recover();
			} else {
				if (player.getStorage(event.name).includes(trigger.source)) {
					trigger.source
						.when({ player: "useCardToPlayer" })
						.filter(evt => get.color(evt.card) == "red" && !evt.respondTo)
						.then(() => {
							const num = trigger.getParent().targets.length,
								name = trigger.getParent().targets[0];
							trigger.getParent().targets.length = 0;
							trigger.getParent().triggeredTargets1.length = 0;
							if (num == 1 && name == sourcex) {
								sourcex.line(player);
								trigger.getParent().targets.push(player);
								game.log(trigger.card, "的目标改为", player);
							} else {
								player.line(sourcex);
								trigger.targets.push(sourcex);
								game.log(trigger.card, "的目标改为", sourcex);
							}
						})
						.vars({ sourcex: player });
				} else player.markAuto(event.name, trigger.source);
				player.addTempSkill(event.name + "_used");
				player.markAuto(event.name + "_used", event.triggername);
			}
		},
		subSkill: {
			used: {
				charlotte: true,
				onremove: true,
				sub: true,
				sourceSkill: "xu_panli",
				_priority: 0,
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_yinxin: {
		enable: "phaseUse",
		usable: 1,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return game.hasPlayer(current => player.getStorage("xu_panli").includes(current));
		},
		chooseButton: {
			dialog(event, player) {
				const dialog = ui.create.dialog("引衅：你可以选择一项", "hidden");
				dialog.add([
					[
						["gain", "获得一名记录角色至多两张牌"],
						["damage", "对至多两名记录角色造成一点火焰伤害"],
					],
					"textbutton",
				]);
				return dialog;
			},
			filter(button) {
				const player = get.player();
				if (button.link == "gain") {
					if (!game.hasPlayer(current => player != current && player.getStorage("xu_panli").includes(current) && current.countGainableCards(player, "he"))) {
						return false;
					}
				}
				return true;
			},
			check(button) {
				const player = get.player();
				if (button.link == "gain") {
					return game.filterPlayer().map(current => {
						if (player.getStorage("xu_panli").includes(current) && current.countGainableCards(player, "h")) return 4;
					});
				}
				if (button.link == "damage") {
					return game.filterPlayer().map(current => {
						if (player.getStorage("xu_panli").includes(current) && get.damageEffect(current, player, player, "fire") >= 0) return 8.8;
					});
				}
				return 3;
			},
			backup(links) {
				return {
					audio: "xu_yinxin",
					filterCard: () => false,
					selectCard: -1,
					pos: links[0],
					filterTarget: () => false,
					selectTarget: -1,
					async content(event, trigger, player) {
						const position = lib.skill.xu_yinxin_backup.pos;
						if (position === "gain") {
							const result = await player
								.chooseTarget("获得其中一名角色至多两张牌", function (card, player, target) {
									return target != player && player.getStorage("xu_panli").includes(target) && target.countGainableCards(player, "he");
								})
								.set("ai", target => {
									const player = get.player();
									return get.attitude(player, target) <= 0;
								})
								.forResult();
							if (result.bool) {
								await player.gainPlayerCard(result.targets[0], [1, 2]);
							} else return;
						} else {
							const result = await player
								.chooseTarget("对至多两名角色造成一点火焰伤害", [1, 2], function (card, player, target) {
									return target != player && player.getStorage("xu_panli").includes(target);
								})
								.set("ai", target => {
									const player = get.player();
									return get.damageEffect(target, player, player, "fire");
								})
								.forResult();
							if (result.bool) {
								for (const target of result.targets) {
									await target.damage("fire");
								}
							} else return;
						}
						let num = player.getHistory("gain", evt => evt.getParent(2) == event).reduce((sum, evt) => sum + evt.cards.length, 0),
							/*num1=player.hasHistory('sourceDamage',(evt)=>evt.getParent(1)==event)   */
							num1 = player.getHistory("sourceDamage", evt => evt.getParent(1) == event).reduce((sum, evt) => sum + evt.num, 0);
						if (num > 1) {
							await player.loseHp();
						} else if (num1) {
							while (num1--) {
								await player.loseHp();
							}
						}
					},
				};
			},
			prompt(links) {
				return `点击“确定”，从${links[0] === "gain" ? "获得一名记录角色至多两张牌" : "对至多两名记录角色各造成一点火焰伤害"}`;
			},
		},
		subSkill: {
			backup: {
				sub: true,
				sourceSkill: "xu_yinxin",
				_priority: 0,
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
	xu_zhenliao: {
		audio: "ext:虚界/audio:2",
		mark: true,
		intro: {
			content(storage, player) {
				if (storage != undefined) return get.translation(storage);
				return "无";
			},
		},
		onremove: true,
		enable: "phaseUse",
		filter(event, player) {
			return (
				player.hasCard(function (card) {
					return !player.getStorage("xu_zhenliao").includes(get.suit(card));
				}, "hs") && game.hasPlayer(current => current.countCards("hs"))
			);
		},
		filterTarget(card, player, target) {
			return target !== player && target.countCards("h");
		},
		async content(event, trigger, player) {
			const targets = [player, event.target];
			const showCardEvent = player.chooseCardOL(targets, `〖镇辽〗：请展示一张手牌`, true);
			showCardEvent.set("filterCard", card => {
				return !get.player()?.getStorage("xu_zhenliao")?.includes(get.suit(card));
			});
			showCardEvent.set("ai", card => {
				return (12 - get.value(card)) * get.event().getRand();
			});
			showCardEvent.set("source", player);
			showCardEvent.set("aiCard", target => {
				const hs = target.getCards("h");
				return { bool: true, cards: [hs.randomGet()] };
			});
			showCardEvent._args.remove("glow_result");
			const result = await showCardEvent.forResult();
			//选完了 展示牌
			const videoId = lib.status.videoId++;
			const cardsToShown = [];
			for (let i = 0; i < targets.length; i++) {
				cardsToShown.push(result[i].cards[0]);
				game.log(targets[i], "展示了", result[i].cards[0]);
			}
			game.broadcastAll(
				(targets, cards, id, player) => {
					const dialog = ui.create.dialog(get.translation(player) + "发动了〖镇辽〗", cards);
					dialog.videoId = id;
					const getName = function (target) {
						if (target._tempTranslate) {
							return target._tempTranslate;
						}
						var name = target.name;
						if (lib.translate[name + "_ab"]) {
							return lib.translate[name + "_ab"];
						}
						return get.translation(name);
					};
					for (let i = 0; i < targets.length; i++) {
						dialog.buttons[i].querySelector(".info").innerHTML = getName(targets[i]) + get.translation(get.suit(cards[i], targets[i]));
					}
				},
				targets,
				cardsToShown,
				videoId,
				player
			);
			await game.delay(3);
			game.broadcastAll("closeDialog", videoId);
			const card1 = cardsToShown[0],
				suit1 = get.suit(card1, event.target),
				card2 = cardsToShown[1],
				suit2 = get.suit(card2, player);
			for (const suit of [suit1, suit2]) {
				if (!player.getStorage(event.name).includes(suit)) player.markAuto(event.name, suit);
			}
			player.when({ player: ["phaseUseBefore", "phaseEnd"] }).then(() => {
				delete player.storage.xu_zhenliao;
				player.update();
			});
			if (suit2 == suit1) {
				if (suit1.length) {
					for (const i of game.filterPlayer().remove(player)) {
						i.addTempSkill("xu_zhenliao_effect");
						i.markAuto("xu_zhenliao_effect", suit1);
					}
				}
			} else {
				const sha = new lib.element.VCard({ name: "sha", nature: "ice", isCard: true });
				if (player.canUse(sha, event.target, false)) {
					await player.useCard(sha, event.target, false);
				}
			}
		},
		group: "xu_zhenliao_sha",
		ai: {
			order: 10,
			result: {
				target: -1,
			},
		},
		subSkill: {
			sha: {
				trigger: {
					source: "damageSource",
					player: "damageEnd",
				},
				filter(event, player) {
					return event?.card?.name == "sha" && event?.hasNature();
				},
				async cost(event, trigger, player) {
					await player.randomDiscard();
				},
			},
			effect: {
				charlotte: true,
				onremove: true,
				mod: {
					cardEnabled(card, player) {
						if (player.getStorage("xu_zhenliao_effect").includes(get.suit(card))) {
							return false;
						}
					},
					cardSavable(card, player) {
						if (player.getStorage("xu_zhenliao_effect").includes(get.suit(card))) {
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
						return get.info("xu_zhenliao_effect").mod.wuxieEnabled(card, null, target, current);
					},
				},
				intro: {
					content: "不能使用$花色的牌",
				},
			},
		},
	},
	xu_tuojiang: {
		audio: "ext:虚界/audio:2",
		mod: {
			attackRange(from, num) {
				return num + from.countMark("xu_tuojiang_attack");
			},
		},
		onremove: true,
		mark: true,
		intro: {
			mark(dialog, storage = [], player) {
				let num = player.getCardUsable("sha");
				if (num == Infinity) num = "∞";
				if (player.storage.xu_tuojiang_equip != undefined && player.storage.xu_tuojiang_equip.length) {
					dialog.addText("当前视为拥有以下装备技能");
					dialog.addSmall([player.storage.xu_tuojiang_equip, "vcard"]);
				}
				dialog.addText("当前攻击范围：" + player.getAttackRange() + "(+" + player.countMark("xu_tuojiang_attack") + ")");
				dialog.addText("当前可使用【杀】次数：" + num);
			},
		},
		trigger: {
			global: ["damageCancelled", "damageZero"],
		},
		filter(event, player) {
			let num = player.getAttackRange();
			return player.hasCard(card => get.cardNameLength(card) == num && player.canRecast(card), "he");
		},
		async cost(event, trigger, player) {
			let num = player.getAttackRange();
			event.result = await player
				.chooseCard("〖拓疆〗：是否重铸任意张牌名字数为" + num + "的牌？", [1, Infinity], "he", (card, player) => _status.event.cards.includes(card) && player.canRecast(card))
				.set("ai", card => {
					if (get.type(card) == "equip") return 8.8;
					return 8 - get.value(card);
				})
				.set(
					"cards",
					player.getCards("he", card => {
						return get.cardNameLength(card) == num;
					})
				)
				.forResult();
		},
		async content(event, trigger, player) {
			await player.recast(event.cards);
			player.addMark(event.name + "_attack", 1, false);
			player.when({ player: ["phaseBegin", "phaseEnd"] }).then(() => {
				player.clearMark("xu_tuojiang_attack", false);
			});
			if (player.hasHistory("lose", evt => evt.getParent(3) == event && evt?.cards.some(card => get.cardNameLength(card) > 1))) {
				const cards = [];
				player.getHistory("lose", evt => {
					if (evt.getParent(3) != event) return false;
					for (const card of evt?.cards) cards.push(card);
				});
				if (cards.length) {
					const cardsx = [];
					for (const card of cards) {
						if (get.type(card, false) == "equip") {
							cardsx.push(card);
						}
					}
					if (cardsx.length) {
						game.log(player, "失去了", player.getStorage("xu_tuojiang_equip"), "的技能");
						delete player.storage.xu_tuojiang_equip;
						player.markAuto(event.name + "_equip", cardsx);
						//cardsx.forEach(card=>card.fix())
						/*player.addAdditionalSkill(
            event.name+'_equip',
            cardsx
                .map(c => get.info(c).skills || [])
                .flat()
               .filter(i => lib.translate[i]),
        );*/
						const cardsy = cardsx.unique();
						player.addAdditionalSkill(
							event.name + "_equip",
							get.skillsFromEquips(cardsy).filter(i => lib.translate[i]),
							true
						);
						player.addSkill(event.name + "_equip");
					}
				}
				player.addMark(event.name + "_sha", 1, false);
				player.addTempSkill(event.name + "_sha");
				game.log(player, "的出【杀】次数+1");
			}
		},
		group: "xu_tuojiang_cancel",
		subSkill: {
			equip: {
				trigger: {
					player: "equipEnd",
				},
				direct: true,
				charlotte: true,
				filter(event) {
					return lib.inpile.includes(event.card.name) && ["equip5", "equip3"].includes(get.subtype(event.card));
				},
				mod: {
					globalFrom(from, to, distance) {
						return (
							distance +
							from
								.getStorage("xu_tuojiang_equip")
								.map(c => {
									let d = get.info(c).distance;
									return d && d.globalFrom;
								})
								.reduce((a, b) => a + (b ? b : 0), 0)
						);
					},
					globalTo(from, to, distance) {
						return (
							distance +
							to
								.getStorage("xu_tuojiang_equip")
								.map(c => {
									let d = get.info(c).distance;
									return d && d.globalTo;
								})
								.reduce((a, b) => a + (b ? b : 0), 0)
						);
					},
				},
				onremove(player, skill) {
					player.removeAdditionalSkill(skill);
				},
				async content(event, trigger, player) {
					game.log(player, "失去了", player.getStorage("xu_tuojiang_equip"), "的技能");
					delete player.storage.xu_tuojiang_equip;
					if (!player.getStorage(event.name).length) {
						player.removeSkill(event.name);
					}
				},
			},
			sha: {
				charlotte: true,
				onremove: true,
				mod: {
					cardUsable(card, player, num) {
						if (card.name == "sha") {
							return num + player.countMark("xu_tuojiang_sha");
						}
					},
				},
			},
			cancel: {
				trigger: {
					source: "damageBegin2",
					player: "damageBegin3",
				},
				audio: "xu_tuojiang",
				filter(event, player) {
					const history = game.getGlobalHistory("everything", evt => {
						return evt.triggername == "damageCancelled" || evt.triggername == "damageZero";
					});
					if (event.triggername == "damageBegin3") return event.source && !player.getHistory("damage", evt => evt.num > 0).length && !history.length;
					return !player.getHistory("sourceDamage", evt => evt.num > 0).length /*player.countSkill('xu_tuojiang_cancel')*/ && !history.length;
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					trigger.cancel();
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_houmu: {
		zhuSkill: true,
		trigger: { player: "phaseZhunbeiBegin" },
		audio: "ext:虚界/audio:2",
		forced: true,
		locked: true,
		logTarget: (event, player) => game.filterPlayer(target => target.group == "qun" && target != player).sortBySeat(),
		async content(event, trigger, player) {
			const targets =
				Array.isArray(event.targets) && event.targets.length
					? event.targets
					: game.filterPlayer(target => target.group == "qun" && target != player).sortBySeat();
			for (const target of targets) {
				if (!target.isIn()) {
					continue;
				}
				if (target.group != "qun") continue;
				if (target != player) {
					const result = !target.countCards("he")
						? { bool: false }
						: await target
								.chooseToGive(player, "he", `交给${get.translation(player)}一张牌并令你本轮下次受到的伤害-1`)
								.set("ai", card => {
									const { player, target } = get.event();
									if (get.effect(target, { name: "guohe_copy2" }, player, player) > 0) {
										return 0;
									}
									return 8 - get.value(card);
								})
								.forResult();
					if (result.bool) {
						await target.addTempSkill(event.name + "_effect", "roundStart");
					} else {
						target.addTempSkill(event.name + "_damage", "roundStart");
						target.markAuto(event.name + "_damage", player);
					}
				}
			}
		},
		subSkill: {
			damage: {
				charlotte: true,
				onremove: true,
				trigger: {
					player: "damageEnd",
				},
				intro: {
					content: (storage, player) => "你每回合首次受到伤害后交给" + get.translation(get.translation(storage)) + "一张牌",
				},
				filter(event, player) {
					return player.getHistory("damage", evt => evt.num > 0).indexOf(event) == 0 && player.countCards("he");
				},
				async cost(event, trigger, player) {
					const target1 = player.getStorage("xu_houmu_damage")[0];
					await player
						.chooseToGive(target1, "he", true)
						.set("ai", get.unuseful)
						.set("prompt", "请交给" + get.translation(target1) + "一张牌")
						.forResult();
				},
			},
			effect: {
				onremove: true,
				charlotte: true,
				trigger: {
					player: "damageBegin3",
				},
				mark: true,
				intro: {
					content: "本轮下次受到的伤害-1",
				},
				async content(event, trigger, player) {
					trigger.num--;
					player.removeSkill(event.name);
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_jieying: {
		frequent: true,
		firstDo: true,
		trigger: {
			global: ["phaseBefore", "changeSkillsBefore"],
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (event.player == player) {
				return false;
			}
			if (event.name == "phase") {
				return event.skill;
			}
			if (event.name == "changeSkills") {
				return event.addSkill.length;
			}
			return true;
		},
		logTarget: "player",
		async content(event, trigger, player) {
			if (trigger.name == "phase") {
				game.log(player, "劫走了", trigger.player, "的回合");
				trigger.player = player;
				event.finish();
			} else {
				let add = trigger.addSkill;
				trigger.addSkill = [];
				player.addSkills(add);
				for (const skill of add) {
					game.log(player, "劫走了", trigger.player, "的〖", skill, "〗");
				}
			}
		},
		_priority: 2,
		ai: {
			threaten: 1.6,
		},
	},
	xu_poxi: {
		group: ["xu_poxi_suit", "xu_poxi_effect", "xu_poxi_hp"],
		audio: "ext:虚界/audio:2",
		direct: true,
		trigger: {
			global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter", "cardsDiscardAfter", "cardsGotoOrderingAfter", "cardsGotoPileAfter"],
		},
		getMovedCards(event, player) {
			if (event.getParent("xu_poxi", true)) return [];
			if (event.washCard) return [];
			const suits = player.getStorage("xu_poxi_suit");
			if (!suits.length) return [];
			let cards = [];
			if (event.name === "lose" || event.name === "loseAsync") {
				game.filterPlayer2(target => {
					if (target === player) return;
					const evt = event.getl?.(target);
					if (evt?.cards?.length) cards.addArray(evt.cards);
				});
			} else {
				const raw = event.cards || [];
				const useParent = event.name === "cardsDiscard" ? event.getParent("useCard") : null;
				const respParent = event.name === "cardsDiscard" ? event.getParent("respond") : null;
				for (const card of raw) {
					const fromAnyPlayer = typeof event.getl === "function" && game.hasPlayer2(p => event.getl(p)?.cards?.includes(card));
					if (fromAnyPlayer) continue;
					if (useParent?.player === player && useParent.cards?.includes(card)) continue;
					if (respParent?.player === player && respParent.cards?.includes(card)) continue;
					cards.add(card);
				}
			}
			return cards.filter(card => suits.includes(get.suit(card)));
		},
		filter(event, player) {
			const gain = lib.skill.xu_poxi.getMovedCards(event, player);
			if (!gain.length) return false;
			const getCardText = card => `${get.translation(card.name) || ""}${get.cardDescription(card) || ""}`;
			const hasDmg = gain.some(card => getCardText(card).includes("伤害"));
			const sha = new lib.element.VCard({
				name: "sha",
				nature: hasDmg ? "stab" : undefined,
				isCard: true,
			});
			return player.hasUseTarget(sha, false, false);
		},
		async content(event, trigger, player) {
			const gain = lib.skill.xu_poxi.getMovedCards(trigger, player);
			if (!gain.length) return;
			const getCardText = card => `${get.translation(card.name) || ""}${get.cardDescription(card) || ""}`;
			const hasHp = gain.some(card => getCardText(card).includes("体力"));
			const hasDmg = gain.some(card => getCardText(card).includes("伤害"));
			const hasSha = gain.some(card => getCardText(card).includes("杀"));
			const sha = new lib.element.VCard({
				name: "sha",
				nature: hasDmg ? "stab" : undefined,
				isCard: true,
			});
			if (!player.hasUseTarget(sha, false, false)) return;
			const effectDesc = [];
			if (hasHp) effectDesc.push("造成伤害后失去等量体力");
			if (hasDmg) effectDesc.push("刺【杀】");
			if (hasSha) effectDesc.push("额外结算一次");
			const tipText = effectDesc.length ? `（${effectDesc.join("、")}）` : "";
			event._xu_poxi_meta = { hasHp, hasSha };
			const next = player.chooseUseTarget(
				`魄袭：是否将${get.translation(gain)}当做【杀】使用${tipText}？`,
				sha,
				gain,
				false,
				"nodistance"
			);
			next.set("addCount", false);
			next.set("logSkill", "xu_poxi");
			const res = await next.forResult();
			if (res?.bool && trigger.getParent()?.name === "muniu_skill") {
				trigger.getParent().cards?.removeArray(gain);
			}
		},
		subSkill: {
			effect: {
				trigger: {
					player: "useCard",
				},
				forced: true,
				silent: true,
				charlotte: true,
				filter(event, player) {
					return Boolean(event.getParent("xu_poxi")?._xu_poxi_meta);
				},
				async content(event, trigger, player) {
					const meta = trigger.getParent("xu_poxi")._xu_poxi_meta;
					if (meta.hasSha) {
						trigger.effectCount = (trigger.effectCount || 1) + 1;
						game.log(player, "令", trigger.card, "额外结算一次");
					}
					if (meta.hasHp) {
						trigger._xu_poxi_hp = true;
					}
				},
				sub: true,
				sourceSkill: "xu_poxi",
			},
			hp: {
				trigger: {
					source: "damageSource",
				},
				forced: true,
				silent: true,
				charlotte: true,
				filter(event, player) {
					return event.player?.isIn() && Boolean(event.getParent("useCard")?._xu_poxi_hp);
				},
				async content(event, trigger, player) {
					await trigger.player.loseHp(trigger.num);
				},
				sub: true,
				sourceSkill: "xu_poxi",
			},
			suit: {
				trigger: {
					global: "roundStart",
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					const prev = player.getStorage("xu_poxi_suit").slice();
					const suits = ["spade", "heart", "club", "diamond"].filter(s => !prev.includes(s));
					const suit = (suits.length ? suits : ["spade", "heart", "club", "diamond"]).randomGet();
					if (prev.length) {
						player.unmarkAuto("xu_poxi_suit", prev);
					}
					player.markAuto("xu_poxi_suit", [suit]);
					player.addTip("xu_poxi_suit", get.translation("xu_poxi_suit") + get.translation(suit));
					game.broadcastAll(
						(p, text) => {
							if (p.marks.xu_poxi_suit?.firstChild) {
								p.marks.xu_poxi_suit.firstChild.innerHTML = text;
							}
						},
						player,
						get.translation(suit)
					);
				},
				onremove(player, skill) {
					delete player.storage[skill];
					player.removeTip(skill);
				},
				intro: {
					markcount: () => undefined,
					content: "已记录$花色",
				},
				sub: true,
				sourceSkill: "xu_poxi",
			},
		},
		ai: {
			threaten: 1.6,
		},
	},

	// 孙权
	xu_woheng: {
		trigger: {
			player: "useCardToPlayered",
			target: "useCardToTargeted",
		},
		audio: "ext:虚界/audio:2",
		zhuanhuanji: true,
		onremove: true,
		mark: true,
		intro: {
			markcount(content, player) {
				const stats = getWohengStats(player);
				return player.storage.xu_woheng ? stats.avgEquip : stats.avgHand;
			},
			content(storage, player) {
				const { avgHand, avgEquip, handMark, equipMark } = getWohengStats(player);
				return `<li>当前手牌均值：${avgHand}(+${handMark})<br><li>当前装备均值：${avgEquip}(+${equipMark})<br>${storage ? "阴：装备区" : "阳：手牌区"}的牌数调整至均值`;
			},
		},
		filter(event, player) {
			const { handDiff, equipDiff } = getWohengStats(player);
			return player.storage.xu_woheng ? equipDiff !== 0 : handDiff !== 0;
		},
		prompt2(event, player) {
			const { avgHand, avgEquip, handDiff, equipDiff } = getWohengStats(player);
			if (!player.storage.xu_woheng) {
				return handDiff < 0
					? `将手牌摸至${avgHand}张（摸${-handDiff}张），然后可令一名其他角色弃置${-handDiff}张手牌`
					: `将手牌弃至${avgHand}张（弃${handDiff}张），然后可令一名其他角色摸${handDiff}张牌`;
			}
			return equipDiff < 0
				? `将装备区牌数增至${avgEquip}张，然后可令一名其他角色弃置${-equipDiff}张装备牌`
				: `将装备区牌数弃至${avgEquip}张，然后可令一名其他角色置入${equipDiff}张装备牌`;
		},
		check(event, player) {
			const { handDiff, equipDiff } = getWohengStats(player);
			const diff = player.storage.xu_woheng ? equipDiff : handDiff;
			if (diff < 0) return true;
			const hasAlly = game.hasPlayer(t => t != player && get.attitude(player, t) > 0 && (!player.storage.xu_woheng || t.hasEnabledSlot()));
			return hasAlly && diff <= 2;
		},
		async content(event, trigger, player) {
			const isYin = Boolean(player.storage.xu_woheng);
			const { handDiff, equipDiff } = getWohengStats(player);
			const diff = isYin ? equipDiff : handDiff;
			const absDiff = Math.abs(diff);

			player.changeZhuanhuanji("xu_woheng");

			if (!isYin) {
				if (diff < 0) {
					await player.draw(absDiff);
				} else if (diff > 0) {
					await player.chooseToDiscard(absDiff, "h", true);
				}
			} else {
				if (diff < 0) {
					await equipFromPile(player, absDiff);
				} else if (diff > 0) {
					await player.chooseToDiscard(absDiff, "e", true);
				}
			}

			if (!absDiff) return;
			const hasValidTarget = game.hasPlayer(target => {
				if (target == player) return false;
				if (!isYin) return diff > 0 || target.countDiscardableCards(target, "h") > 0;
				return diff > 0 ? target.hasEnabledSlot() : target.countDiscardableCards(target, "e") > 0;
			});
			if (!hasValidTarget) return;

			const cnNum = get.cnNumber(absDiff);
			const targetPrompt = !isYin
				? diff < 0
					? `斡衡：令一名其他角色弃置${cnNum}张手牌`
					: `斡衡：令一名其他角色摸${cnNum}张牌`
				: diff < 0
					? `斡衡：令一名其他角色弃置${cnNum}张装备牌`
					: `斡衡：令一名其他角色随机置入${cnNum}张装备牌`;

			const result = await player
				.chooseTarget(targetPrompt)
				.set("isYin", isYin)
				.set("diff", diff)
				.set("absDiff", absDiff)
				.set("filterTarget", (card, player, target) => {
					if (target == player) return false;
					const { isYin: yin, diff: d } = get.event();
					if (!yin) return d > 0 || target.countDiscardableCards(target, "h") > 0;
					return d > 0 ? target.hasEnabledSlot() : target.countDiscardableCards(target, "e") > 0;
				})
				.set("ai", target => {
					const player = get.player();
					const { isYin: yin, diff: d, absDiff: n } = get.event();
					if (d < 0) {
						const pos = yin ? "e" : "h";
						const discardNum = Math.min(n, target.countDiscardableCards(target, pos));
						return get.effect(target, { name: "guohe_copy2" }, player, player) * Math.max(1, discardNum);
					}
					return get.effect(target, { name: "draw" }, player, player) * n;
				})
				.forResult();

			if (!result.bool || !result.targets?.length) return;
			const target = result.targets[0];
			if (!isYin) {
				if (diff > 0) {
					await target.draw(absDiff);
				} else {
					await target.chooseToDiscard(absDiff, "h", true);
				}
			} else {
				if (diff > 0) {
					await equipFromPile(target, absDiff);
				} else {
					await target.chooseToDiscard(absDiff, "e", true);
				}
			}
		},
		ai: {
			order: 9,
			result: {
				player: 1,
			},
		},
	},
	xu_zhitong: {
		trigger: {
			global: "phaseEnd",
		},
		audio: "ext:虚界/audio:3",
		mark: true,
		onremove: true,
		intro: {
			markcount(content, player) {
				return player.getRoundHistory("useSkill", evt => evt.skill === "xu_woheng").length + 1;
			},
			content(storage, player) {
				const cnt = player.getRoundHistory("useSkill", evt => evt.skill === "xu_woheng").length;
				return `本轮已发动〖斡衡〗${cnt}次（本回合获得或弃置至少${cnt + 1}张牌可触发）`;
			},
		},
		filter(event, player) {
			if (event.player.group != player.group) return false;
			const gainedCount = player
				.getHistory("gain", evt => evt.cards2?.length)
				.reduce((sum, evt) => sum + evt.cards2.length, 0);
			const lostCount = player
				.getHistory("lose", evt => evt.cards2?.length && (evt.type == "discard" || evt.getlx === false))
				.reduce((sum, evt) => sum + evt.cards2.length, 0);
			const threshold = player.getRoundHistory("useSkill", evt => evt.skill === "xu_woheng").length + 1;
			if (gainedCount < threshold && lostCount < threshold) return false;
			return getZhitongTricks(player).length > 0;
		},
		async content(event, trigger, player) {
			const availableTricks = getZhitongTricks(player);
			if (!availableTricks.length) return;
			const result = await player
				.chooseButton(["〖制统〗", "视为使用以下一张牌", [availableTricks, "vcard"]])
				.set("ai", button => get.player().getUseValue(button.link))
				.forResult();
			if (result.bool && result.links?.length) {
				const trick = result.links[0];
				await player.chooseUseTarget(new lib.element.VCard({ name: trick.name, nature: trick.nature }));
			}
		},
		group: "xu_zhitong_damage",
		subSkill: {
			mark: {
				charlotte: true,
				onremove(player) {
					player.clearMark("xu_woheng_hand", false);
					player.clearMark("xu_woheng_equip", false);
				},
			},
			damage: {
				trigger: {
					source: "damageSource",
					player: "damageEnd",
				},
				audio: "ext:虚界/audio:3",
				filter(event, player) {
					if (!player.hasSkill("xu_woheng")) return false;
					if (lib.config.extension_虚界_xu_sunquan != "false") {
						if (player.countMark("xu_woheng_hand") + player.countMark("xu_woheng_equip") >= 2) return false;
					}
					return true;
				},
				prompt2(event, player) {
					return `转换〖斡衡〗（当前为${player.storage.xu_woheng ? "阴" : "阳"}）的状态并令本轮一个数值+1`;
				},
				async content(event, trigger, player) {
					player.addTempSkill("xu_zhitong_mark", "roundEnd");
					player.changeZhuanhuanji("xu_woheng");
					game.log(player, "的", "〖斡衡〗", "发生了状态变更");
					game.delayx();
					const result = await player
						.chooseControl("选项一", "选项二")
						.set("choiceList", ["令手牌区的数值+1", "令装备区的数值+1"])
						.set("prompt", "〖制统〗：请选择一项")
						.set("ai", () => {
							const p = get.player();
							return p.countCards("h") <= 3 || get.event().getRand() < 0.7 ? "选项一" : "选项二";
						})
						.forResult();
					if (result.control == "选项一") {
						player.addMark("xu_woheng_hand", 1, false);
						game.log(player, "的〖斡衡〗手牌区数值+1");
					} else {
						player.addMark("xu_woheng_equip", 1, false);
						game.log(player, "的〖斡衡〗装备区数值+1");
					}
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_pingjian: {
		trigger: {
			player: [
				"phaseBegin",
				"phaseZhunbeiBegin",
				"damageEnd",
				"phaseJieshuBegin",
				"loseAfter",
				"useCard",
				"phaseEnd",
				"phaseDrawBegin",
				"phaseUseBegin",
				"recoverEnd",
				"loseHpEnd",
				"dying",
				"judge",
				"gainMaxHpEnd",
				"loseMaxHpEnd",
			],
		},
		audio: "ext:虚界/audio:2",
		group: "xu_pingjian_use",
		frequent: true,
		marktext: "鉴",
		intro: {
			name: "评鉴",
			markcount(storage) {
				return Array.isArray(storage) ? storage.length : 0;
			},
			content(storage) {
				const list = Array.isArray(storage) ? storage : [];
				return list.length ? "本局已评鉴技能：" + list.map(s => `【${get.translation(s)}】`).join("") : "暂未评鉴技能";
			},
		},
		onremove(player) {
			delete player.storage.xu_pingjian;
			player.unmarkSkill("xu_pingjian");
		},
		async content(event, trigger, player) {
			const characterList = Object.keys(lib.character).randomSort();
			const usedSkills = player.getStorage("xu_pingjian");
			const candidates = [];
			const seenCharNames = new Set();
			const seenSkillNames = new Set();
			const triggerName =
				event.triggername == "recoverEnd" ? ["recoverEnd", "recoverAfter"][Math.floor(get.event().getRand("xu_pingjian_recover") * 2)] : event.triggername;
			const targetPlayer = trigger.player || player;

			for (const name of characterList) {
				if (name.includes("zuoci") || name.includes("xushao")) continue;
				const charTrans = get.translation(name);
				if (seenCharNames.has(charTrans)) continue;
				const skills = get.character(name)?.skills || [];
				for (const skill of skills) {
					if (skill == "tyxiezhan") continue;
					if (player.hasSkill(skill, null, false, false) || usedSkills.includes(skill) || candidates.includes(skill)) continue;
					const skillTrans = get.translation(skill);
					if (seenSkillNames.has(skillTrans)) continue;

					let matched = false;
					for (const skill2 of game.expandSkills([skill])) {
						const info = lib.skill[skill2];
						if (!info || info.charlotte || get.is.zhuanhuanji(skill2, targetPlayer)) continue;
						if (!info.trigger?.player || info.silent || info.limited || info.juexingji || info.hiddenSkill || info.dutySkill || (info.zhuSkill && !targetPlayer.isZhu2())) {
							continue;
						}
						const tp = info.trigger.player;
						if (tp != triggerName && (!Array.isArray(tp) || !tp.includes(triggerName))) continue;
						if (info.ai && ((info.ai.combo && !targetPlayer.hasSkill(info.ai.combo)) || info.ai.notemp || info.ai.neg)) continue;
						if (info.init) continue;
						if (info.filter) {
							let ok = false;
							if (typeof info.getIndex === "function") {
								try {
									const indexedData = info.getIndex(trigger, targetPlayer, triggerName);
									if (Array.isArray(indexedData)) {
										ok = indexedData.some(t => {
											try {
												return Boolean(info.filter(trigger, targetPlayer, triggerName, t));
											} catch (e) {
												return false;
											}
										});
									} else if (typeof indexedData === "number" && indexedData > 0) {
										ok = Boolean(info.filter(trigger, targetPlayer, triggerName, true));
									}
								} catch (e) {
									ok = false;
								}
							} else {
								try {
									ok = Boolean(info.filter(trigger, targetPlayer, triggerName, true));
								} catch (e) {
									ok = false;
								}
							}
							if (!ok) continue;
						}
						matched = true;
						break;
					}
					if (matched) {
						seenCharNames.add(charTrans);
						seenSkillNames.add(skillTrans);
						candidates.push(skill);
						break;
					}
				}
				if (candidates.length >= 3) break;
			}
			if (!candidates.length) return;

			const skill = candidates[Math.floor(get.event().getRand("xu_pingjian_skill") * candidates.length)];
			player.markAuto("xu_pingjian", [skill]);
			player.addTempSkill("xu_pingjian_temp");

			if (["dying", "judge", "useCard"].includes(triggerName)) {
				targetPlayer.addTempSkill(skill, trigger.name + "End");
			} else if (triggerName == "useCardToPlayer") {
				targetPlayer.addTempSkill(skill, "useCardToPlayered");
			} else if (triggerName == "phaseBegin") {
				targetPlayer.addTempSkill(skill, ["phaseBeforeEnd", "phaseZhunbeiBefore"]);
			} else {
				targetPlayer.addTempSkill(skill, trigger.name + "After");
			}

			const arrange = event.getParent("arrangeTrigger", true);
			if (arrange) {
				const { doingList, doing } = arrange;
				const num1 = doingList.indexOf(doing);
				const num2 = doingList.findIndex(i => i.player == targetPlayer);
				if (num1 > num2) {
					const toadds = [];
					for (const skill2 of game.expandSkills([skill])) {
						const info = lib.skill[skill2];
						if (!info) continue;
						if (typeof info.getIndex === "function") {
							const indexedResult = info.getIndex(trigger, targetPlayer, triggerName);
							if (Array.isArray(indexedResult)) {
								indexedResult.forEach(indexedData => toadds.push({ indexedData, skill2 }));
							} else if (typeof indexedResult === "number" && indexedResult > 0) {
								for (let i = 0; i < indexedResult; i++) toadds.push({ indexedData: true, skill2 });
							}
						} else {
							toadds.push({ indexedData: true, skill2 });
						}
					}
					for (const { indexedData, skill2 } of toadds) {
						if (lib.filter.filterTrigger(trigger, targetPlayer, triggerName, skill2, indexedData)) {
							await game.createTrigger(triggerName, skill2, targetPlayer, trigger, indexedData);
						}
					}
				}
			}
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
							num = player.needsToDiscard() ? 0.7 : 0.5;
						}
						if (target.hp >= 4) return [1, num * 2];
						if (target.hp == 3) return [1, num * 1.5];
						if (target.hp == 2) return [1, num * 0.5];
					}
				},
			},
		},
		_priority: 3,
		subSkill: {
			use: {
				audio: "ext:虚界/audio:2",
				enable: "phaseUse",
				usable: 1,
				async content(event, trigger, player) {
					const evt = event.getParent(2);
					const characterList = Object.keys(lib.character).randomSort();
					const usedSkills = player.getStorage("xu_pingjian");
					const list = {};
					const seenCharNames = new Set();
					const seenSkillNames = new Set();

					for (const name of characterList) {
						if (name.includes("zuoci") || name.includes("xushao")) continue;
						const charTrans = get.translation(name);
						if (seenCharNames.has(charTrans)) continue;
						const skills = get.character(name)?.skills || [];
						for (const skill of skills) {
							if (player.hasSkill(skill, null, false, false) || usedSkills.includes(skill)) continue;
							const skillTrans = get.translation(skill);
							if (seenSkillNames.has(skillTrans) || get.is.locked(skill, player)) continue;

							const translation = lib.translate[skill + "_info"];
							if (translation && translation.includes("当你于出牌阶段") && !translation.includes("当你于出牌阶段外")) {
								if (!list[name]) list[name] = [];
								list[name].add(skill);
								seenCharNames.add(charTrans);
								seenSkillNames.add(skillTrans);
								continue;
							}
							for (const skill2 of game.expandSkills([skill])) {
								const info = lib.skill[skill2];
								if (!info || !info.enable || info.charlotte || info.juexingji || info.hiddenSkill || info.dutySkill || get.is.zhuanhuanji(skill2, player) || (info.zhuSkill && !player.isZhu2())) {
									continue;
								}
								const en = info.enable;
								const matchEnable =
									en == "phaseUse" ||
									en == "chooseToUse" ||
									(Array.isArray(en) && (en.includes("phaseUse") || en.includes("chooseToUse")));
								if (!matchEnable) continue;
								if (info.ai && ((info.ai.combo && !player.hasSkill(info.ai.combo)) || info.ai.notemp || info.ai.neg)) continue;
								if (info.init || info.onChooseToUse) continue;
								if (info.filter) {
									try {
										if (!info.filter(evt, player)) continue;
									} catch (e) {
										continue;
									}
								} else if (info.viewAs && typeof info.viewAs != "function") {
									try {
										if (evt.filterCard && !evt.filterCard(info.viewAs, player, evt)) continue;
										if (info.viewAsFilter && info.viewAsFilter(player) == false) continue;
									} catch (e) {
										continue;
									}
								}
								if (!list[name]) list[name] = [];
								list[name].add(skill);
								seenCharNames.add(charTrans);
								seenSkillNames.add(skillTrans);
								break;
							}
						}
						if (Object.keys(list).length >= 3) break;
					}
					if (!Object.keys(list).length) return;

					const controls = Object.values(list).flat();
					const resultx = await player
						.chooseControl(controls, "cancel2")
						.set("dialog", ["〖评鉴〗：请选择要发动的技能", [Object.keys(list), "character"]])
						.set("ai", () => {
							const evt = _status.event;
							const listCtrls = (evt.controls || []).filter(c => c !== "cancel2");
							if (!listCtrls.length) return "cancel2";
							let best = listCtrls[0];
							let bestScore = -Infinity;
							for (const sk of listCtrls) {
								const info = get.info(sk);
								const thr = typeof info?.ai?.threaten === "number" ? info.ai.threaten : 1.2;
								const ord = typeof info?.ai?.order === "number" ? info.ai.order * 0.15 : 0.8;
								const score = thr + ord;
								if (score > bestScore) {
									bestScore = score;
									best = sk;
								}
							}
							return best;
						})
						.forResult();
					const control = resultx.control;
					if (control && control !== "cancel2") {
						player.markAuto("xu_pingjian", [control]);
						player.addTempSkill(control, "phaseUseEnd");
					}
				},
				ai: {
					order: 7,
					result: {
						player: 1,
					},
				},
			},
			temp: {
				charlotte: true,
				forced: true,
				silent: true,
				popup: false,
				firstDo: true,
				priority: Infinity,
				trigger: {
					player: ["useSkillAfter", "logSkill"],
				},
				filter(event, player) {
					const info = get.info(event.skill);
					if (info && info.charlotte) return false;
					const skill = get.sourceSkillFor(event);
					return player.hasStorage("xu_pingjian", skill) && player.hasSkill(skill, null, false, false);
				},
				async content(event, trigger, player) {
					const skill = get.sourceSkillFor(trigger);
					player.removeSkill(skill);
				},
				_priority: Infinity,
			},
		},
	},

	// 新赵云
	xu_juejing: {
		trigger: {
			global: ["changeHp", "dieBegin", "phaseBegin", "dying"],
		},
		forced: true,
		locked: true,
		charlotte: true,
		filter(event, player) {
			if (event.name === "die") return event.player === player;
			return true;
		},
		async content(event, trigger, player) {
			const viewAsSkill = event.name + "_viewAs";
			const current = _status.currentPhase;

			const addViewAs = target => {
				if (!target.additionalSkills["xu_juejing"]?.includes(viewAsSkill)) {
					target.addAdditionalSkill("xu_juejing", viewAsSkill);
				}
			};
			const removeViewAs = target => {
				target.removeAdditionalSkill("xu_juejing", viewAsSkill);
			};
			const removeAll = () => {
				game.filterPlayer(target => removeViewAs(target));
			};

			// 1. 自己死亡 → 清理所有
			if (trigger.name === "die") {
				removeAll();
				return;
			}

			// 2. 非最低体力 → 移除所有
			if (!player.isMinHp()) {
				removeAll();
				return;
			}

			// 3. 是最低体力 → 更新标记
			game.filterPlayer(target => {
				if (target !== player && target !== current) {
					removeViewAs(target);
				}
			});

			if (current && current !== player) {
				addViewAs(current);
				current.markSkillCharacter(viewAsSkill, player, "绝境", `你对${get.translation(player)}使用牌无距离和次数限制`);
			}

			if (current) {
				addViewAs(player);
				player.markSkillCharacter(viewAsSkill, current, "绝境", `你对${get.translation(current)}使用牌无距离和次数限制`);
			}
		},
		subSkill: {
			viewAs: {
				charlotte: true,
				onremove: true,
				mod: {
					cardname(card, player) {
						if (lib.card[card.name]?.type === "basic") {
							return "sha";
						}
					},
					targetInRange(card, player, target) {
						if (target !== player && target.hasSkill("xu_juejing_viewAs")) {
							return true;
						}
					},
					cardUsableTarget(card, player, target) {
						if (target !== player && target.hasSkill("xu_juejing_viewAs")) {
							return true;
						}
					},
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_huzhu: {
		trigger: {
			global: "useCardToPlayered",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return event.card.name == "sha" && event.player != player && event.player.isIn();
		},
		async cost(event, trigger, player) {
			if (player.isMinHp()) await player.draw();
			if (
				player.canUse({ name: "sha", isCard: true }, trigger.player, false, false) &&
				(player.hasCard(card => get.name(card, player) === "sha" && player.canUse(card, trigger.player, false, false), "hes") ||
					player.hasSkillTag("respondSha", null, "use"))
			) {
				const result = await player
					.chooseToUse(
						function (card, player, event) {
							if (get.name(card) != "sha") {
								return false;
							}
							return lib.filter.filterCard.apply(this, arguments);
						},
						"〖护主〗：是否对" + get.translation(trigger.player) + "使用一张杀？"
					)
					.set("logSkill", "xu_huzhu")
					.set("complexSelect", true)
					.set("complexTarget", true)
					.set("filterTarget", function (card, player, target) {
						if (target != _status.event.sourcex && !ui.selected.targets.includes(_status.event.sourcex)) {
							return false;
						}
						return lib.filter.targetEnabled.apply(this, arguments);
					})
					.set("sourcex", trigger.player)
					.forResult();
				if (result.bool) {
					if (player.hasHistory("sourceDamage", evt => evt.getParent(4) == event)) {
						trigger.targets.length = 0;
						trigger.all_excluded = true;
						game.log(trigger.card, "被无效了");
					} else await player.loseHp();
				}
			}
		},
		ai: {
			threaten: 1.3,
		},
	},

	// 宴步骘
	xu_yansha: {
		enable: "chooseToUse",
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return game.hasPlayer(target => !target.isLinked() && event.filterCard({ name: "jiu", isCard: true }, target, event));
		},
		prompt: "是否横置一名角色以视为其使用一张【酒】",
		filterTarget(card, player, target) {
			return !target.isLinked() && target.hasUseTarget({ name: "jiu", isCard: true }, true, true);
		},
		usable: 1,
		async content(event, trigger, player) {
			await event.target.link(true);
			await event.target.useCard({ name: "jiu", isCard: true }, event.target);
		},
		hiddenCard(player, name) {
			if (name == "jiu") {
				return game.hasPlayer(target => !target.isLinked());
			}
			return false;
		},
		mod: {
			targetInRange(card, player, target) {
				if (target.isLinked()) {
					return true;
				}
			},
		},
		ai: {
			save: true,
			skillTagFilter(player, tag, arg) {
				return game.hasPlayer(target => !target.isLinked()) && player.hasUseTarget("jiu", true, true);
			},
			order: 8,
			result: {
				player(player) {
					if (_status.event.parent.name == "phaseUse") {
						if (player.countCards("h", "jiu") > 0) {
							return 0;
						}
						if (player.getEquip("zhuge") && player.countCards("h", "sha") > 1) {
							return 0;
						}
						if (!player.countCards("h", "sha")) {
							return 0;
						}
						var targets = [];
						var target;
						var players = game.filterPlayer();
						for (var i = 0; i < players.length; i++) {
							if (get.attitude(player, players[i]) < 0) {
								if (player.canUse("sha", players[i], true, true)) {
									targets.push(players[i]);
								}
							}
						}
						if (targets.length) {
							target = targets[0];
						} else {
							return 0;
						}
						var num = get.effect(target, { name: "sha" }, player, player);
						for (var i = 1; i < targets.length; i++) {
							var num2 = get.effect(targets[i], { name: "sha" }, player, player);
							if (num2 > num) {
								target = targets[i];
								num = num2;
							}
						}
						if (num <= 0) {
							return 0;
						}
						var e2 = target.getEquip(2);
						if (e2) {
							if (e2.name == "tengjia") {
								if (
									!player.countCards("h", {
										name: "sha",
										nature: "fire",
									}) &&
									!player.getEquip("zhuque")
								) {
									return 0;
								}
							}
							if (e2.name == "renwang") {
								if (!player.countCards("h", { name: "sha", color: "red" })) {
									return 0;
								}
							}
							if (e2.name == "baiyin") {
								return 0;
							}
						}
						if (player.getEquip("guanshi") && player.countCards("he") > 2) {
							return 1;
						}
						return target.countCards("h") > 3 ? 0 : 1;
					}
					if (player == _status.event.dying || player.isTurnedOver()) {
						return 3;
					}
				},
			},
			effect: {
				target(card, player, target) {
					if (target.isTurnedOver()) {
						if (get.tag(card, "damage")) {
							if (player.hasSkillTag("jueqing", false, target)) {
								return [1, -2];
							}
							if (target.hp == 1) {
								return;
							}
							return [1, target.countCards("h") / 2];
						}
					}
				},
			},
		},
	},
	xu_zuoyan: {
		group: "xu_zuoyan_sha",
		trigger: {
			global: "addJiu",
		},
		audio: "ext:虚界/audio:2",
		usable: 1,
		filter(event, player) {
			return event.player != player;
		},
		async content(event, trigger, player) {
			await player.useCard({ name: "sha", isCard: true }, trigger.player);
			if (trigger.player?.isIn()) {
				if (player.hasAllHistory("sourceDamage", evt => evt.getParent(3) == event)) {
					const result = await trigger.player
						.chooseToUse({
							filterCard(card, player, event) {
								const trigger = get.event().getTrigger();
								if (card.name != "sha" || get.itemtype(card) != "card" || get.position(card) != "h") return false;
								return lib.filter.filterCard.apply(this, arguments) && trigger.player.hasUseTarget(card, null, true);
							},
							filterTarget(card, player, target) {
								if (target != _status.event.sourcex && !ui.selected.targets.includes(_status.event.sourcex)) return false;
								return lib.filter.filterTarget.apply(this, arguments);
							},
							prompt() {
								return "你可以对" + get.translation(_status.event.sourcex) + "使用一张【杀】";
							},
							sourcex: player,
							addCount: true,
							complexTarget: true,
							ai2(target) {
								const player = get.player();
								return get.effect(target, { name: "sha" }, player, player);
							},
						})
						.forResult();
				} else game.asyncDraw([player, trigger.player]);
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
					player.clearMark("xu_zuoyan_sha", false);
				},
			},
			sha: {
				trigger: {
					player: "damageBegin3",
				},
				audio: "xu_zuoyan",
				mod: {
					cardUsable(card, player, num) {
						if (card.name == "jiu") {
							return (num -= player.countMark("xu_zuoyan_sha"));
						}
					},
				},
				filter(event, player) {
					return event.card?.name == "sha" && event.getParent(2).jiu == true && player.getCardUsable("jiu") > 0;
				},
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					let num = player.getCardUsable("jiu");
					if (num > 0) {
						player.addTempSkill("xu_zuoyan_mark", "phaseEnd");
						player.addMark(event.name, 1, false);
						trigger.cancel();
					}
				},
			},
		},
	},

	// 宴孙权
	xu_jushang: {
		enable: "phaseUse",
		trigger: {
			player: "damageEnd",
		},
		audio: "ext:虚界/audio:2",
		usable: 1,
		filterTarget(card, player, target) {
			return target != player && !target.isLinked() && player.canCompare(target);
		},
		filter(event, player) {
			return game.hasPlayer(target => target != player && !target.isLinked() && player.canCompare(target));
		},
		prompt: "请选择一名其他角色与其横置并拼点",
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt2(event.skill), function (card, player, target) {
					return player.canCompare(target) && target != player && !target.isLinked();
				})
				.set("ai", function (target) {
					var player = _status.event.player;
					if (get.attitude(player, target) < 0) {
						return get.effect(target, { name: "sha" }, player, player);
					}
					return 0;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.target || event.targets[0];
			await player.link(true);
			await target.link(true);
			await player.chooseToCompare(target);
		},
		ai: {
			order: 9,
			result: {
				target(player, target) {
					const att = get.attitude(player, target);
					const nh = target.countCards("h");
					if (att > 0) {
						const js = target.getCards("j");
						if (js.length) {
							const jj = js[0].viewAs ? { name: js[0].viewAs } : js[0];
							if (jj.name == "guohe" || js.length > 1 || get.effect(target, jj, target, player) < 0) {
								return 3;
							}
						}
						if (target.getEquip("baiyin") && target.isDamaged() && get.recoverEffect(target, player, player) > 0) {
							if (target.hp == 1 && !target.hujia) {
								return 1.6;
							}
							if (target.hp == 2) {
								return 0.01;
							}
							return 0;
						}
					}
					const es = target.getCards("e");
					const noe = es.length == 0 || target.hasSkillTag("noe");
					const noe2 = es.length == 1 && es[0].name == "baiyin" && target.isDamaged();
					const noh = nh == 0 || target.hasSkillTag("noh");
					if (noh && (noe || noe2)) {
						return 0;
					}
					if (att <= 0 && !target.countCards("he")) {
						return 1.5;
					}
					return -1.5;
				},
			},
		},
	},
	xu_zhuoshi: {
		trigger: {
			global: ["chooseToCompareAfter", "compareMultipleAfter"],
		},
		group: "xu_zhuoshi_jiu",
		audio: "ext:虚界/audio:2",
		usable: 1,
		frequent: true,
		filter(event, player) {
			if (event.preserve) {
				return false;
			}
			const list = [event.player, event.target];
			const targets = list.slice().filter(i => (event.num1 - event.num2) * get.sgn(0.5 - list.indexOf(i)) <= 0);
			return targets.some(i => {
				const target = list[1 - list.indexOf(i)];
				return target.countCards("h");
			});
		},
		async content(event, trigger, player) {
			const list = [trigger.player, trigger.target];
			let targets = list.slice().filter(i => (trigger.num1 - trigger.num2) * get.sgn(0.5 - list.indexOf(i)) <= 0);
			targets = targets
				.filter(i => {
					const target = list[1 - list.indexOf(i)];
					return target.countCards("h");
				})
				.sortBySeat(player);
			for (const i of targets) {
				const aim = list[1 - list.indexOf(i)];
				if (aim != player) {
					await aim
						.chooseToGive(player, "he", true)
						.set("ai", get.unuseful)
						.set("prompt", "请交给" + get.translation(player) + "一张牌");
				}
				await i.link(true);
				await i.useCard({ name: "jiu", isCard: true }, i);
			}
		},
		subSkill: {
			jiu: {
				trigger: {
					global: "jiuBegin",
				},
				filter(event, player) {
					return event.getParent(2).name == "xu_zhuoshi";
				},
				direct: true,
				firstDo: true,
				charlotte: true,
				async content(event, trigger, player) {
					trigger.setContent(lib.skill.xu_zhuoshi_jiu.jiuContent);
				},
				async jiuContent(event, trigger, player) {
					const { target, card } = event;
					if (typeof event.baseDamage != "number") {
						event.baseDamage = 1;
					}
					if (target.isDying() || event.getParent(2).type == "dying") {
						target.recover();
						if (_status.currentPhase == target && typeof target.getStat().card.xu_jiu == "number") {
							target.getStat().card.xu_jiu--;
						}
					} else {
						game.addVideo("jiuNode", target, true);
						if (!target.storage.xu_jiu) {
							target.storage.xu_jiu = 0;
						}
						target.storage.xu_jiu += event.baseDamage;
						game.broadcastAll(
							function (target, card, gain2) {
								target.addSkill("xu_jiu");
								if (!target.node.xu_jiu && lib.config.jiu_effect) {
									target.node.xu_jiu = ui.create.div(".playerjiu", target.node.avatar);
									target.node.xu_jiu2 = ui.create.div(".playerjiu", target.node.avatar2);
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
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jiu: {
		trigger: {
			player: "useCard1",
		},
		filter(event) {
			return event.card && event.card.name == "sha";
		},
		forced: true,
		charlotte: true,
		firstDo: true,
		async content(event, trigger, player) {
			if (!trigger.baseDamage) {
				trigger.baseDamage = 1;
			}
			trigger.baseDamage += player.storage.xu_jiu;
			trigger.xu_jiu = true;
			trigger.xu_jiu_add = player.storage.xu_jiu;
			if (lib.skill.jiu2.filter(trigger, player)) {
				game.broadcastAll(function (player) {
					player.removeSkill("xu_jiu");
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
			if (player.node.xu_jiu) {
				player.node.xu_jiu.delete();
				player.node.xu_jiu2.delete();
				delete player.node.xu_jiu;
				delete player.node.xu_jiu2;
			}
			delete player.storage.xu_jiu;
		},
		ai: {
			damageBonus: true,
			skillTagFilter(player, tag, arg) {
				if (tag === "damageBonus") {
					return arg && arg.card && arg.card.name === "sha";
				}
			},
		},
		_priority: 1,
	},
	xu_yanzhong: {
		forced: true,
		juexingji: true,
		skillAnimation: true,
		animationColor: "soil",
		derivation: "xu_duduan",
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			const Linktargets = game.filterPlayer(target => target.isLinked()),
				noLinktargets = game.filterPlayer(target => !target.isLinked());
			return Linktargets.length > noLinktargets.length;
		},
		async content(event, trigger, player) {
			player.awakenSkill(event.name);
			if (player.isTurnedOver()) {
				await player.turnOver(false);
			}
			if (player.isLinked()) {
				await player.link(false);
			}
			const Linktargets = game.filterPlayer(target => target.isLinked());
			for (const target of Linktargets) await target.damage();
			await player.addSkills("xu_duduan");
		},
		ai: {
			combo: "xu_yanzhong",
		},
	},
	xu_duduan: {
		trigger: {
			player: "linkBegin",
		},
		forced: true,
		locked: false,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return player.hasUseTarget({ name: "sha", isCard: true }, true, true);
		},
		async content(event, trigger, player) {
			trigger.cancel();
			await player.chooseUseTarget({ name: "sha", isCard: true });
		},
		group: "xu_duduan_sha",
		subSkill: {
			sha: {
				trigger: {
					player: "useCardToTarget",
				},
				filter(event, player) {
					const Linktargets = game.filterPlayer(target => target != player && target.isLinked());
					return event.getParent(3).name == "xu_duduan" && event.card.name == "sha" && event.isFirstTarget && (Linktargets.length > 1 || (Linktargets.length == 1 && !event.targets.includes(Linktargets[0])));
				},
				async cost(event, trigger, player) {
					event.result = await player
						.chooseTarget(
							"〖独断〗：请额外指定任意个横置角色为目标",
							function (card, player, target) {
								const event = get.event().getTrigger();
								if (event.targets.includes(target)) {
									return false;
								}
								return target != player && target.isLinked();
							},
							[1, Infinity]
						)
						.set("ai", target => {
							const trigger = get.event().getParent().getTrigger();
							return get.effect(target, trigger.card, trigger.player, player);
						})
						.forResult();
				},
				async content(event, trigger, player) {
					event.targets.sortBySeat();
					game.log(event.targets, "成为了", trigger.card, "的额外目标");
					trigger.getParent().targets.addArray(event.targets);
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},

	xu_sishou: {
		//由鬼神易所写我再进行魔改
		enable: ["chooseToUse", "chooseToRespond"],
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (!player.countCards("he")) {
				return false;
			}
			for (const i of lib.inpile) {
				if (!event.respondTo) {
					return false;
				}
				if (event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event)) {
					return true;
				}
			}
			return false;
		},
		audio: "ext:虚界/audio:2",
		chooseButton: {
			dialog(event, player) {
				const list = get
					.inpileVCardList(info => {
						return event.respondTo;
					})
					.filter(card => event.filterCard(get.autoViewAs({ name: card[2], nature: card[3] }, "unsure"), player, event));
				const dialog = ui.create.dialog("死守");
				dialog.add([
					[
						["h", "手牌区"],
						["e", "装备区"],
						["j", "判定区"],
					],
					"tdnodes",
				]);
				dialog.add([list, "vcard"]);
				return dialog;
			},
			filter(button, player) {
				if (ui.selected.buttons.length && typeof button.link == typeof ui.selected.buttons[0].link) {
					return false;
				}
				const event = get.event().getParent();
				if (typeof button.link == "string") {
					let cards = player.getCards(button.link);
					if (!cards.length) return false;
				}
				if (ui.selected.buttons.length == 1) {
					let ub = ui.selected.buttons[0].link;
					let name = null,
						nature = null,
						cards = [];
					if (typeof ub == "string") {
						name = button.link[2];
						nature = button.link[3];
						cards = player.getCards(ub);
					} else {
						name = ub[2];
						nature = ub[3];
						cards = player.getCards(button.link);
					}
					return event.filterCard(get.autoViewAs({ name, nature, cards }), player, event);
				}
				return true;
			},
			check(button) {
				if (_status.event.getParent().type != "phase") {
					return 1;
				}
				var player = _status.event.player;
				if (["wugu", "zhulu_card", "yiyi", "lulitongxin", "lianjunshengyan", "diaohulishan"].includes(button.link[2])) {
					return 0;
				}
				return (
					player.getUseValue({
						name: button.link[2],
						nature: button.link[3],
					}) - 3
				);
			},
			select: 2,
			backup(links, player) {
				if (typeof links[0] == "string") {
					links.reverse();
				}
				return {
					audio: "xu_sishou",
					link: links[1],
					filterCard(card, player) {
						return get.position(card) == lib.skill.xu_sishou_backup.link;
					},
					selectCard: -1,
					filterOk() {
						return ui.selected.cards.length >= 1 && ui.selected.cards.length == get.player().countCards(get.position(ui.selected.cards[0]));
					},
					position: "hej",
					viewAs: { name: links[0][2], nature: links[0][3] },
				};
			},
			prompt(links, player) {
				let map = {
					h: "手牌区",
					e: "装备区",
					j: "判定区",
				};
				return "将" + map[lib.skill.xu_sishou_backup.link] + "所有牌当作" + (get.translation(links[0][3]) || "") + "【" + get.translation(links[0][2]) + "】使用或打出";
			},
		},
		hiddenCard(player, name) {
			return lib.inpile.includes(name) && player.countCards("hej") > 0;
		},
		ai: {
			respondSha: true,
			respondShan: true,
			skillTagFilter(player) {
				if (!player.countCards("hej")) {
					return false;
				}
			},
			order: 5,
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
	xu_juxiang: {
		//由鬼神易所写
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		audio: "ext:虚界/audio:2",
		frequent: true,
		filter(event, player) {
			if (player.countCards("h")) {
				return false;
			}
			const evt = event.getl(player);
			return evt && evt.player == player && evt.hs && evt.hs.length > 0;
		},
		async content(event, trigger, player) {
			let card = trigger
				.getl(player)
				.hs.filter(card => {
					if (get.position(card) != "d" && !player.hasCard(c => card == c, "e")) return false;
					let vcard = get.autoViewAs({ name: "shandian" }, [card]);
					return player.hasUseTarget(vcard);
				})
				.randomGet();
			if (card) {
				const chooseEvent = await player.chooseUseTarget({ name: "shandian" }, [card], true);
				if (player.hasCard(cardx => cardx.cards.length && cardx.cards[0] == card, "j")) {
					let judgeCard = player.getCards("j").find(cardx => cardx.cards.length && cardx.cards[0] == card);
					const JudgeCardEvent = await player.executeDelayCardEffect(judgeCard).setContent([
						async (event, trigger, player) => {
							const cardName = event.card.name,
								cardInfo = lib.card[cardName],
								VJudge = event.card[event.card.cardSymbol];
							if (cardInfo.noEffect || !player.getCards("j").includes(event.card)) {
								event.redo();
							} else {
								if (event.card) {
									await player.lose(event.card, "visible", ui.ordering);
								}
								player.$phaseJudge(event.card);
								event.cancelled = false;
								player.popup(cardName, "thunder");
								if (!cardInfo.effect) {
									await game.delay();
									event.redo();
								} else if (!cardInfo.judge) {
									await game.delay();
									event.nojudge = true;
								} else {
									event.nojudge = false;
								}
							}
						},
						async (event, trigger, player) => {
							if (!event.cancelled && !event.nojudge) {
								event.result = await player.judge(event.card).set("type", "phase").forResult();
							}
						},
						async (event, trigger, player) => {
							const name = event.card.name;
							if (event.excluded) {
								delete event.excluded;
							} else if (event.cancelled && !event.direct) {
								if (lib.card[name].cancel) {
									const next = game.createEvent(name + "Cancel");
									next.setContent(lib.card[name].cancel);
									next.card = event.card;
									next.cards = event.card.cards ?? [];
									next.player = player;
									await next;
								}
							} else {
								const next = game.createEvent(name);
								next.setContent(lib.card[name].effect);
								next._result = event.result;
								next.card = event.card;
								next.cards = event.card.cards ?? [];
								next.player = player;
								await next;
							}
							ui.clear();
						},
					]);
					if (!player.hasHistory("damage", evt => evt.getParent(3) == event)) {
						await player.draw();
					}
				}
			} else {
				player.chat("这些牌里没有可以当【闪电】对你使用的牌！");
			}
		},
		ai: {
			threaten: 0.8,
			effect: {
				player_use(card, player, target) {
					if (player.countCards("h") === 1) {
						return [1, 0.8];
					}
				},
				target(card, player, target) {
					if (get.tag(card, "loseCard") && target.countCards("h") === 1) {
						return 0.5;
					}
				},
			},
			noh: true,
			freeSha: true,
			freeShan: true,
			skillTagFilter(player, tag) {
				if (player.countCards("h") !== 1) {
					return false;
				}
			},
		},
	},
	xu_chizun: {
		enable: "phaseUse",
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return (game.hasPlayer(current => current.hasSkill("jiu")) || game.hasPlayer(current => current.hasUseTarget({ name: "jiu", isCard: true }, true, false))) && player.countCards("he");
		},
		usable: 1,
		ai: {
			order: 10,
			result: {
				player: 1,
			},
		},
		chooseButton: {
			dialog(event, player) {
				const dialog = ui.create.dialog("持樽：你可以选择一项", "forcebutton", "hidden");
				dialog.add([
					[
						["use", "令一名角色视为使用一张无次数限制的【酒】"],
						["lose", "解除一名角色【酒】的状态并摸两张牌"],
					],
					"textbutton",
				]);
				return dialog;
			},
			filter(button) {
				const player = get.player();
				if (button.link == "lose") {
					if (!game.hasPlayer(current => current.hasSkill("jiu"))) {
						return false;
					}
				}
				if (button.link == "use") {
					if (!game.hasPlayer(current => current.hasUseTarget({ name: "jiu", isCard: true }, true, true))) {
						return false;
					}
				}
				return true;
			},
			check(button) {
				const player = get.player();
				if (button.link == "use") {
					return game.filterPlayer().map(current => {
						if (!current.hasSkill("jiu") && get.attitude(player, current) <= 0) return 8;
					});
				}
				if (button.link == "lose") {
					return game.filterPlayer().map(current => {
						if (current.hasSkill("jiu") && get.attitude(player, current) > 0) return 9;
					});
				}
				return 5.5;
			},
			backup(links) {
				const next = get.copy(lib.skill["xu_chizun_" + links[0]]);
				next.filterCard = function () {
					return true;
				};
				next.selectCard = 1;
				return next;
			},
			prompt(links) {
				return `〖持樽〗：弃置一张牌并${links[0] === "use" ? "令一名角色视为使用一张无次数限制的【酒】" : "解除一名角色【酒】的状态并摸两张牌"}`;
			},
		},
		subSkill: {
			backup: {},
			use: {
				audio: "xu_chizun",
				async content(event, trigger, player) {
					const result = await player
						.chooseTarget("令一名角色视为使用一张无次数限制的【酒】", true, function (card, player, target) {
							return target.hasUseTarget({ name: "jiu", isCard: true }, true, true);
						})
						.set("ai", target => {
							const player = get.player();
							return get.attitude(player, target) > 0;
						})
						.forResult();
					if (result?.bool) {
						await result.targets[0].useCard({ name: "jiu", isCard: true }, result.targets[0], false);
					}
				},
				ai: {
					order: 9,
					result: {
						player: 1,
					},
				},
			},
			lose: {
				audio: "xu_chizun",
				async content(event, trigger, player) {
					const result = await player
						.chooseTarget("解除一名角色【酒】的状态并摸两张牌", true, function (card, player, target) {
							return target.hasSkill("jiu");
						})
						.set("ai", target => {
							const player = get.player();
							return get.attitude(player, target) > 0;
						})
						.forResult();
					if (result?.bool) {
						await result.targets[0].removeSkill("jiu");
						await player.draw(2);
					}
				},
				ai: {
					order: 9,
					result: {
						player: 1,
					},
				},
			},
		},
	},
	xu_shuaibei: {
		trigger: {
			global: "removeJiu",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return event.player == player || player.inRange(event.player);
		},
		async content(event, trigger, player) {
			await trigger.player.link(true);
			await trigger.player.chooseUseTarget({ name: "sha", isCard: true }, false);
		},
		_priority: -1,
		ai: {
			threaten: 1.3,
		},
	},
	xu_zuyu: {
		enable: "phaseUse",
		usable: 1,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return game.hasPlayer(target => lib.skill.dcanliao.filterTarget(null, player, target));
		},
		filterTarget(card, player, target) {
			return target.countCards("he");
		},
		prompt: "请重铸一名角色的一张牌",
		async content(event, trigger, player) {
			const result = await player
				.discardPlayerCard("请选择重铸其中一张牌", event.target, "he", true)
				.set("filterButton", function (button) {
					var card = button.link,
						owner = get.owner(card);
					return !owner || owner.canRecast(card, _status.event.player);
				})
				.set("ai", function (card) {
					if (get.attitude(_status.event.player, _status.event.getParent().target) >= 0) {
						return -get.buttonValue(card);
					}
					return get.buttonValue(card);
				})
				.forResult();
			if (result?.links) {
				await player.draw();
				const card = result.links[0];
				if (!event.target.canUse(card, player) || get.type(card) == "delay") {
					await player.draw();
				} else {
					const cardx = new lib.element.VCard({ name: card.name, nature: card.nature, isCard: true });
					await event.target.useCard(cardx, player);
					delete player.getStat("skill")[event.name];
				}
			}
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
	},
	xu_yangji: {
		trigger: {
			target: "useCardToTarget",
		},
		forced: true,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			for (const phase of lib.phaseName) {
				const evtx = event.getParent(phase);
				if (evtx?.name === phase) {
					var num1 = player
						.getHistory("gain", evt => evt.getParent(phase)?.name === phase && evt.getParent()?.name == "draw")
						.reduce((num, evt) => {
							return num + evt?.cards?.length;
						}, 0);
				}
			}
			return num1 > 0 && get.tag(event?.card, "damage") > 0.5;
		},
		async content(event, trigger, player) {
			for (const phase of lib.phaseName) {
				const evtx = event.getParent(phase);
				if (evtx?.name === phase) {
					var num1 = player
						.getHistory("gain", evt => evt.getParent(phase)?.name === phase && evt.getParent()?.name == "draw")
						.reduce((num, evt) => {
							return num + evt?.cards?.length;
						}, 0);
				}
			}
			trigger.getParent().effectCount += num1;
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_fanzhe: {
		trigger: {
			player: ["phaseJudgeEnd", "phaseDrawEnd", "phaseUseEnd", "phaseDiscardEnd"],
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let cardsLost = [];
			game.getGlobalHistory("cardMove", evt => {
				if (evt.name != "cardsDiscard" && (evt.name != "lose" || evt.position != ui.discardPile)) {
					return false;
				}
				if (evt.getParent(event.name) !== event) {
					return false;
				}
				cardsLost.addArray(evt.cards);
			});
			cardsLost = cardsLost.filterInD("d");
			const cardsx = cardsLost.filter(i => player.hasUseTarget(i, true, true));
			return cardsx.length;
		},
		async content(event, trigger, player) {
			await player.addTempSkill(event.name + "_effect");
		},
		ai: {
			order: 9,
			result: {
				player: 1,
			},
		},
		subSkill: {
			effect: {
				trigger: {
					player: ["phaseZhunbeiBefore", "phaseJudgeBefore", "phaseDrawBefore", "phaseUseBefore", "phaseDiscardBefore", "phaseJieshuBefore"],
				},
				charlotte: true,
				direct: true,
				async content(event, trigger, player) {
					let cardsLost = [];
					const mainPhase = ["phaseZhunbei", "phaseJudge", "phaseDraw", "phaseUse", "phaseDiscard", "phaseJieshu"];
					if (mainPhase.includes(trigger.name)) {
						let phasex = mainPhase.indexOf(trigger.name) - 1;
						if (mainPhase.indexOf(trigger.name) == 0) phasex = mainPhase[mainPhase.indexOf(trigger.name).length - 1];
						for (const phase of lib.phaseName) {
							game.getGlobalHistory("cardMove", evt => {
								if (evt.name != "cardsDiscard" && (evt.name != "lose" || evt.position != ui.discardPile)) {
									return false;
								}
								if (evt.getParent(phase).name !== mainPhase[phasex]) {
									return false;
								}
								cardsLost.addArray(evt.cards);
							});
						}
					}
					cardsLost = cardsLost.filterInD("d");
					const cardsx = cardsLost.filter(i => player.hasUseTarget(i, true, true));
					if (cardsx.length) {
						trigger.cancel();
						game.log(player, "将", trigger.name, "改为视为使用", cardsx, "中的一张牌");
						const result = await player
							.chooseButton(["〖返折〗", "视为使用以下一张牌", [cardsx, "vcard"]], true, function (card, player, target) {
								return player.hasUseTarget(card, true, true);
							})
							.set("ai", button => {
								const player = get.player();
								return player.getUseValue(button.link);
							})
							.forResult();
						if (result?.links) {
							await player.chooseUseTarget({ name: result.links[0].name, nature: result.links[0].nature, isCard: true });
						}
						player.removeSkill(event.name);
					}
				},
			},
		},
	},
	xu_zhuichen: {
		trigger: {
			source: "damageSource",
			player: "damageEnd",
		},
		audio: "ext:虚界/audio:2",
		getIndex(event, player, triggername) {
			return event.num;
		},
		filter(event, player, name) {
			if (name == "damageEnd") return lib.config.extension_虚界_xu_wenyang == "false" && event.num > 0;
			return event.num > 0;
		},
		check(event, player) {
			return get.attitude(player, event.source) <= 0;
		},
		forced: true,
		async content(event, trigger, player) {
			const card = get.cards(1);
			await player.showCards(card);
			await game.cardsDiscard(card);
			game.log(card, "被", player, "置于弃牌堆");
			for (const phase of lib.phaseName) {
				const evtx = event.getParent(phase);
				if (evtx?.name === phase) {
					let num = player.getHistory("useSkill", evt => evt?.skill === "xu_zhuichen" && evt.event.getParent(phase) === evtx).length;
					if (num > 1) {
						await player.addTempSkill(event.name + "_effect", phase + "End");
					}
				}
			}
		},
		subSkill: {
			effect: {
				charlotte: true,
				onremove(player) {
					player.draw(2);
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_ruike: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "useCard",
		},
		filter(event, player) {
			if (!(get.tag(event?.card, "damage") > 0.5) || !event.targets?.length) return false;
			const myHand = player.countCards("h");
			const canDiscard = event.targets.some(t => t.countDiscardableCards(player, "he") > 0);
			const canGain =
				event.targets.some(t => t.countCards("h") > myHand) &&
				event.targets.some(t => t.countGainableCards(player, "he") > 0);
			const canExtra = event.targets.some(t => t.countCards("h") < myHand);
			return canDiscard || canGain || canExtra;
		},
		async cost(event, trigger, player) {
			const list = [];
			const myHand = player.countCards("h");
			if (trigger.targets.some(t => t.countDiscardableCards(player, "he") > 0)) {
				list.push("弃牌");
			}
			if (
				trigger.targets.some(t => t.countCards("h") > myHand) &&
				trigger.targets.some(t => t.countGainableCards(player, "he") > 0)
			) {
				list.push("拿牌");
			}
			if (trigger.targets.some(t => t.countCards("h") < myHand)) {
				list.push("用牌");
			}
			if (!list.length) return;
			const resultx = await player
				.chooseControl(list, "cancel2")
				.set("prompt", "〖锐克〗：请选择一项")
				.set("choiceList", [
					"弃牌：弃置任意名目标各一张牌",
					"拿牌：获得任意名目标各一张牌",
					"用牌：令此牌额外结算一次",
				].filter(line => list.some(opt => line.startsWith(opt))))
				.set("targets", trigger.targets)
				.set("useCard", trigger.card)
				.set("ai", () => {
					const evt = get.event();
					const me = evt.player;
					const controls = evt.controls;
					const targets = evt.targets || [];
					const card = evt.useCard;
					const scores = { cancel2: 0 };
					if (controls.includes("拿牌")) {
						scores["拿牌"] = targets
							.filter(t => t.countGainableCards(me, "he") > 0)
							.reduce((sum, t) => sum + Math.max(0, get.effect(t, { name: "shunshou" }, me, me)), 0);
					}
					if (controls.includes("弃牌")) {
						scores["弃牌"] = targets
							.filter(t => t.countDiscardableCards(me, "he") > 0)
							.reduce((sum, t) => sum + Math.max(0, get.effect(t, { name: "guohe_copy2" }, me, me)), 0);
					}
					if (controls.includes("用牌")) {
						scores["用牌"] = targets.reduce((sum, t) => sum + get.effect(t, card, me, me), 0);
					}
					let best = "cancel2";
					let bestVal = 0;
					for (const opt of controls) {
						if (opt === "cancel2") continue;
						if ((scores[opt] || 0) > bestVal) {
							bestVal = scores[opt];
							best = opt;
						}
					}
					return best;
				})
				.forResult();
			const control = resultx.control;
			if (!control || control === "cancel2") return;
			if (control === "用牌") {
				event.result = {
					bool: true,
					targets: [],
					cost_data: control,
				};
				return;
			}
			const prompt = control === "弃牌" ? "锐克：选择要弃置牌的目标" : "锐克：选择要获得牌的目标";
			const result = await player
				.chooseTarget(prompt, [1, trigger.targets.length], (card, player, target) => {
					const evt = get.event();
					if (!evt.targets.includes(target)) return false;
					return evt.control === "拿牌"
						? target.countGainableCards(player, "he") > 0
						: target.countDiscardableCards(player, "he") > 0;
				})
				.set("ai", target => {
					const evt = get.event();
					const me = evt.player;
					return evt.control === "拿牌"
						? get.effect(target, { name: "shunshou" }, me, me)
						: get.effect(target, { name: "guohe_copy2" }, me, me);
				})
				.set("control", control)
				.set("targets", trigger.targets)
				.forResult();
			if (result?.bool && result.targets?.length) {
				event.result = {
					bool: true,
					targets: result.targets,
					cost_data: control,
				};
			}
		},
		async content(event, trigger, player) {
			const { targets, cost_data: control } = event;
			if (control === "弃牌") {
				for (const target of targets) {
					if (target.isIn() && target.countDiscardableCards(player, "he") > 0) {
						await player.discardPlayerCard(target, "he", true);
					}
				}
			} else if (control === "拿牌") {
				for (const target of targets) {
					if (target.isIn() && target.countGainableCards(player, "he") > 0) {
						await player.gainPlayerCard(target, "he", true);
					}
				}
			} else if (control === "用牌") {
				trigger.effectCount++;
				game.log(player, trigger.card, "因", "#g〖锐克〗", "额外结算一次");
			}
		},
		ai: {
			threaten: 1.4,
		},
	},
	xu_xingzhou: {
		trigger: {
			player: "phaseBegin",
		},
		frequent: true,
		check: () => true,
		audio: "ext:虚界/audio:4",
		async content(event, trigger, player) {
			let list = trigger.phaseList.unique();
			let phase = list.splice(list.indexOf("phaseUse"), 1)[0];
			trigger.phaseList.unshift(phase);
			player.addTempSkill(event.name + "_effect");
		},
		ai: {
			order: 114514,
			result: {
				player: 1,
			},
		},
		subSkill: {
			effect: {
				trigger: {
					player: "phaseUseEnd",
				},
				filter(event, player) {
					return !lib.skill.xu_sheyan.findSkill(event);
				},
				direct: true,
				charlotte: true,
				async content(event, trigger, player) {
					let numx = 0;
					for (const phase of lib.phaseName) {
						const evtx = event.getParent(phase);
						if (evtx?.name === phase) {
							let num = player.getHistory("sourceDamage", evt => evt.getParent(phase)?.name == phase).reduce((sum, evt) => sum + evt.num, 0);
							numx = num;
						}
					}
					if (numx > 0) {
						player.markAuto("xu_xingzhou", numx);
						player.addTempSkill("xu_xingzhou_phase");
						if (lib.config.extension_虚界_xu_wangping != "false") player.removeSkill(event.name);
					}
				},
			},
			phase: {
				trigger: {
					player: "phaseChange",
				},
				audio: "xu_xingzhou",
				phasename: ["phaseJudge", "phaseUse", "phaseDiscard"],
				phasexname: ["phaseZhunbei", "phaseJieshu"],
				onremove(player) {
					delete player.storage.xu_xingzhou_phase;
					delete player.storage.xu_xingzhou;
				},
				forced: true,
				locked: false,
				charlotte: true,
				filter(event, player) {
					if (lib.config.extension_虚界_xu_wangping == "false") {
						if (player.getStorage("xu_xingzhou") <= player.countMark("xu_xingzhou_phase") && player.getStorage("xu_xingzhou") <= player.countMark("xu_xingzhou_phasex")) return false;
					} else if (player.getStorage("xu_xingzhou") <= player.countMark("xu_xingzhou_phase")) return false;
					const phasename = get.info("xu_xingzhou_phase").phasename,
						phasexname = get.info("xu_xingzhou_phase").phasexname;
					if (lib.config.extension_虚界_xu_wangping == "false") return phasename.some(key => event.phaseList[event.num].indexOf(key) != -1) || phasexname.some(key => event.phaseList[event.num].indexOf(key) != -1);
					return phasename.some(key => event.phaseList[event.num].indexOf(key) != -1);
				},
				async content(event, trigger, player) {
					const phasexname = get.info("xu_xingzhou_phase").phasexname;
					if (lib.config.extension_虚界_xu_wangping == "false" && phasexname.some(key => trigger.phaseList[trigger.num].indexOf(key) != -1)) {
						trigger.phaseList[trigger.num] = `phaseUse|${event.name}`;
						await player.addMark(event.name + "x", 1, false);
					} else {
						trigger.phaseList[trigger.num] = `phaseDraw|${event.name}`;
						await player.addMark(event.name, 1, false);
					}
					player.when(["phaseEnd", "phaseBefore"]).then(() => {
						player.clearMark("xu_xingzhou_phase", false);
						player.clearMark("xu_xingzhou_phasex", false);
						player.update();
					});
				},
			},
		},
	},
	xu_yanghui: {
		trigger: {
			global: "roundStart",
		},
		audio: "ext:虚界/audio:2",
		onremove(player) {
			delete player.storage.xu_yanghui_chosen;
		},
		filter(event, player) {
			const chosen = player.storage.xu_yanghui_chosen || [];
			return game.hasPlayer(current => current != player && !chosen.includes(current));
		},
		async cost(event, trigger, player) {
			const chosen = player.storage.xu_yanghui_chosen || [];
			event.result = await player
				.chooseTarget(get.prompt2(event.skill))
				.set("chosen", chosen)
				.set("filterTarget", (card, player, target) => {
					if (target == player) return false;
					return !get.event().chosen.includes(target);
				})
				.set("ai", target => {
					const p = get.player();
					return -get.attitude(p, target) + 1;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (!Array.isArray(player.storage.xu_yanghui_chosen)) {
				player.storage.xu_yanghui_chosen = [];
			}
			player.storage.xu_yanghui_chosen.add(target);
			player.syncStorage("xu_yanghui_chosen");
			target.markAuto("xu_yanghui_debuff", player);
			await target.addSkill("xu_yanghui_debuff");
		},
		group: "xu_yanghui_dying",
		subSkill: {
			dying: {
				audio: "ext:虚界/audio:2",
				trigger: {
					player: "dying",
				},
				filter(event, player) {
					if (lib.config.extension_虚界_xu_shen_zhonghui != "false") return false;
					return game.hasPlayer(
						target => target != player && target.hasSkill("xu_yanghui_debuff") && target.getStorage("xu_yanghui_debuff").includes(player)
					);
				},
				forced: true,
				locked: false,
				charlotte: true,
				async content(event, trigger, player) {
					const targets = game
						.filterPlayer(
							target => target != player && target.hasSkill("xu_yanghui_debuff") && target.getStorage("xu_yanghui_debuff").includes(player)
						)
						.sortBySeat();
					for (const target of targets) {
						if (target.isDead()) continue;
						const taos = target.getCards("h", card => card.name == "tao" && target.canUse(card, player, false));
						const spades = target.getCards("h", card => get.suit(card) == "spade");
						let usedTao = false;
						if (taos.length) {
							const res = await target
								.chooseCard("h", (card, p) => card.name == "tao" && p.canUse(card, get.event().zhonghui, false))
								.set("zhonghui", player)
								.set("spadeCount", spades.length)
								.set("prompt", `养晦：是否对${get.translation(player)}使用一张【桃】？`)
								.set("prompt2", spades.length ? `若不使用，你手牌中所有♠牌（共${spades.length}张）将转化为【毒】` : "若不使用，直接从〖养晦〗中移除")
								.set("ai", card => {
									const ev = get.event();
									const att = get.attitude(get.player(), ev.zhonghui);
									if (att > 0) return 8;
									return ev.spadeCount >= 3 ? 6 : 0;
								})
								.forResult();
							if (res.bool && res.cards?.length) {
								usedTao = true;
								await target.useCard(res.cards[0], player);
							}
						}
						if (!usedTao && target.isAlive()) {
							const curSpades = target.getCards("h", card => get.suit(card) == "spade");
							for (const card of curSpades) {
								game.log(target, "手牌中的", card, "被", player, "转化为【毒】");
								card.init([card.suit, card.number, "du", card.nature]);
							}
						}
						target.unmarkAuto("xu_yanghui_debuff", player);
						if (!target.getStorage("xu_yanghui_debuff").length) {
							await target.removeSkill("xu_yanghui_debuff");
						}
					}
				},
			},
			debuff: {
				mark: true,
				marktext: "晦",
				onremove: true,
				charlotte: true,
				intro: {
					markcount: () => undefined,
					content: "手牌上限-1且仅可于濒死时使用【桃】",
				},
				mod: {
					cardEnabled(card, player) {
						if (card.name == "tao" && !player.isDying()) {
							return false;
						}
					},
					cardSavable(card, player) {
						if (card.name == "tao" && !player.isDying()) {
							return false;
						}
					},
					maxHandcard: (player, num) => num - 1,
				},
			},
		},
		ai: {
			order: 8,
			result: {
				target: -1,
			},
		},
	},
	xu_tongyi: {
		trigger: {
			global: "useCardEnd",
		},
		audio: "ext:虚界/audio:2",
		marktext: "疫",
		onremove(player) {
			player.unmarkAuto("xu_tongyi", player.getStorage("xu_tongyi"));
		},
		intro: {
			markcount(storage) {
				return Array.isArray(storage) ? storage.filter(c => get.position(c, true) === "s").length : 0;
			},
			mark(dialog, storage, player) {
				const cards = player.getStorage("xu_tongyi").filter(c => get.position(c, true) === "s");
				if (player.isUnderControl(true)) {
					dialog.addAuto(cards);
				} else {
					return "共有" + get.cnNumber(cards.length) + "张移除牌";
				}
			},
		},
		filter(event, player) {
			const num = get.number(event.card);
			if (typeof num !== "number" || num <= 0) return false;
			const hasTarget = game.hasPlayer(target => target.getSeatNum() == num && target.hasSkill("xu_yanghui_debuff"));
			if (!hasTarget) return false;
			return Array.from(ui.discardPile.childNodes).some(card => get.number(card) == num);
		},
		frequent: true,
		async content(event, trigger, player) {
			const num = get.number(trigger.card);
			const cards = Array.from(ui.discardPile.childNodes).filter(card => get.number(card) == num);
			if (!cards.length) return;
			player.markAuto("xu_tongyi", cards);
			await game.cardsGotoSpecial(cards);
			game.log(player, "将", cards, "从弃牌堆中移除");
			if (lib.config.extension_虚界_xu_shen_zhonghui == "false") {
				const target = game.findPlayer(t => t.getSeatNum() == num && t.hasSkill("xu_yanghui_debuff"));
				if (target && target.isAlive()) {
					await target.loseHp();
				}
			}
		},
		ai: {
			order: 9,
			result: {
				player: 1,
			},
		},
	},
	xu_sisan: {
		sunbenSkill: true,
		enable: "phaseUse",
		audio: "ext:虚界/audio:2",
		skillAnimation: true,
		animationColor: "soil",
		onremove(player) {
			delete player.storage.xu_sisan_cards;
			player.removeSkill("xu_sisan_sunben");
		},
		getRemovedCards(player) {
			return player.getStorage("xu_tongyi").filter(card => get.position(card, true) === "s");
		},
		filter(event, player) {
			if (player.hasSkill("xu_sisan_sunben")) return false;
			return get.info("xu_sisan").getRemovedCards(player).length > 0;
		},
		async content(event, trigger, player) {
			const removedCards = get.info("xu_sisan").getRemovedCards(player);
			if (!removedCards.length) return;
			if (!Array.isArray(player.storage.xu_sisan_cards)) {
				player.storage.xu_sisan_cards = [];
			}
			player.storage.xu_sisan_cards.addArray(removedCards);
			player.syncStorage("xu_sisan_cards");
			player.unmarkAuto("xu_tongyi", player.getStorage("xu_tongyi"));
			player.$throw(removedCards);
			await game.cardsGotoPile(removedCards, () => {
				return ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length - 1)];
			});
			game.log(removedCards, "被", player, "洗回牌堆");
			await player.addSkill("xu_sisan_sunben");
		},
		ai: {
			order: 8.8,
			result: {
				player: 1,
			},
		},
		group: "xu_sisan_gain",
		subSkill: {
			gain: {
				trigger: {
					global: ["gainAfter", "loseAsyncAfter"],
				},
				audio: "ext:虚界/audio:2",
				forced: true,
				locked: false,
				getIndex(event, player) {
					const tracked = player.storage.xu_sisan_cards;
					if (!Array.isArray(tracked) || !tracked.length) return [];
					if (event.name === "gain") {
						const gained = event.cards || [];
						return event.player && gained.some(c => tracked.includes(c)) ? [event.player] : [];
					}
					if (!event.getg) return [];
					return game
						.filterPlayer(current => {
							const gained = event.getg(current) || [];
							return gained.some(c => tracked.includes(c));
						})
						.sortBySeat();
				},
				filter(event, player, name, target) {
					return Boolean(target && target.isAlive());
				},
				async content(event, trigger, player) {
					const target = event.indexedData;
					if (!target || target.isDead()) return;
					if (target == player) {
						await player.draw();
					} else if (target.countDiscardableCards(target, "he") > 0) {
						await target.chooseToDiscard(true, "he");
					}
				},
			},
			sunben: {
				charlotte: true,
				trigger: {
					player: "dying",
				},
				forced: true,
				silent: true,
				popup: false,
				lastDo: true,
				async content(event, trigger, player) {
					player.removeSkill(event.name);
					game.log(player, "恢复了技能", "#g〖肆散〗");
				},
			},
		},
	},
	xu_bingrui: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		onremove: true,
		intro: {
			content(storage) {
				const list = Array.isArray(storage) ? storage : storage ? [storage] : [];
				return "已记录牌名：" + (list.length ? list.map(n => `【${get.translation(n)}】`).join("、") : "无");
			},
		},
		filter(event, player) {
			if (!player.hasSkill("xu_minyan")) return false;
			for (let i of lib.inpile) {
				let num = player.storage.xu_minyan ? 2 : 1;
				var type = get.type(i);
				if ((type == "basic" || type == "trick") && get.cardNameLength(i) == num && event.filterCard(get.autoViewAs({ name: i }, "unsure"), player, event) && (!player.getStorage("xu_bingrui") || !player.getStorage("xu_bingrui").includes(i))) {
					return true;
				}
			}
			return false;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get
					.inpileVCardList(info => {
						let num = player.storage.xu_minyan ? 2 : 1;
						if (!["basic", "trick"].includes(get.type(info[2]))) return false;
						if (player.getStorage("xu_bingrui").includes(info[2])) return false;
						return get.cardNameLength(info[2]) == num;
					})
					.filter(card => event.filterCard(get.autoViewAs({ name: card[2], nature: card[3] }, "unsure"), player, event));
				return ui.create.dialog("秉锐", [list, "vcard"]);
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
					audio: "xu_bingrui",
					check(card) {
						return 10 - get.value(card);
					},
					filterCard: () => false,
					selectCard: -1,
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						suit: "none",
						number: null,
						isCard: true,
					},
					async precontent(event, trigger, player) {
						player.changeZhuanhuanji("xu_minyan");
						player.markAuto("xu_bingrui", event.result.card.name);
						player.addTempSkill("xu_bingrui_buff");
					},
				};
			},
		},
		subSkill: {
			buff: {
				trigger: {
					source: "damageSource",
				},
				silent: true,
				charlotte: true,
				filter(event, player) {
					return event.getParent("xu_bingrui_backup");
				},
				async content(event, trigger, player) {
					if (player.hasHistory("sourceDamage", evt => evt.getParent("xu_bingrui_backup"))) {
						const num = player.getHistory("sourceDamage").reduce((sum, evt) => sum + evt.num, 0);
						const num1 = Math.min(player.getStorage("xu_bingrui").length, num);
						const name = player.getStorage("xu_bingrui").randomGets(num1);
						if (name != undefined) {
							if (lib.config.extension_虚界_xu_lukang != "false") {
								player.unmarkAuto("xu_bingrui", name);
								const namex = get.translation(name).toString();
								game.log(player, "删去了", namex);
							} else {
								player.unmarkAuto("xu_bingrui", player.getStorage("xu_bingrui"));
								game.log(player, "重置了〖秉锐〗");
							}
						}
					}
				},
			},
		},
		ai: {
			order: 114514,
			result: {
				player: 1,
			},
		},
	},
	xu_minyan: {
		trigger: {
			target: "useCardToTarget",
		},
		audio: "ext:虚界/audio:2",
		mark: true,
		marktext: "☯",
		zhuanhuanji: true,
		intro: {
			content(storage, player) {
				return "当你成为牌的目标时，你可弃置一张" + (storage ? "同花色" : "同类别") + "牌来转移目标";
			},
		},
		filter(event, player) {
			const type = player.storage.xu_minyan ? get.suit(event.card) : get.type2(event.card);
			if (player.storage.xu_minyan) return player.countCards("he", i => get.suit(i, player) == type);
			return player.countCards("he", i => get.type2(i, player) == type);
		},
		async cost(event, trigger, player) {
			const type = player.storage.xu_minyan ? get.suit(trigger.card, trigger.player) : get.type2(trigger.card, trigger.player);
			const result1 = await player
				.chooseToDiscard("he", `〖敏言〗：你可弃置一张${get.translation(type)}牌并将${get.translation(trigger.card)}的目标转移给一名其他角色`)
				.set("type", type)
				.set("filterCard", (card, player) => {
					const { type } = get.event();
					if (player.storage.xu_minyan) {
						return get.suit(card, player) == type;
					} else {
						return get.type2(card, player) == type;
					}
				})
				.set("ai", card => {
					return 9 - get.value(card);
				})
				.forResult();
			if (result1?.bool) {
				event.result = await player
					.chooseTarget("敏言：将" + get.translation(trigger.card) + "转移给一名其他角色", (card, player, target) => {
						return target != player;
					})
					.set("otherEff", get.effect(player, { name: "guohe_copy2" }, player, player) - get.effect(player, trigger.card, trigger.player, player))
					.set("ai", target => {
						const trigger = get.event().getParent().getTrigger(),
							player = get.player(),
							otherEff = get.event().otherEff,
							eff = get.effect(target, trigger.card, trigger.player, player);
						return eff + otherEff;
					})
					.forResult();
			}
		},
		async content(event, trigger, player) {
			const evt = trigger.getParent();
			evt.triggeredTargets2.remove(player);
			evt.targets.remove(player);
			evt.targets.push(event.targets[0]);
			player.changeZhuanhuanji(event.name);
		},
		ai: {
			order: 114514,
			result: {
				player: 1,
			},
		},
	},
	xu_guwang: {
		//由鬼神易所写
		audio: "ext:虚界/audio:2",
		enable: ["chooseToUse"],
		complexCard: true,
		selectCard() {
			const player = get.player();
			if (ui.selected.cards.length && get.name(ui.selected.cards[0], player) != "ying") {
				return [-1, -2];
			} else {
				return 2;
			}
		},
		mod: {
			cardEnabled(card, player) {
				if (card?.storage?.xu_guwang) return;
				const cards = player.getCards("h");
				for (let cardx of card.cards || [card]) {
					const index = cards.indexOf(cardx);
					if (index < 0) continue;
					if (get.name(cardx, player) != "ying") {
						let mined = false,
							maxed = false,
							minIndex = index,
							maxIndex = index;
						while (true) {
							if (!maxed) maxIndex++;
							if (!mined) minIndex--;
							if (minIndex < 0 || maxIndex >= cards.length) {
								break;
							}
							if (!maxed && get.name(cards[maxIndex], player) == "ying") {
								maxed = true;
							}
							if (!mined && get.name(cards[minIndex], player) == "ying") {
								mined = true;
							}
							if (mined && maxed) {
								return false;
							}
						}
					}
				}
			},
			cardSavable(card, player) {
				if (card?.storage?.xu_guwang) return;
				const cards = player.getCards("h");
				for (let cardx of card.cards || [card]) {
					const index = cards.indexOf(cardx);
					if (index < 0) continue;
					if (get.name(cardx, player) != "ying") {
						let mined = false,
							maxed = false,
							minIndex = index,
							maxIndex = index;
						while (true) {
							if (!maxed) maxIndex++;
							if (!mined) minIndex--;
							if (minIndex < 0 || maxIndex >= cards.length) {
								break;
							}
							if (!maxed && get.name(cards[maxIndex], player) == "ying") {
								maxed = true;
							}
							if (!mined && get.name(cards[minIndex], player) == "ying") {
								mined = true;
							}
							if (mined && maxed) {
								return false;
							}
						}
					}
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
				return get.info("xu_guwang").mod.wuxieEnabled(card, null, target, current);
			},
		},
		filterCard(card, player, event) {
			const cards = player.getCards("h");
			event = event || _status.event;
			if (ui.selected.cards.length) {
				const ubc = ui.selected.cards[0];
				const index = cards.indexOf(ubc);
				if (get.name(ubc, player) == "ying") {
					if (get.name(card, player) != "ying") return false;
					return Math.abs(cards.indexOf(card) - index) == 1;
				} else {
					if (get.name(card, player) == "ying") return false;
					let maxIndex = index,
						minIndex = index,
						maxIndexed = false,
						minIndexed = false;
					while (true) {
						if (!maxIndexed) {
							if (get.name(cards[maxIndex + 1], player) == "ying") {
								maxIndexed = true;
							} else {
								maxIndex++;
							}
						}
						if (!minIndexed) {
							if (get.name(cards[minIndex - 1], player) == "ying") {
								minIndexed = true;
							} else {
								minIndex--;
							}
						}
						if (maxIndexed && minIndexed) {
							break;
						}
					}
					const index2 = cards.indexOf(card);
					return index2 <= maxIndex && index2 >= minIndex;
				}
			} else {
				const index = cards.indexOf(card);
				if (get.name(card, player) == "ying") {
					if (!event._backup.filterCard(get.autoViewAs({ name: "tao", storage: { xu_guwang: true } }, "unsure"), player, event)) return false;
					return (cards[index + 1] && get.name(cards[index + 1], player) == "ying") || (cards[index - 1] && get.name(cards[index - 1], player) == "ying");
				} else {
					if (!event._backup.filterCard(get.autoViewAs({ name: "shan", storage: { xu_guwang: true } }, "unsure"), player, event)) return false;
					let mined = false,
						maxed = false,
						minIndex = index,
						maxIndex = index;
					while (true) {
						if (!maxed) maxIndex++;
						if (!mined) minIndex--;
						if (minIndex < 0 || maxIndex >= cards.length) {
							break;
						}
						if (!maxed && get.name(cards[maxIndex], player) == "ying") {
							maxed = true;
						}
						if (!mined && get.name(cards[minIndex], player) == "ying") {
							mined = true;
						}
						if (mined && maxed) {
							return true;
						}
					}
					return false;
				}
			}
		},
		filter(event, player) {
			if (player.countCards("h", { name: "ying" }) < 2) return false;
			const names = ["shan", "tao"];
			for (let name of names) {
				if (event.filterCard(get.autoViewAs({ name, storage: { xu_guwang: true } }, "unsure"), player, event)) {
					return true;
				}
			}
			return false;
		},
		viewAs(cards, player) {
			if (cards.length) {
				if (get.name(cards[0]) == "ying") {
					return { name: "tao", storage: { xu_guwang: true } };
				} else {
					return { name: "shan", storage: { xu_guwang: true } };
				}
			} else return null;
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
			noSortCard: true,
		},
		group: "xu_guwang_gain",
		subSkill: {
			gain: {
				trigger: {
					player: "loseAfter",
					global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
				},
				audio: "xu_guwang",
				forced: true,
				filter(event, player) {
					return event?.getl(player)?.cards2?.length >= 2;
				},
				async content(event, trigger, player) {
					await player.gain(lib.card.ying.getYing(1), "gain2");
				},
			},
		},
	},
	xu_duwo: {
		init(player, skill) {
			player.addSkill(skill + "_use");
		},
		enable: ["chooseToUse"],
		audio: "ext:虚界/audio:2",
		complexCard: true,
		selectCard() {
			const player = get.player();
			if (ui.selected.cards.length && get.name(ui.selected.cards[0], player) != "du") {
				return [-1, -2];
			} else {
				return 2;
			}
		},
		mod: {
			cardEnabled(card, player) {
				if (card?.storage?.xu_duwo) return;
				const cards = player.getCards("h");
				for (let cardx of card.cards || [card]) {
					const index = cards.indexOf(cardx);
					if (index < 0) continue;
					if (get.name(cardx, player) != "du") {
						let mined = false,
							maxed = false,
							minIndex = index,
							maxIndex = index;
						while (true) {
							if (!maxed) maxIndex++;
							if (!mined) minIndex--;
							if (minIndex < 0 || maxIndex >= cards.length) {
								break;
							}
							if (!maxed && get.name(cards[maxIndex], player) == "du") {
								maxed = true;
							}
							if (!mined && get.name(cards[minIndex], player) == "du") {
								mined = true;
							}
							if (mined && maxed) {
								return false;
							}
						}
					}
				}
			},
			cardSavable(card, player) {
				if (card?.storage?.xu_duwo) return;
				const cards = player.getCards("h");
				for (let cardx of card.cards || [card]) {
					const index = cards.indexOf(cardx);
					if (index < 0) continue;
					if (get.name(cardx, player) != "du") {
						let mined = false,
							maxed = false,
							minIndex = index,
							maxIndex = index;
						while (true) {
							if (!maxed) maxIndex++;
							if (!mined) minIndex--;
							if (minIndex < 0 || maxIndex >= cards.length) {
								break;
							}
							if (!maxed && get.name(cards[maxIndex], player) == "du") {
								maxed = true;
							}
							if (!mined && get.name(cards[minIndex], player) == "du") {
								mined = true;
							}
							if (mined && maxed) {
								return false;
							}
						}
					}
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
				return get.info("xu_duwo").mod.wuxieEnabled(card, null, target, current);
			},
		},
		filterCard(card, player, event) {
			const cards = player.getCards("h");
			event = event || _status.event;
			if (ui.selected.cards.length) {
				const ubc = ui.selected.cards[0];
				const index = cards.indexOf(ubc);
				if (get.name(ubc, player) == "du") {
					if (get.name(card, player) != "du") return false;
					return Math.abs(cards.indexOf(card) - index) == 1;
				} else {
					if (get.name(card, player) == "du") return false;
					let maxIndex = index,
						minIndex = index,
						maxIndexed = false,
						minIndexed = false;
					while (true) {
						if (!maxIndexed) {
							if (get.name(cards[maxIndex + 1], player) == "du") {
								maxIndexed = true;
							} else {
								maxIndex++;
							}
						}
						if (!minIndexed) {
							if (get.name(cards[minIndex - 1], player) == "du") {
								minIndexed = true;
							} else {
								minIndex--;
							}
						}
						if (maxIndexed && minIndexed) {
							break;
						}
					}
					const index2 = cards.indexOf(card);
					return index2 <= maxIndex && index2 >= minIndex;
				}
			} else {
				const index = cards.indexOf(card);
				if (get.name(card, player) == "du") {
					if (!event._backup.filterCard(get.autoViewAs({ name: "jiu", storage: { xu_duwo: true } }, "unsure"), player, event)) return false;
					return (cards[index + 1] && get.name(cards[index + 1], player) == "du") || (cards[index - 1] && get.name(cards[index - 1], player) == "du");
				} else {
					if (!event._backup.filterCard(get.autoViewAs({ name: "sha", storage: { xu_duwo: true } }, "unsure"), player, event)) return false;
					let mined = false,
						maxed = false,
						minIndex = index,
						maxIndex = index;
					while (true) {
						if (!maxed) maxIndex++;
						if (!mined) minIndex--;
						if (minIndex < 0 || maxIndex >= cards.length) {
							break;
						}
						if (!maxed && get.name(cards[maxIndex], player) == "du") {
							maxed = true;
						}
						if (!mined && get.name(cards[minIndex], player) == "du") {
							mined = true;
						}
						if (mined && maxed) {
							return true;
						}
					}
					return false;
				}
			}
		},
		filter(event, player) {
			if (player.countCards("h", { name: "du" }) < 2) return false;
			const names = ["sha", "jiu"];
			for (let name of names) {
				if (event.filterCard(get.autoViewAs({ name, storage: { xu_duwo: true } }, "unsure"), player, event)) {
					return true;
				}
			}
			return false;
		},
		viewAs(cards, player) {
			if (cards.length) {
				if (get.name(cards[0]) == "du") {
					return { name: "jiu", storage: { xu_duwo: true } };
				} else {
					return { name: "sha", storage: { xu_duwo: true } };
				}
			} else return null;
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
			noSortCard: true,
		},
		group: "xu_duwo_gain",
		subSkill: {
			use: {
				trigger: {
					player: "useCard1",
				},
				silent: true,
				charlotte: true,
				filter(event, player) {
					return event?.card.name == "jiu" && event.getParent("xu_duwo");
				},
				async content(event, trigger, player) {
					trigger.baseDamage++;
					game.log(player, "令【", trigger.card, "】的数值+1");
				},
				_priority: 6.89,
			},
			gain: {
				trigger: {
					player: "gainAfter",
					global: "loseAsyncAfter",
				},
				audio: "xu_duwo",
				forced: true,
				filter(event, player) {
					return event.getg(player).length > 1;
				},
				async content(event, trigger, player) {
					const cardx = game.createCard("du", lib.suit.randomGet(), Math.ceil(Math.random() * 13));
					if (cardx) {
						await player.gain(cardx, "gain2");
					}
				},
			},
		},
	},
	xu_sifu: {
		usable: 1,
		enable: ["chooseToUse", "chooseToRespond"],
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			const list = [
				["feiyang", "飞扬"],
				["bahu", "跋扈"],
			];
			let skills = player.getSkills(null, false, false).filter(skill => {
				if (list.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
				const info = get.info(skill);
				return !info || !info.charlotte;
			});
			if (!skills.length) return false;
			if (event.type == "wuxie") {
				return false;
			}
			for (var i of lib.inpile) {
				if (get.type(i) != "basic") {
					continue;
				}
				var card = { name: i, isCard: true };
				if (event.filterCard(card, player, event)) {
					return true;
				}
				if (i == "sha") {
					for (var j of lib.inpile_nature) {
						card.nature = j;
						if (event.filterCard(card, player, event)) {
							return true;
						}
					}
				}
			}
			return false;
		},
		hiddenCard(player, name) {
			const list = [
				["feiyang", "飞扬"],
				["bahu", "跋扈"],
			];
			let skills = player.getSkills(null, false, false).filter(skill => {
				if (list.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
				const info = get.info(skill);
				return !info || !info.charlotte;
			});
			return get.type(name) == "basic" && player.countCards("he") && skills.length;
		},
		chooseButton: {
			dialog(event, player) {
				var list = [];
				for (var name of lib.inpile) {
					if (name == "sha") {
						if (event.filterCard(get.autoViewAs({ name }, "unsure"), player, event)) list.push(["基本", "", "sha"]);
						for (var nature of lib.inpile_nature) {
							if (event.filterCard(get.autoViewAs({ name, nature }, "unsure"), player, event)) list.push(["基本", "", "sha", nature]);
						}
					} else if (get.type(name) == "basic" && event.filterCard(get.autoViewAs({ name }, "unsure"), player, event)) list.push(["基本", "", name]);
				}
				return ui.create.dialog("伺复", [list, "vcard"], "hidden");
			},
			check(button) {
				var player = _status.event.player;
				var card = { name: button.link[2], nature: button.link[3] };
				if (
					_status.event.getParent().type != "phase" ||
					game.hasPlayer(function (current) {
						return player.canUse(card, current) && get.effect(current, card, player, player) > 0;
					})
				) {
					switch (button.link[2]) {
						case "tao":
						case "shan":
							return 5;
						case "jiu": {
							if (player.storage.yizan && player.countCards("hs", { type: "basic" }) > 2) {
								return 3;
							}
							return 0;
						}
						case "sha":
							if (button.link[3] == "fire") {
								return 2.95;
							} else if (button.link[3] == "thunder" || button.link[3] == "ice") {
								return 2.92;
							} else {
								return 2.9;
							}
					}
				}
				return 0;
			},
			backup(links, player) {
				return {
					filterCard: () => false,
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						isCard: true,
					},
					selectCard: -1,
					audio: "xu_sifu",
					async precontent(event, trigger, player) {
						const list = [
							["feiyang", "飞扬"],
							["bahu", "跋扈"],
						];
						let skills = player.getSkills(null, false, false).filter(skill => {
							if (list.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
							const info = get.info(skill);
							return !info || !info.charlotte;
						});
						const result = await player
							.chooseTarget("选择一名其他角色交给其一个技能", lib.filter.notMe, true, (card, player, target) => {
								for (let skill of _status.event.skills) {
									if (!target.hasSkill(skill)) return true;
								}
								return false;
							})
							.set("ai", function (target) {
								return get.attitude(get.player(), target);
							})
							.forResult();
						const list1 = [
							["feiyang", "飞扬"],
							["bahu", "跋扈"],
						];
						let skills1 = player.getSkills(null, false, false).filter(skill => {
							if (result.targets[0].hasSkill(skill)) return false;
							if (list1.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
							const info = get.info(skill);
							return !info || !info.charlotte;
						});
						if (result?.bool && skills1.length) {
							const resultx = await player
								.chooseControl(skills1)
								.set("prompt", "你对" + get.translation(result.targets[0]) + "发动了〖伺复〗")
								.set("prompt2", "请选择要交给其的技能")
								.set("ai", () => {
									let choices = _status.event.controls.slice();
									if (choices.includes("xu_guwang")) return "xu_guwang";
									else if (choices.includes("xu_duwo")) return "xu_duwo";
									return choices.randomGet();
								})
								.forResult();
							const control = resultx.control;
							if (control) {
								await player.removeSkills(control);
								await result.targets[0].addSkills(control);
							}
						}
					},
					prompt(links, player) {
						return "选择" + get.translation(links[0][3] || "") + "【" + get.translation(links[0][2]) + "】的目标";
					},
				};
			},
		},
		ai: {
			order() {
				var player = _status.event.player;
				var event = _status.event;
				if (event.filterCard({ name: "jiu" }, player, event) && get.effect(player, { name: "jiu" }) > 0) {
					return 3.3;
				}
				return 3.1;
			},
			skillTagFilter(player, tag, arg) {
				if (tag == "fireAttack") {
					return true;
				}
			},
			result: {
				player: 1,
			},
			respondSha: true,
			respondShan: true,
			fireAttack: true,
		},
		_priority: 0,
	},
	xu_xkangkai: {
		trigger: {
			global: "useCardToTargeted",
		},
		audio: "ext:虚界/audio:2",
		usable: 3,
		filter(event, player) {
			return (
				get.tag(event.card, "damage") > 0.5 &&
				event.target?.isIn() &&
				player.countCards("he") > 0 &&
				player.canUse({ name: "kaihua", isCard: true }, player)
			);
		},
		prompt2: event => `视为使用一张【树上开花】${event.target ? `（目标：${get.translation(event.target)}）` : ""}`,
		check(event, player) {
			return event.target == player || get.attitude(player, event.target) > 0;
		},
		async content(event, trigger, player) {
			const card = get.autoViewAs({ name: "kaihua", isCard: true });
			const useEvt = player.useCard(card, player);
			await useEvt;
			if (!trigger.target || trigger.target == player || !trigger.target.isIn()) return;

			const cardsx = [];
			const cardsy = [];
			player.getHistory("lose", evt => {
				if (evt.type == "discard" && evt.getlx !== false && evt.getParent("useCard") === useEvt) {
					for (const c of evt.cards) {
						if (get.position(c, true) === "d") cardsx.add(c);
					}
				}
			});
			player.getHistory("gain", evt => {
				if (evt.getParent("useCard") === useEvt) {
					for (const c of evt.cards) {
						if (player.getCards("h").includes(c)) cardsy.add(c);
					}
				}
			});
			if (!cardsx.length && !cardsy.length) return;

			const dialog = [`慷慨：是否令${get.translation(trigger.target)}获得其中至多两张牌？`];
			if (cardsx.length) dialog.push('<div class="text center">弃置的牌</div>', cardsx);
			if (cardsy.length) dialog.push('<div class="text center">获得的牌</div>', cardsy);

			const result = await player
				.chooseButton(dialog, [1, 2])
				.set("target", trigger.target)
				.set("ai", button => {
					const p = get.player();
					const t = get.event().target;
					if (get.attitude(p, t) <= 0) return 0;
					return t.getUseValue(button.link) + (get.type(button.link) == "equip" ? 2 : 0);
				})
				.forResult();

			if (result.bool && result.links?.length && trigger.target.isIn()) {
				const chosen = result.links.slice();
				await trigger.target.gain(chosen, "gain2");
				for (const equipCard of chosen.filter(c => get.type(c) == "equip")) {
					if (trigger.target.isIn() && trigger.target.getCards("h").includes(equipCard) && trigger.target.hasUseTarget(equipCard, null, true)) {
						await trigger.target.chooseUseTarget(equipCard, false);
					}
				}
			}
		},
		ai: {
			order: 8,
			result: {
				player: 1,
			},
		},
	},
	xu_xxunshen: {
		trigger: {
			player: "loseAfter",
			global: ["equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			const evt = event.getl?.(player);
			const lostCards = evt?.cards2 || [];
			if (!lostCards.some(card => get.type(card) == "equip")) return false;
			return game.hasPlayer(target => target.isDamaged());
		},
		frequent: true,
		async cost(event, trigger, player) {
			event.result = await player
				.chooseTarget(get.prompt(event.skill), "令一名角色回复一点体力（若选择自己，此技能本回合失效）", (card, player, target) => target.isDamaged())
				.set("ai", target => {
					const p = get.player();
					const eff = get.recoverEffect(target, p, p);
					return target == p && p.hp > 1 ? eff * 0.6 : eff;
				})
				.forResult();
		},
		async content(event, trigger, player) {
			const target = event.targets[0];
			if (!target || !target.isIn()) return;
			await target.recover();
			if (target == player) {
				player.tempBanSkill(event.name);
			}
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
		},
	},
};
