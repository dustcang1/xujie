import { lib, game, ui, get, ai, _status } from "../../../noname.js";
export default {
	xu_meiying: {
		audio: "ext:虚界/audio:2",
		enable: "chooseToUse",
		locked: false,
		filter(event, player) {
			let skills1 = player.getSkills(null, false, false).filter(skill => {
				if (skill == "xu_fuhan") return false;
				const info = get.info(skill);
				return !info || !info.charlotte;
			});
			if (!skills1.length) {
				return false;
			}
			if (!event.xu_meiying) {
				return false;
			}
			if (!player.countCards("hes")) {
				return false;
			}
			return event.xu_meiying.some(info =>
				event.filterCard(
					{
						name: info[2],
						nature: info[3],
						storage: { xu_meiying: true },
						isCard: true,
					},
					player,
					event
				)
			);
		},
		onChooseToUse(event) {
			if (!event.xu_meiying && !game.online) {
				var str = "";
				event.player.getSkills(null, false, false).forEach(skill => {
					var info = get.info(skill);
					if (!info || info.charlotte) {
						return;
					}
					var translation = get.skillInfoTranslation(skill, event.player);
					str += translation;
				});
				event.set("xu_meiying", lib.skill.xu_meiying.getInclusion(str, null, event.player));
			}
		},
		getInclusion(str, checkCard, player) {
			let list = [];
			const names = Object.keys(lib.card);
			for (const name of names) {
				let type = get.type(name);
				if (!["basic", "trick"].includes(type)) {
					continue;
				}
				const reg = `【${get.translation(name)}】`;
				if (name == "sha") {
					if (str.includes(reg)) {
						if (checkCard && checkCard.name == name) {
							return true;
						}
						list.push([type, "", name]);
					}
					for (let nature of lib.inpile_nature) {
						const reg1 = `【${get.translation(nature) + get.translation(name)}】`,
							reg2 = `${get.translation(nature)}【${get.translation(name)}】`;
						if (str.includes(reg1) || str.includes(reg2)) {
							if (checkCard && checkCard.name == name && checkCard.nature == nature) {
								return true;
							}
							list.push([type, "", name, nature]);
						}
					}
				} else {
					if (!str.includes(reg)) {
						continue;
					}
					if (checkCard && checkCard.name == name) {
						return true;
					}
					list.push([type, "", name]);
				}
			}
			if (checkCard) {
				return false;
			}
			return list;
		},
		hiddenCard(player, name) {
			if (get.type(name) != "basic") return false;
			return lib.inpile.includes(name) && player.countCards("hes");
		},
		chooseButton: {
			dialog(event, player) {
				var list = event.xu_meiying.filter(info => {
					return event.filterCard(
						{
							name: info[2],
							nature: info[3],
							storage: { xu_meiying: true },
							isCard: true,
						},
						player,
						event
					);
				});
				return ui.create.dialog("梅影", [list, "vcard"]);
			},
			filter(button, player) {
				return _status.event.getParent().filterCard(
					{
						name: button.link[2],
						nature: button.link[3],
						storage: { xu_meiying: true },
					},
					player,
					_status.event.getParent()
				);
			},
			check(button) {
				var player = _status.event.player;
				var card = {
					name: button.link[2],
					nature: button.link[3],
					storage: { xu_meiying: true },
					isCard: true,
				};
				var eff = player.getUseValue(card);
				if (["wugu", "zhulu_card", "yiyi", "lulitongxin", "lianjunshengyan", "diaohulishan"].includes(button.link[2])) {
					eff /= 5;
				}
				var info = get.info(card);
				if (info.toself) {
					var str = player
						.getSkills(null, false, false)
						.map(skill => {
							var info = get.info(skill);
							if (!info || info.charlotte) {
								return;
							}
							return get.skillInfoTranslation(skill, player);
						})
						.join("\n");
					if (lib.skill.xu_meiying.getInclusion(str, card)) {
						eff += get.damageEffect(player, player, player);
					}
				}
				return eff;
			},
			backup(links, player) {
				return {
					audio: "xu_meiying",
					position: "hse",
					filterCard: () => true,
					popname: true,
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						storage: { xu_meiying: true },
					},
					log: false,
					async precontent(event, trigger, player) {
						let skills1 = player.getSkills(null, false, false).filter(skill => {
							if (skill == "xu_fuhan") return false;
							const info = get.info(skill);
							return !info || !info.charlotte;
						});
						if (skills1.length) {
							const resultx = await player
								.chooseControl(skills1)
								.set("prompt", "你发动了〖梅影〗")
								.set("prompt2", "请选择要失去的技能")
								.set("ai", () => {
									let choices = _status.event.controls.slice();
									return choices.randomGet();
								})
								.forResult();
							const control = resultx.control;
							if (control) {
								await player.removeSkills(control);
							}
						}
					},
				};
			},
			prompt(links, player) {
				return "失去一个其他技能并将一张牌当做" + (get.translation(links[0][3]) || "") + get.translation(links[0][2]) + "使用";
			},
		},
		mod: {
			cardUsable(card) {
				if (card.storage?.xu_meiying) {
					return Infinity;
				}
			},
			targetInRange(card) {
				if (card.storage?.xu_meiying) {
					return true;
				}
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
				if (!player.countCards("hes")) {
					return false;
				}
			},
			result: {
				player: 1,
			},
			respondSha: true,
			respondShan: true,
			fireAttack: true,
		},
	},
	xu_fuhan: {
		trigger: {
			global: "roundStart",
		},
		audio: "ext:虚界/audio:2",
		prompt2(event, player) {
			return "是否展示五张武将牌并选择一个获得其全部技能";
		},
		frequent: true,
		async content(event, trigger, player) {
			const listx = [
				["feiyang", "飞扬"],
				["bahu", "跋扈"],
			];
			let skillsx = player.getSkills(null, false, false).filter(skill => {
				if (listx.some(text => skill.includes(text[0]) && get.translation(skill) == text[1])) return true;
				const info = get.info(skill);
				return !info || (!info.charlotte && player.getStorage("xu_fuhan").includes(skill));
			});
			player.removeSkills(skillsx);
			let characterList = Object.keys(lib.character).randomSort(),
				list = {};
			for (let name of characterList) {
				if (name.indexOf("zuoci") != -1 || name.indexOf("xushao") != -1) {
					continue;
				} else if (Object.keys(list).some(i => get.translation(i) == get.translation(name))) {
					continue;
				}
				if (name.includes("zhaoxiang")) {
					continue;
				}
				let skills = get.character(name).skills,
					record = Object.values(list).flat();
				for (let skill of skills) {
					if (player.hasSkill(skill, null, false, false) || player.getStorage("xu_fuhan").includes(skill) || record.includes(skill)) {
						continue;
					}
					if (record.some(i => get.translation(i) == get.translation(skill))) {
						continue;
					}
					const skills2 = game.expandSkills([skill]);
					for (let skill2 of skills2) {
						const info = lib.skill[skill2];
						if (!info || info.silent || info.juexingji || info.zhuanhuanji || info.hiddenSkill || info.dutySkill) {
							continue;
						}
						if (!list[name]) {
							list[name] = [];
						}
						list[name].add(skill);
						break;
					}
				}
				if (Object.keys(list).length > 4) {
					break;
				}
			}
			const skills = Object.values(list).flat();
			/* for (const i of Object.keys(list)) {       
            skills.addArray(
                (lib.character[i][3] || []).filter(function (skill) {
                    const info = get.info(skill);
                    return info && !info.zhuSkill && !info.limited && !info.juexingji && !info.hiddenSkill && !info.charlotte && !info.dutySkill&&!player.hasSkill(skill, null, false, false)&&!player.getStorage('xu_fuhan').includes(skill)
                })
            );
        }*/
			if (!Object.keys(list).length || !skills.length) {
				return;
			}
			await Promise.all(event.next);
			event.videoId = lib.status.videoId++;
			if (player.isUnderControl()) {
				game.swapPlayerAuto(player);
			}
			const list1 = Object.keys(list);
			const chooseCharacterSkills = function (player, list1, skills, force = false, num, ai = { bool: false }) {
				const { promise, resolve } = Promise.withResolvers();
				const event = _status.event;
				//初始化result
				event._result ??= {};
				event._result.skills = [];
				event.selectedSkills ??= event._result.skills;
				//创建对话框
				let dialog = ui.create.dialog(`请选择获得至多${get.cnNumber(num)}个技能`, [list1, "character"], "hidden");
				event.dialog = dialog;
				//创建确定按钮
				event.control_ok = ui.create.control("ok", link => {
					_status.imchoosing = false;
					event.dialog.close();
					event.control_ok?.close();
					event.control_cancel?.close();
					event._result = {
						bool: true,
						skills: event.selectedSkills,
					};
					resolve(event._result);
					game.resume();
				});
				//event.control_ok.classList.add("disabled");
				//如果是非强制的，才创建取消按钮
				if (!force) {
					event.control_cancel = ui.create.control("cancel", link => {
						_status.imchoosing = false;
						event.dialog.close();
						event.control_ok?.close();
						event.control_cancel?.close();
						event._result = {
							bool: false,
						};
						resolve(event._result);
						game.resume();
					});
				}
				event.switchToAuto = function () {
					_status.imchoosing = false;
					event.dialog?.close();
					event.control_ok?.close();
					event.control_cancel?.close();
					event._result = ai;
					resolve(event._result);
					game.resume();
				};
				//创建用于选择的技能按钮（tdnodes样式）
				const table = document.createElement("div");
				table.classList.add("add-setting");
				table.style.margin = "0";
				table.style.width = "100%";
				table.style.position = "relative";
				for (let i = 0; i < skills.length; i++) {
					const td = ui.create.div(".shadowed.reduce_radius.pointerdiv.tdnode");
					td.link = skills[i];
					table.appendChild(td);
					td.innerHTML = "<span>" + get.translation(skills[i]) + "</span>";
					//给按钮添加监听
					td.addEventListener(lib.config.touchscreen ? "touchend" : "click", function () {
						if (_status.dragged) {
							return;
						}
						if (_status.justdragged) {
							return;
						}
						_status.tempNoButton = true;
						setTimeout(function () {
							_status.tempNoButton = false;
						}, 500);
						const link = this.link;
						if (!this.classList.contains("bluebg")) {
							//限制选择数量
							if (event.selectedSkills.length >= 2) {
								return;
							}
							event.selectedSkills.add(link);
							this.classList.add("bluebg");
						} else {
							this.classList.remove("bluebg");
							event.selectedSkills.remove(link);
						}
						//event.control_ok.classList[event.selectedSkills.length >= 0 ? "remove" : "add"]("disabled");
					});
				}
				dialog.content.appendChild(table);
				dialog.add("　　");
				dialog.open();

				//点亮所有按钮（包括角色的）
				for (let i = 0; i < event.dialog.buttons.length; i++) {
					event.dialog.buttons[i].classList.add("selectable");
				}
				game.pause();
				_status.imchoosing = true;
				return promise;
			};
			const ai = function () {
				return {
					bool: true,
					skills: skills
						.slice()
						.sort((a, b) => get.skillRank(b, "inout") - get.skillRank(a, "inout"))
						.slice(0, 2),
				};
			};
			let next;
			if (event.isMine()) {
				next = chooseCharacterSkills(player, list1, skills, true, 2, ai());
			} else if (player.isOnline()) {
				let { promise, resolve } = Promise.withResolvers();
				player.send(chooseCharacterSkills, player, list1, skills, true, 2, ai());
				player.wait(result => {
					if (result == "ai") {
						result = ai();
					}
					resolve(result);
				});
				next = promise;
			} else {
				next = Promise.resolve(ai());
			}
			const result = await next;
			if (result?.skills?.length) {
				await player.addSkills(result.skills);
			}
			game.broadcastAll(function (list1) {
				game.expandSkills(list1);
				for (const i of list1) {
					var info = lib.skill[i];
					if (!info) {
						continue;
					}
					if (!info.audioname2) {
						info.audioname2 = {};
					}
					info.audioname2.zhaoxiang = "fuhan";
				}
			}, result.skills);
			player.markAuto(event.name, result.skills);
			player.addSkill(event.name + "_temp");
		},
		subSkill: {
			temp: {
				trigger: {
					global: ["useSkillAfter", "logSkill"],
				},
				direct: true,
				charlotte: true,
				_priority: Infinity,
				filter(event, player) {
					var info = get.info(event.skill);
					if (info && info.charlotte) {
						return false;
					}
					var skill = get.sourceSkillFor(event);
					return player.getStorage("xu_fuhan").includes(skill);
				},
				async content(event, trigger, player) {
					var info = get.info(trigger.skill);
					if (info && info.charlotte) {
						return false;
					}
					var skill = get.sourceSkillFor(trigger);
					player.awakenSkill(skill);
					game.log(player, "的〖", skill, "〗失效了");
				},
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_budao: {
		audio: "ext:虚界/audio:2",
		dutySkill: true,
		locked: false,
		group: ["xu_budao_dying", "xu_budao_phase"],
		derivation: ["xu_huangtian", "xu_leiji", "xu_thundershang"],
		subSkill: {
			phase: {
				trigger: {
					global: "phaseBefore",
					player: ["enterGame", "phaseBegin"],
				},
				filter(event, player, name) {
					return event.name != "phase" || game.phaseNumber == 0 || (name == "phaseBegin" && game.hasPlayer(current => current.group == player.group));
				},
				forced: true,
				audio: "xu_budao",
				async content(event, trigger, player) {
					if (event.triggername != "phaseBegin") {
						const result = await player
							.chooseBool("是否失去所有技能并获得〖雷击〗")
							.set("ai", () => get.event().getRand() > 0.5)
							.forResult();
						if (result.bool) {
							await player.clearSkills();
							game.log(player, "使命失败");
							await player.addSkills("xu_leiji");
							game.playAudio("..", "extension", "虚界/audio", "xu_leiji");
							player.say("风来，雨来，雷来！");
							player.addMark("xu_budao", 1, false);
							return;
						} else return;
					}
					if (game.countGroup() == 1) {
						game.log(player, "使命失败");
						await player.recover();
						player.awakenSkill("xu_budao");
						await player.addSkill("xu_leiji");
						game.playAudio("..", "extension", "虚界/audio", "xu_leiji");
						player.say("风来，雨来，雷来！");
					}
					if (game.countGroup() != 1) {
						await player.draw();
					} else return;
					if (player.countCards("hes") > 0) {
						const result = await player
							.chooseCardTarget({
								selectCard: [1, Infinity],
								position: "hes",
								filterTarget: function (card, player, target) {
									return player != target && target.group != player.group;
								},
								ai1: function (card) {
									if (card.name == "du") return 20;
									var player = get.owner(card);
									if (ui.selected.cards.length >= Math.max(2, player.countCards("h") - player.hp)) return 0;
									if (player.hp == player.maxHp || player.storage.rerende < 0 || player.countCards("h") <= 1) {
										var players = game.filterPlayer();
										for (var i = 0; i < players.length; i++) {
											if (!players[i].isTurnedOver() && !players[i].hasJudge("lebu") && get.attitude(player, players[i]) >= 3 && get.attitude(players[i], player) >= 3) {
												return 11 - get.value(card);
											}
										}
										if (player.countCards("h") > player.hp) return 10 - get.value(card);
										if (player.countCards("h") > 2) return 6 - get.value(card);
										return -1;
									}
									return 10 - get.value(card);
								},
								ai2: function (target) {
									var att = get.attitude(_status.event.player, target);
									if (ui.selected.cards.length && ui.selected.cards[0].name == "du") {
										return 1 - att;
									}
									return att - 4;
								},
								forced: true,
								prompt: "交给一名不同势力的其他角色至少一张牌",
							})
							.forResult();
						if (result.bool) {
							player.line(result.targets, "green");
							await result.targets[0].gain(result.cards, player);
							player.$give(result.cards.length, result.targets[0]);
							await result.targets[0].changeGroup(player.group);
						} else return;
					}
					if (game.countGroup() == 1) {
						game.log(player, "成功完成使命");
						player.awakenSkill("xu_budao");
						await player.addSkills("xu_huangtian");
						game.playAudio("..", "extension", "虚界/audio", "xu_huangtian1");
						player.say("黄天在上!!");
					}
				},
			},
			dying: {
				trigger: {
					player: "dying",
				},
				forced: true,
				async content(event, trigger, player) {
					game.log(player, "使命失败");
					player.hp = 1;
					player.update();
					player.awakenSkill("xu_budao");
					player.addSkills("xu_leiji");
					game.playAudio("..", "extension", "虚界/audio", "xu_leiji");
					player.say("风来，雨来，雷来！");
				},
			},
		},
	},
	xu_leiji: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "dying",
		},
		forceDie: true,
		forced: true,
		locked: false,
		async content(event, trigger, player) {
			const targets = game.filterPlayer();
			if (targets.length) {
				for (let target of targets) {
					player.line(target, "green");
					target.link(true);
				}
			}
			player.say("贫道张角，请大汉赴死");
			await player.damage("thunder", "nosource");
			if (player.getAllHistory("useSkill", evt => evt.skill == "xu_leiji").length < 2 || !player.hasSkill("xu_thundershang")) {
				const cards = Array.from(ui.cardPile.childNodes).filter(i => get.name(i) == "shan");
				if (cards.length) {
					for (let card of cards) {
						card.init([card.suit, card.number, "leisha", card.nature]);
					}
				}
				const filter = card => get.name(card) == "shan";
				for (const target of game.filterPlayer()) {
					const shan = target.getCards("hej", filter);
					if (shan.length) {
						target.$throw(shan);
						for (let card of shan) {
							card.init([card.suit, card.number, "leisha", card.nature]);
						}
					}
				}
				game.log(player, "将牌堆和全场角色区域中的所有【闪】转化为", "雷【杀】了");
				await player.addSkills("xu_thundershang");
				if (!player.hasMark("xu_budao")) {
					player.removeSkills("xu_leiji");
				}
			}
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			order: 7,
			result: {
				player: 1,
				target(player, target) {
					if (target == player) return -114514;
					if (target.isFriendOf(player)) return 1;
					return -2;
				},
			},
		},
	},
	xu_thundershang: {
		trigger: {
			global: "loseAfter",
		},
		audio: "ext:虚界/audio:2",
		forceDie: true,
		forced: true,
		charlotte: true,
		filter(event, player) {
			if (!event.getd || !event.getl) {
				return false;
			}
			if (event.getParent().name === "useCard") return false;
			for (let i of event.cards) {
				if (get.nature(i, event.player) == "thunder") {
					return true;
				}
			}
			/*const evt = event.getl(event.player)
        return ( event.getParent().name !== "useCard"&&
           evt&&evt.cards2&&
                evt.cards2.filter(i=> {
                     return ((get.name(i, evt.hs.includes(i) ? event.player : false) == "sha")&&(get.nature(i, evt.hs.includes(i) ? event.player : false) == "thunder"))
                }).length > 0
            )*/
			//evt.cards2?.length
			return false;
			//return event.getl?.(event.player)?.cards2?.some(card => get.name(card)=='sha'&&get.nature(card) == "thunder");
		},
		async content(event, trigger, player) {
			trigger.player.damage("thunder", "nosource");
			const thunder = trigger.cards.filter(i => {
				return get.nature(i, trigger.player) == "thunder";
			});
			game.cardsGotoSpecial(thunder);
			game.log(thunder, "被销毁了");
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_huangtian: {
		trigger: {
			player: "useCardToPlayer",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let targets = game.filterPlayer(current => lib.filter.targetEnabled2(event.card, player, current));
			return (
				game.hasPlayer(current => {
					return current.group == player.group && current != player;
				}) &&
				event.targets.length != targets.length &&
				event.targets.length == 1 &&
				["trick", "basic"].includes(get.type(event.card))
			);
		},
		prompt2(event, player) {
			let targets = game.filterPlayer(current => !event.targets.includes(current) && lib.filter.targetEnabled2(event.card, player, current));
			return "令" + get.translation(targets) + "也成为目标";
		},
		async content(event, trigger, player) {
			let targets = game.filterPlayer(function (current) {
				let target = trigger.targets[0];
				return player != current && target != current && current.group == player.group;
			});
			for (let i = 0; i < targets.length; i++) {
				if (lib.filter.targetEnabled2(trigger.card, player, targets[i])) {
					player.line(targets[i], "green");
					trigger.targets.add(targets[i]);
				}
			}
		},
		ai: {
			order: 6,
			result: {
				effect(card) {
					if (card.name == "du") return 20;
					if (card.name == "tao") return -1;
					return 7 - get.value(card);
				},
			},
		},
		group: "xu_huangtian_judge",
		subSkill: {
			judge: {
				audio: "xu_huangtian",
				trigger: {
					global: "roundStart",
				},
				initList() {
					if (!_status.characterlist) {
						game.initCharactertList();
					}
					_status.xu_huangtian_list = [];
					for (var c of _status.characterlist) {
						let list = (get.character(c)[3] ?? []).filter(s => lib.skill[s] && lib.translate[s] && lib.translate[s + "_info"]);
						_status.xu_huangtian_list.addArray(list.filter(s => get.plainText(get.skillInfoTranslation(s, get.player())).includes("雷")));
					}
				},
				frequent: true,
				async content(event, trigger, player) {
					if (!_status.xu_huangtian_list) {
						lib.skill.xu_huangtian_judge.initList();
					}
					if (!_status.xu_huangtian_list.length) {
						game.log("没有可以获得的技能了");
					} else {
						let list1 = _status.xu_huangtian_list.filter(s => !player.hasSkill(s)).randomSort();
						let skills = list1.unique().filter(skill => {
							const info = lib.skill[skill];
							if (info.ai?.combo) return player.hasSkill(info.ai.combo, null, false, false);
							return true;
						});
						if (!skills.length) game.log("没有可以获得的技能了");
						else await player.addSkills(skills.randomGet());
					}
					await game.delayx();
				},
			},
		},
	},
	xu_guidao: {
		group: "xu_guidao_damage",
		trigger: {
			global: "judge",
		},
		audio: "ext:虚界/audio:3",
		filter(event, player) {
			return player.storage.xu_shensug
				? player.countCards("hes") > 0
				: player.countCards("hes", card => player.canRecast(card)) > 0;
		},
		async cost(event, trigger, player) {
			event.result = await player
				.chooseCard(get.translation(trigger.player) + "的" + (trigger.judgestr || "") + "判定为" + get.translation(trigger.player.judging[0]) + "，" + get.prompt("xu_guidao"), "hes", function (card) {
					const player = _status.event.player;
					const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
					if (mod2 != "unchanged") return mod2;
					const mod = game.checkMod(card, player, "unchanged", "cardRespondable", player);
					if (mod != "unchanged") return mod;
					return true;
				})
				.set("ai", function (card) {
					const trigger = _status.event.getTrigger();
					const player = _status.event.player;
					const judging = _status.event.judging;
					const result = trigger.judge(card) - trigger.judge(judging);
					const attitude = get.attitude(player, trigger.player);
					if (attitude == 0 || result == 0) return 0;
					if (attitude > 0) {
						return result;
					} else {
						return -result;
					}
				})
				.set("judging", trigger.player.judging[0])
				.forResult();
		},
		async content(event, trigger, player) {
			await player.respond(event.cards, "highlight", "xu_guidao", "noOrdering");
			// player.$gain2(trigger.player.judging[0]);
			//await player.gain(trigger.player.judging[0]);
			trigger.player.judging[0] = event.cards[0];
			trigger.orderingCards.addArray(event.cards);
			game.log(trigger.player, "的判定牌改为", event.cards[0]);
			await game.delay(2);
		},
		ai: {
			rejudge: true,
			tag: {
				rejudge: 1,
			},
		},
		subSkill: {
			damage: {
				trigger: {
					global: ["damageBegin3", "damageEnd"],
				},
				forced: true,
				locked: false,
				filter(event, player, name) {
					if (name == "damageEnd") return event.player != player && event.nature == "thunder";
					return event.player.group == player.group;
				},
				async content(event, trigger, player) {
					if (event.triggername == "damageBegin3") {
						trigger.nature = "thunder";
					} else await player.draw();
				},
			},
		},
	},
	xu_qixi: {
		trigger: {
			global: "useCardAfter",
		},
		audio: "ext:虚界/audio:2",
		mark: true,
		marktext: "袭",
		getUsedSuits(target) {
			const suits = [];
			if (!target) return suits;
			target.getHistory("useCard", evt => {
				if (evt.cards && evt.cards.length) {
					for (const card of evt.cards) {
						const suit = get.suit(card);
						if (suit && suit !== "none") suits.add(suit);
					}
				} else if (evt.card) {
					const suit = get.suit(evt.card);
					if (suit && suit !== "none") suits.add(suit);
				}
			});
			return suits;
		},
		intro: {
			name: "奇袭",
			markcount(storage, player) {
				const current = _status.currentPhase;
				if (!current || current === player) return undefined;
				const suits = get.info("xu_qixi").getUsedSuits(current);
				return suits[1] ? get.translation(suits[1]) : undefined;
			},
			content(storage, player) {
				const current = _status.currentPhase;
				if (!current || current === player) {
					return "当前为你的回合或尚无记录";
				}
				const suits = get.info("xu_qixi").getUsedSuits(current);
				const targetName = get.translation(current);
				if (!suits.length) {
					return `${targetName} 本回合尚未使用带花色的牌`;
				}
				const suitStr = suits
					.map((s, idx) => {
						const text = get.translation(s);
						return idx === 1 ? `<span class="bluetext">${text}</span>` : text;
					})
					.join(" → ");
				if (suits.length === 1) {
					return `${targetName} 本回合已用花色：${suitStr}<br>再使用其他花色牌时触发〖奇袭〗`;
				}
				return `${targetName} 本回合已用花色：${suitStr}<br>第二种花色：<span class="bluetext">${get.translation(suits[1] + "2")}</span>`;
			},
		},
		group: ["xu_qixi_sync"],
		subSkill: {
			sync: {
				charlotte: true,
				silent: true,
				forced: true,
				locked: false,
				popup: false,
				trigger: {
					global: ["useCardAfter", "phaseBegin", "phaseEnd"],
				},
				async content(event, trigger, player) {
					player.markSkill("xu_qixi");
				},
				sub: true,
				sourceSkill: "xu_qixi",
			},
		},
		filter(event, player) {
			if (event.player === player || event.player.countDiscardableCards(player, "he") <= 0) return false;
			const suits = get.info("xu_qixi").getUsedSuits(event.player);
			return suits.length >= 2 && get.suit(event.card) === suits[1];
		},
		prompt(event) {
			return "是否弃置" + get.translation(event.player) + "一种花色的所有牌";
		},
		check(event, player) {
			return get.attitude(player, event.player) < 0;
		},
		async content(event, trigger, player) {
			const target = trigger.player;
			event.target = target;
			const discardable = target.getDiscardableCards(player, "he");
			const list = lib.suit.filter(suit => discardable.some(c => get.suit(c) === suit));
			if (!list.length) return;
			const visibleCards = discardable.filter(
				c => get.position(c) === "e" || get.is.shownCard(c) || player.hasSkillTag("viewHandcard", null, target, true)
			);
			let aiChoice = list[Math.floor(get.event().getRand() * list.length)];
			if (visibleCards.length) {
				const getv = suit => visibleCards.filter(c => get.suit(c) === suit).reduce((sum, c) => sum + get.value(c), 0);
				const sorted = list.slice().sort((a, b) => getv(b) - getv(a));
				if (getv(sorted[0]) > 0) aiChoice = sorted[0];
			}
			const result = await player
				.chooseControl(list)
				.set("prompt", `奇袭：选择一种花色，弃置${get.translation(target)}的所有该花色牌`)
				.set("choice", aiChoice)
				.set("ai", () => get.event().choice)
				.forResult();
			if (!result?.control) return;
			const cards = target.getDiscardableCards(player, "he").filter(c => get.suit(c) === result.control);
			if (cards.length) {
				await target.discard(cards, player);
			}
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_fenwei: {
		trigger: {
			global: "useCardToTarget",
		},
		round: 1,
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			if (!event.isFirstTarget) return false;
			if (!event.targets || event.targets.length < 2 || !event.card || event.card._xu_fenwei) return false;
			if (get.info(event.card)?.multitarget) return false;
			return Boolean(event.player?.isIn());
		},
		prompt2(event) {
			const x = event.targets?.length || 0;
			return `取消${get.translation(event.card)}的所有目标，改为对${get.translation(event.player)}结算${x}次`;
		},
		check(event, player) {
			if (!event.player || !event.targets?.length) return false;
			if (get.name(event.card) == "tiesuo") return false;
			const origScore = event.targets.reduce((sum, t) => sum + get.effect(t, event.card, event.player, player), 0);
			const newScore = get.effect(event.player, event.card, event.player, player) * event.targets.length;
			return newScore > origScore;
		},
		async content(event, trigger, player) {
			const cancelCount = trigger.targets.length;
			const user = trigger.player;
			trigger.targets.length = 0;
			if (trigger.getParent()?.triggeredTargets2) {
				trigger.getParent().triggeredTargets2.length = 0;
			}
			trigger.untrigger();
			game.log(player, "取消了", trigger.card, `的所有目标（共${cancelCount}个）`);
			if (!user || !user.isIn() || cancelCount <= 0) return;
			const vcard = get.autoViewAs({
				name: trigger.card.name,
				suit: get.suit(trigger.card),
				number: get.number(trigger.card),
				nature: get.nature(trigger.card),
				isCard: true,
				_xu_fenwei: true,
			});
			const useEvt = user.useCard(vcard, user, false);
			useEvt.effectCount = cancelCount;
			await useEvt;
		},
		ai: {
			order: 0.5,
			result: {
				player: 1,
			},
		},
	},
	xu_yingzi: {
		trigger: {
			player: "gainAfter",
			global: "loseAsyncAfter",
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		zhuanhuanji: true,
		mark: true,
		marktext: "☯",
		intro: {
			content(storage, player) {
				if (player.countCards("h") > player.hp && !storage) return "使用其中一张牌";
				return storage ? "摸一张牌" : "将其中一张牌交给一名其他角色";
			},
		},
		filter(event, player, triggername) {
			if (triggername === "gainAfter" && event.getParent("loseAsync", true)) return false;
			if (event.getParent("xu_yingzi", true)) return false;
			const cards = event.getg ? event.getg(player) : event.cards;
			return Array.isArray(cards) && cards.length > 0;
		},
		async content(event, trigger, player) {
			const gainCards = (trigger.getg ? trigger.getg(player) : trigger.cards) || [];
			if (player.storage.xu_yingzi) {
				await player.draw();
				player.changeZhuanhuanji(event.name);
				return;
			}
			if (player.countCards("h") > player.hp) {
				player.changeZhuanhuanji(event.name);
				await player
					.chooseToUse("使用其中一张牌", false)
					.set("gainCards", gainCards)
					.set("filterCard", function (card, player, event) {
						const cards = (event || _status.event).gainCards;
						return Array.isArray(cards) && cards.includes(card) && lib.filter.filterCard.apply(this, arguments);
					})
					.set("addCount", false);
				return;
			}
			const result = await player
				.chooseCardTarget({
					selectCard: 1,
					prompt: "将其中一张牌交给一名其他角色",
					filterCard(card) {
						const cards = _status.event.gainCards;
						return Array.isArray(cards) && cards.includes(card);
					},
					forced: true,
					filterTarget: lib.filter.notMe,
				})
				.set("gainCards", gainCards)
				.forResult();
			if (result.bool) {
				player.line(result.targets, "green");
				await result.targets[0].gain(result.cards, player);
				player.$give(result.cards.length, result.targets[0]);
			}
			player.changeZhuanhuanji(event.name);
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_zhanyan: {
		trigger: {
			player: "damageBegin4",
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		group: "xu_zhanyan_nature",
		filter(event, player) {
			return event.hasNature("fire") && event.source != undefined && event.source != player;
		},
		async content(event, trigger, player) {
			player.draw();
			await player.useCard({ name: "huogong", isCard: true }, trigger.source);
			if (player.hasHistory("sourceDamage", evt => evt.getParent(3) == event)) {
				trigger.cancel();
			} else {
				await player.link(true);
				trigger.source.link(true);
			}
		},
		ai: {
			order: 7,
			result: {
				player(player, target) {
					return get.effect(target, { name: "huogong" }, player, player);
				},
			},
		},
		subSkill: {
			nature: {
				trigger: {
					player: "damageBegin2",
				},
				forced: true,
				filter(event, player) {
					return !event.hasNature("fire") && player.hp < player.maxHp;
				},
				async content(event, trigger, player) {
					game.setNature(trigger, "fire");
				},
				_priority: 1,
			},
		},
	},
	xu_shensug: {
		zhuanhuanji: true,
		mark: true,
		marktext: "☯",
		audio: "ext:虚界/audio:2",
		trigger: {
			player: ["useCardAfter", "discardAfter"],
		},
		forced: true,
		locked: false,
		filter(event, player) {
			return player.storage.xu_shensug
				? player.countCards("hes") > 0
				: player.countCards("hes", card => player.canRecast(card)) > 0;
		},
		async content(event, trigger, player) {
			if (!player.storage.xu_shensug1) player.storage.xu_shensug1 = 0;
			if (
				player.getAllHistory("useSkill", evt => {
					return evt.skill == "xu_shensug";
				}).length %
					2 !=
				1
			) {
				player.storage.xu_shensug1++;
				player.addTempSkill("xu_shensug_sha", "roundStart");
			}
			player.changeZhuanhuanji("xu_shensug");
			if (player.storage.xu_shensug == true) {
				var result = await player
					.chooseCard("请重铸一张牌", "hes", lib.filter.cardRecastable, true)
					.set("ai", function (card) {
						if (card.name == "shan") return 8;
						if (card.name == "jiu" || get.type(card) != "basic") return 10 - get.value(card);
						return 6 - get.value(card);
					})
					.forResult();
				if (result.bool) {
					await player.recast(result.cards);
				} else return;
			} else player.draw();
		},
		group: "xu_shensug_phase",
		subSkill: {
			phase: {
				enable: "phaseUse",
				filter(event, player) {
					return player.countCards("hes") > 0;
				},
				async content(event, trigger, player) {
					await player.chooseToDiscard("hes", true);
				},
				ai: {
					order: 3,
					result: {
						player(player) {
							if (player.countCards("hes") == 1 && player.storage.xu_shensug == true) return 0;
							if (player.needsToDiscard()) return 1;
							return player.getUseValue({ name: "sha" });
						},
					},
				},
			},
			sha: {
				charlotte: true,
				mark: true,
				onremove(player) {
					delete player.storage.xu_shensug1;
				},
				intro: {
					content(num, player) {
						var str = "本轮使用【杀】的上限+";
						var num = player.storage.xu_shensug1;
						str += num;
						return str;
					},
				},
				mod: {
					cardUsable: function (card, player, num) {
						if (card.name == "sha") return num + player.storage.xu_shensug1;
					},
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_zhangchi: {
		enable: "phaseUse",
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return (
				lib.filter.cardUsable({ name: "sha" }, player) &&
				player.countCards("h", "shan") < 2 &&
				player.countCards("hes", card => player.canRecast(card)) > 0 &&
				game.hasPlayer(function (current) {
					return player.canUse("sha", current);
				})
			);
		},
		usable() {
			if (lib.config.extension_虚界_xu_xin_xiahouyuan == "false") return Infinity;
			return 3;
		},
		async content(event, trigger, player) {
			player.gain(game.createCard("sha"), "draw").setContent("draw");
			var cards = player.countCards("h", "shan");
			if (cards == 0) {
				await player.draw();
				const next = player.chooseCard("请将两张牌当作【杀】使用", "hes", lib.filter.cardRecastable, true, 2);
				next.set("ai", function (card) {
					if (card.name == "jiu" || get.type(card) != "basic") return 10 - get.value(card);
					if (card.name == "sha") return 0;
					return 6 - get.value(card);
				});
				const result = await next.forResult();
				if (result.bool) player.chooseUseTarget("sha", result.cards, true);
				return;
			} else if (cards == 1) {
				var result1 = await player
					.chooseCard("请重铸一张牌", "hes", lib.filter.cardRecastable, true)
					.set("ai", function (card) {
						if (card.name == "shan") return 8;
						if (card.name == "jiu" || get.type(card) != "basic") return 10 - get.value(card);
						if (card.name == "sha") return 0;
						return 6 - get.value(card);
					})
					.forResult();
			} else return;
			if (result1.bool) {
				await player.recast(result1.cards);
				await player.chooseToDiscard("hes", true);
				player.moveCard();
			} else return;
		},
		ai: {
			order: 4.5,
			result: {
				player(player) {
					return player.getUseValue({ name: "sha" });
				},
			},
		},
	},
	xu_gongqi: {
		trigger: {
			player: ["useCardAfter", "respondAfter"],
		},
		usable(skill) {
			if (lib.config.extension_虚界_xu_handang == "false") return Infinity;
			return lib.skill.xu_jiefan.suit().length;
		},
		init(player, skill) {
			player.storage[skill] = 0;
		},
		mark: true,
		intro: {
			markcount: () => undefined,
			content(num, player) {
				var num = lib.skill.xu_jiefan.suit().length,
					str = "剩余可用次数：",
					num1 = Math.max(0, num - player.getHistory("useSkill", evt => evt.skill === "xu_gongqi").length);
				if (lib.config.extension_虚界_xu_handang == "false") return "你已经解锁完全体，不限制次数了";
				return (str += num1);
			},
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			const type = get.type(event.card, player);
			if (lib.skill.xu_jiefan.suit().length < 1) return false;
			return event.getParent().name != "xu_gongqi" && type != "basic" && event.getParent(2).name != "xu_gongqi";
		},
		async content(event, trigger, player) {
			const result = await player
				.chooseTarget(function (card, player, target) {
					return player.canUse({ name: "yiyi", isCard: true }, target);
				})
				.set("ai", function (target) {
					var player = _status.event.player;
					return get.effect(target, { name: "yiyi", isCard: true }, player, player);
				})
				.forResult();
			if (result.bool) {
				await player.useCard({ name: "yiyi", isCard: true }, result.targets);
			} else return;
			let cards = [];
			//get.position(i, true) == "d"evt.getParent(3).name=='yiyi'
			let target = [];
			game.filterPlayer(function (current) {
				return current.getHistory("useCard", function (evt) {
					if (evt.card && evt.card.name == "yiyi" && evt.getParent().name == "xu_gongqi") target.addArray(evt.targets);
				});
			});
			game.log(target);
			for (let tar of target) {
				var next = tar.hasHistory("lose", function (evt) {
					if (evt.type != "discard") return false;
					for (let i of evt.cards) {
						if (evt.getParent(3).name === "yiyi" && !i.hasGaintag("xu_gongqi")) cards.push(i);
					}
				});
			}
			await next;
			for (let i of cards) {
				i.addGaintag(event.name);
			}
			if (result.bool && cards && cards.some(card => player.hasUseTarget(card, true, true))) {
				const result = await player
					.chooseCardButton(cards)
					.set("filterButton", button => get.player().hasUseTarget(button.link, true, true))
					.set("ai", button => get.player().getUseValue(button.link))
					.forResult();
				if (result?.bool && result.links?.length) {
					await player.chooseUseTarget(result.links, false);
				} else return;
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jiefan: {
		trigger: {
			player: "useCardEnd",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let suits = lib.skill.xu_jiefan.suit();
			if (lib.config.extension_虚界_xu_handang != "false") return event.card && get.type(event.card) == "trick" && suits.length > 0 && event.getParent().name != "xu_gongqi" && event.getParent(2).name != "xu_gongqi";
			return event.card && get.type(event.card) == "trick" && suits.length > 0;
		},
		suit() {
			let list = [];
			let cards = [];
			for (const target of game.players) {
				const history = target.getHistory("lose", evt => evt.position == ui.discardPile);
				if (history.length) {
					for (const evt of history) {
						cards.addArray(evt.cards2.filterInD("d"));
					}
				}
			}
			const historyx = game.getGlobalHistory("cardMove", evt => {
				if (evt.name != "cardsDiscard") {
					return false;
				}
				const evtx = evt.getParent();
				if (evtx.name != "orderingDiscard") {
					return false;
				}
				const evt2 = evtx.relatedEvent || evtx.getParent();
				const current = evt2.player;
				if (evt2.name == "phaseJudge") {
					return false;
				}
				return current.hasHistory("lose", evtx3 => {
					const evtx4 = evtx3.relatedEvent || evtx3.getParent();
					if (evt2 != evtx4) {
						return false;
					}
					return evtx3.getl(current).cards2.length > 0;
				});
			});
			if (historyx.length) {
				for (const evtx of historyx) {
					cards.addArray(evtx.cards.filterInD("d"));
				}
			}
			for (let i of cards) {
				list.add(get.suit(i));
			}
			return list;
		},
		mark: true,
		intro: {
			markcount(storage, player) {
				return lib.skill.xu_jiefan.suit().length;
			},
			content() {
				let suits = lib.skill.xu_jiefan.suit();
				let str1 = "<br>你与其他角色距离-0";
				if (suits.length > 1) str1 = "<br>你与其他角色距离-1";
				//if(suits>0)return str+=suits+str1
				if (!suits.length) {
					return "中央区已有花色:无";
				} else {
					var str = "中央区已有花色:<br>" + get.translation(suits[0]);
					for (let i = 1; i < suits.length; i++) {
						str += "、" + get.translation(suits[i]);
					}
				}
				return str + str1;
			},
		},
		async content(event, trigger, player) {
			let suits = lib.skill.xu_jiefan.suit();
			game.log(suits);
			if (suits.length > 0) {
				let num = 1,
					evt = trigger.getParent();
				if (evt.xu_jiefan_num) {
					num += evt.xu_jiefan_num;
				}
				const result = await player.chooseToGuanxing(Math.min(5, num)).set("prompt", "观星：点击或拖动将牌移动到牌堆顶或牌堆底").forResult();
				if (!result.bool || !result.moved[0].length) {
					player.addTempSkill("guanxing_fail");
				}
			}
			if (suits.length > 2) {
				player.draw();
			}
			if (suits.length > 3) {
				player
					.when({ player: "useCardToPlayer" })
					.filter(evt => evt.card && ["basic", "trick"].includes(get.type(evt.card)))
					.step(async (evt, trigger, player) => {
						const result = await player
							.chooseTarget("请选择" + get.translation(trigger.card) + "的额外目标", (card, player, target) => {
								const event = get.event().getTrigger();
								if (event.targets.includes(target)) {
									return false;
								}
								return lib.filter.targetEnabled2(event.card, player, target) && lib.filter.targetInRange(event.card, player, target);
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
					});
			}
		},
		mod: {
			globalFrom(from, to, distance) {
				let suits = lib.skill.xu_jiefan.suit();
				if (suits.length > 1) return distance - 1;
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jiwu: {},
	xu_gue: {
		forced: true,
		trigger: {
			global: "phaseBefore",
			player: "enterGame",
		},
		filter(event, player) {
			return event.name != "phase" || game.phaseNumber == 0;
		},
		//audio:"ext:虚界/audio:2",
		group: ["xu_gue_equip", "xu_gue_die"],
		async content(event, trigger, player) {
			let disables = [];
			for (let i = 1; i <= 5; i++) {
				for (let j = 0; j < player.countEnabledSlot(i); j++) {
					disables.push(i);
				}
			}
			player.disableEquip(disables);
		},
		subSkill: {
			die: {
				trigger: {
					source: "dieAfter",
				},
				direct: true,
				filter(event, player) {
					return lib.config.extension_虚界_xu_huojun == "false";
				},
				async content(event, trigger, player) {
					player.draw();
					player.useSkill("xu_gue_equip");
				},
			},
			equip: {
				trigger: {
					player: "phaseZhunbei",
				},
				audio: "ext:虚界/audio:2",
				forced: true,
				filter(event, player) {
					return player.hasDisabledSlot();
				},
				async content(event, trigger, player) {
					let list = [];
					for (let i = 1; i <= 5; i++) {
						for (let j = 0; j < player.countDisabledSlot(i); j++) {
							list.push(i);
						}
					}
					const equip = list.randomGet();
					await player.enableEquip(equip);
					var func = function (card) {
						return get.subtype(card, false) == "equip" + equip && player.canUse(card, player) && !get.cardtag(card, "gifts");
					};
					let card = get.discardPile(func) || get.cardPile2(func);
					if (card) {
						await player.chooseUseTarget(card, true, "nopopup");
					}
					if (!player.hasDisabledSlot()) {
						await player.draw(3);
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_eyu: {
		group: "xu_eyu_sha",
		enable: "chooseToUse",
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			const types = player.getCards("h").reduce((list, card) => list.add(get.type(card)), []);
			return types.some(type => event.filterCard(get.autoViewAs(lib.skill.xu_eyu.viewAs, player.getCards("h", { type: type })), player, event));
		},
		/*filterCard(card) {
        if (ui.selected.cards.length) {
            return get.type(card) === get.type(ui.selected.cards[0]);
        }
        return true;
    },*/
		mod: {
			cardUsable(card) {
				if (card.storage && card.storage.xu_eyu) {
					return Infinity;
				}
			},
		},
		filterCard: () => false,
		prompt: "将一种类型的牌当【杀】使用",
		viewAs: {
			name: "sha",
			storage: {
				xu_eyu: true,
			},
		},
		usable() {
			if (lib.config.extension_虚界_xu_huojun == "false") return Infinity;
			return 3;
		},
		locked: false,
		selectCard: -1,
		async precontent(event, _, player) {
			let types = player.getCards("h").reduce((list, card) => list.add(get.type(card)), []),
				evt = event.getParent();
			types = types.filter(type => evt.filterCard(get.autoViewAs(lib.skill.xu_eyu.viewAs, player.getCards("h", { type: type })), player, evt));
			types = types.map(type => (type == "none" ? "none2" : type));
			const result = await player
				.chooseControl(types)
				.set("prompt", "遏御：将一种类型的所有手牌当作【杀】使用")
				.set("ai", () => {
					const player = get.event().player;
					let controls = get.event().controls.slice();
					return controls.sort((a, b) => {
						return player.countCards("h", { type: a == "none2" ? "none" : a }) - player.countCards("h", { type: b == "none2" ? "none" : b });
					})[0];
				})
				.forResult();
			const type = result.control == "none2" ? "none" : result.control;
			event.result.cards = player.getCards("h", { type: type });
			event.result.card.cards = player.getCards("h", { type: type });
		},
		ai: {
			order(item, player) {
				return get.order({ name: "sha" }, player) - 0.001;
			},
			yingbian(card, player, targets, viewer) {
				if (get.attitude(viewer, player) <= 0) return 0;
				var base = 0,
					hit = false;
				if (get.cardtag(card, "yingbian_hit")) {
					hit = true;
					if (
						targets.some(target => {
							return (
								target.mayHaveShan(
									viewer,
									"use",
									target.getCards("h", i => {
										return i.hasGaintag("sha_notshan");
									})
								) &&
								get.attitude(viewer, target) < 0 &&
								get.damageEffect(target, player, viewer, get.natureList(card)) > 0
							);
						})
					)
						base += 5;
				}
				if (get.cardtag(card, "yingbian_add")) {
					if (
						game.hasPlayer(function (current) {
							return !targets.includes(current) && lib.filter.targetEnabled2(card, player, current) && get.effect(current, card, player, player) > 0;
						})
					)
						base += 5;
				}
				if (get.cardtag(card, "yingbian_damage")) {
					if (
						targets.some(target => {
							return (
								get.attitude(player, target) < 0 &&
								(hit ||
									!target.mayHaveShan(
										viewer,
										"use",
										target.getCards("h", i => {
											return i.hasGaintag("sha_notshan");
										})
									) ||
									player.hasSkillTag(
										"directHit_ai",
										true,
										{
											target: target,
											card: card,
										},
										true
									)) &&
								!target.hasSkillTag("filterDamage", null, {
									player: player,
									card: card,
									jiu: true,
								})
							);
						})
					)
						base += 5;
				}
				return base;
			},
			canLink(player, target, card) {
				if (!target.isLinked() && !player.hasSkill("wutiesuolian_skill")) return false;
				if (player.hasSkill("jueqing") || player.hasSkill("gangzhi") || target.hasSkill("gangzhi")) return false;
				let obj = {};
				if (get.attitude(player, target) > 0 && get.attitude(target, player) > 0) {
					if (
						(player.hasSkill("jiu") ||
							player.hasSkillTag("damageBonus", true, {
								target: target,
								card: card,
							})) &&
						!target.hasSkillTag("filterDamage", null, {
							player: player,
							card: card,
							jiu: player.hasSkill("jiu"),
						})
					)
						obj.num = 2;
					if (target.hp > obj.num) obj.odds = 1;
				}
				if (!obj.odds)
					obj.odds =
						1 -
						target.mayHaveShan(
							player,
							"use",
							target.getCards("h", i => {
								return i.hasGaintag("sha_notshan");
							}),
							"odds"
						);
				return obj;
			},
			basic: {
				useful: [5, 3, 1],
				value: [5, 3, 1],
			},
			result: {
				target(player, target, card, isLink) {
					let eff = -1.5,
						odds = 1.35,
						num = 1;
					if (isLink) {
						eff = isLink.eff || -2;
						odds = isLink.odds || 0.65;
						num = isLink.num || 1;
						if (
							num > 1 &&
							target.hasSkillTag("filterDamage", null, {
								player: player,
								card: card,
								jiu: player.hasSkill("jiu"),
							})
						)
							num = 1;
						return odds * eff * num;
					}
					if (
						player.hasSkill("jiu") ||
						player.hasSkillTag("damageBonus", true, {
							target: target,
							card: card,
						})
					) {
						if (
							target.hasSkillTag("filterDamage", null, {
								player: player,
								card: card,
								jiu: player.hasSkill("jiu"),
							})
						)
							eff = -0.5;
						else {
							num = 2;
							if (get.attitude(player, target) > 0) eff = -7;
							else eff = -4;
						}
					}
					if (
						!player.hasSkillTag(
							"directHit_ai",
							true,
							{
								target: target,
								card: card,
							},
							true
						)
					)
						odds -=
							0.7 *
							target.mayHaveShan(
								player,
								"use",
								target.getCards("h", i => {
									return i.hasGaintag("sha_notshan");
								}),
								"odds"
							);
					_status.event.putTempCache("sha_result", "eff", {
						bool: target.hp > num && get.attitude(player, target) > 0,
						card: ai.getCacheKey(card, true),
						eff: eff,
						odds: odds,
					});
					return odds * eff;
				},
			},
			tag: {
				respond: 1,
				respondShan: 1,
				damage(card) {
					if (game.hasNature(card, "poison")) return;
					return 1;
				},
				natureDamage(card) {
					if (game.hasNature(card, "linked")) return 1;
				},
				fireDamage(card, nature) {
					if (game.hasNature(card, "fire")) return 1;
				},
				thunderDamage(card, nature) {
					if (game.hasNature(card, "thunder")) return 1;
				},
				poisonDamage(card, nature) {
					if (game.hasNature(card, "poison")) return 1;
				},
			},
		},
		subSkill: {
			sha: {
				trigger: {
					player: "useCardToPlayered",
				},
				direct: true,
				filter(event, player) {
					return event.skill == "xu_eyu" && event.card.name == "sha";
				},
				usable() {
					if (lib.config.extension_虚界_xu_huojun == "false") return Infinity;
					return 3;
				},
				async content(event, trigger, player) {
					/*var list = [];
var cards = player.getCards("e");
for (var i of cards) list.push(get.subtype(i));*/
					//var list=player.countCards("e", card => get.subtypes(card).some(i => player.hasEnabledSlot(i)));
					if (player.countEnabledSlot(1)) {
						const target = trigger.target;
						const result = await target
							.chooseToDiscard("hs", { type: "basic" }, "请弃置一张基本牌，否则不可响应此牌")
							.set("ai", card => {
								var player = _status.event.player;
								if (
									player.hasCard("hs", function (cardx) {
										return cardx != card && get.name(cardx, player) == "shan";
									})
								) {
									return 12 - get.value(card);
								}
								return 0;
							})
							.forResult();
						if (!result.bool) {
							await trigger.directHit.add(trigger.target);
						}
					}
					if (player.countEnabledSlot(2) && !player.hasEmptySlot(2) && lib.config.extension_虚界_xu_huojun != "false") {
						player
							.when({ source: "damageBegin" })
							.filter(evt => evt.card && evt.card.storage && evt.card.storage.xu_eyu)
							.then(() => {
								trigger.num *= 2;
							});
					} else if (player.countEnabledSlot(2) && lib.config.extension_虚界_xu_huojun == "false") {
						player
							.when({ source: "damageBegin" })
							.filter(evt => evt.card && evt.card.storage && evt.card.storage.xu_eyu)
							.then(() => {
								trigger.num *= 2;
							});
					}
					if (player.countEnabledSlot(3) || player.countEnabledSlot(4)) {
						trigger.target
							.when({ player: "damageEnd" })
							.filter(evt => evt.card && evt.card.storage && evt.card.storage.xu_eyu)
							.then(() => {
								player.addTempSkill("xu_eyu_effect", { player: "phaseAfter" });
							});
					}
					if (player.countEnabledSlot(5)) {
						trigger.target
							.when({ player: "damageEnd" })
							.filter(evt => evt.card && evt.card.storage && evt.card.storage.xu_eyu)
							.step(async (evt, trigger, player) => {
								let list = [];
								for (let i = 1; i < 6; i++) {
									if (player.hasEnabledSlot(i)) list.push("equip" + i);
								}
								if (!list) return;
								const result1 = await player
									.chooseControl(list)
									.set("prompt", "请废除一个装备栏")
									.set("ai", () => {
										if (_status.event.list.includes("equip5")) return "equip5";
										return _status.event.list.randomGet();
									})
									.set("list", list)
									.forResult();
								await player.disableEquip(result1.control);
							});
					}
				},
			},
			effect: {
				charlotte: true,
				onremove: true,
				mark: true,
				intro: {
					content: "攻击范围-2",
				},
				mod: {
					attackRange(player, num) {
						return num - 2;
					},
				},
			},
		},
	},
	xu_longdan: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "useCardAfter",
		},
		forced: true,
		locked: false,
		filter(event, player) {
			return get.type(event.card) == "basic" && event.getParent(2).name != "xu_longdan";
		},
		async content(event, trigger, player) {
			const choiceList = ["将一张装备牌当做任意锦囊牌使用", "将一张锦囊牌当做任意基本牌使用", "下次造成或受到的伤害+1"];
			const choices = ["选项一", "选项二", "选项三"];
			if (player.storage[event.name] != undefined) {
				choiceList[player.storage[event.name]] += "（上次选择）";
			}
			if (player.countCards("hes", { type: "equip" }) == 0) {
				choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
				choices.remove("选项一");
			}
			if (player.countCards("hes", { type: "trick" }) == 0) {
				choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
				choices.remove("选项二");
			}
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
				let list = [];
				for (let name of lib.inpile) {
					if (get.type(name) == "trick") {
						list.push({ name: name });
					}
				}
				if (!list.length) return;
				const result1 = await player
					.chooseButton(["将一张装备牌当做任意锦囊牌使用", [list, "vcard"]], true)
					.set("filterButton", button => {
						return _status.event.player.hasUseTarget(button.link);
					})
					.set("ai", button => {
						return get.value(button.link);
					})
					.forResult();
				if (result1.bool) {
					const card = get.autoViewAs(result1.links[0]);
					const name = `${event.name}_backup`;
					game.broadcastAll(
						(name, card) => {
							lib.skill[name].viewAs = card;
						},
						name,
						card
					);
					const next = player.chooseToUse(true);
					next.set("openskilldialog", `将装备牌当任意锦囊牌使用`);
					next.set("norestore", true);
					next.set("_backupevent", name);
					next.set("custom", {
						add: {},
						replace: {
							window() {},
						},
					});
					next.backup(name);
					const result = await next.forResult();
				}
			}
			if (result.control == "选项二") {
				let list = [];
				for (let name of lib.inpile) {
					if (get.type(name) == "basic") {
						list.push({ name: name });
						if (name == "sha") {
							for (let nature of lib.inpile_nature) {
								list.push({ name: name, nature: nature });
							}
						}
					}
				}
				if (!list.length) return;
				const result2 = await player
					.chooseButton(["将一张锦囊牌当做任意基本牌使用", [list, "vcard"]], true)
					.set("filterButton", button => {
						return _status.event.player.hasUseTarget(button.link);
					})
					.set("ai", button => {
						return get.value(button.link);
					})
					.forResult();
				if (result2.bool) {
					const card = get.autoViewAs(result2.links[0]);
					const name = `${event.name}_backup1`;
					game.broadcastAll(
						(name, card) => {
							lib.skill[name].viewAs = card;
						},
						name,
						card
					);
					const next = player.chooseToUse(function (card, player, event) {
						return true;
					});
					next.set("openskilldialog", `将一张锦囊牌当任意基本牌使用`);
					next.set("norestore", true);
					next.set("_backupevent", name);
					next.set("custom", {
						add: {},
						replace: {
							window() {},
						},
					});
					next.backup(name);
					const result = await next.forResult();
				}
			}
			if (result.control == "选项三") {
				player.addSkill(event.name + "_1");
				player.addMark(event.name + "_1", 1, false);
				player.when({ source: "damageBegin", player: "damageBegin" }).then(() => {
					trigger.num += player.countMark("xu_longdan_1");
					player.clearMark("xu_longdan_1", false);
					player.update();
				});
			}
			if (player.storage[event.name] == 0) player.storage[event.name] = "选项一";
			if (player.storage[event.name] == 1) player.storage[event.name] = "选项二";
			if (player.storage[event.name] == 2) player.storage[event.name] = "选项三";
			game.log(player.storage[event.name]);
			if (!player.storage[event.name] || result.control != player.storage[event.name]) {
				player.storage[event.name] = result.control;
				if (player.storage[event.name] == "选项一") player.storage[event.name] = 0;
				if (player.storage[event.name] == "选项二") player.storage[event.name] = 1;
				if (player.storage[event.name] == "选项三") player.storage[event.name] = 2;
				game.log("最后选项" + player.storage[event.name]);
				player.addSkill(event.name + "_2");
				player.addMark(event.name + "_2", 1, false);
				player
					.when({ player: "useCard" })
					.filter(evt => ["basic", "trick"].includes(get.type(evt.card)))
					.then(() => {
						trigger.effectCount += player.countMark("xu_longdan_2");
						player.clearMark("xu_longdan_2", false);
						player.update();
					});
			} else {
				if (player.storage[event.name] == "选项一") player.storage[event.name] = 0;
				if (player.storage[event.name] == "选项二") player.storage[event.name] = 1;
				if (player.storage[event.name] == "选项三") player.storage[event.name] = 2;
				await player.draw();
				player.tempBanSkill(event.name);
			}
		},
		subSkill: {
			backup: {
				filterCard(card) {
					return get.type(card) == "equip";
				},
				position: "hes",
				popname: true,
				log: false,
			},
			backup1: {
				filterCard(card) {
					return get.type(card) == "trick";
				},
				position: "hes",
				popname: true,
				log: false,
			},
			1: {
				mark: true,
				onremove: true,
				marktext: "龙",
				charlotte: true,
				intro: {
					name: "龙",
					content: "下次造成或受到的伤害+#",
				},
				sub: true,
				sourceSkill: "xu_longdan",
				_priority: 0,
			},
			2: {
				mark: true,
				onremove: true,
				marktext: "胆",
				charlotte: true,
				intro: {
					name: "胆",
					content: "使用的下张即时牌结算次数+#",
				},
				sub: true,
				sourceSkill: "xu_longdan",
				_priority: 0,
			},
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_danpo: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "dying",
		},
		filter(event, player) {
			return player.countMark("xu_longdan_2") > 0 && player.countCards("h") > 0;
		},
		forced: true,
		async content(event, trigger, player) {
			player
				.when({ source: "damageSource" })
				.filter(evt => evt.card && evt.cards.length && evt.card.storage.xu_danpo)
				.then(() => {
					player.recoverTo(1);
				});
			const next = player.chooseToUse(function (card, player, event) {
				return true;
			});
			next.set("openskilldialog", "〖胆魄〗:将所有手牌当一张【杀】使用");
			next.set("_backupevent", "xu_danpo_backup");
			next.backup("xu_danpo_backup");
			await next;
		},
		subSkill: {
			backup: {
				filterCard(card) {
					return get.itemtype(card) === "card";
				},
				selectCard: -1,
				position: "h",
				filterTarget: function (card, player, target) {
					if (!card) return false;
					if (!target || !target.isIn()) return false;
					let event = _status.event,
						evt = event.getParent("chooseToUse");
					if (get.itemtype(evt) !== "event") evt = event;
					if (event._backup && event._backup.filterCard == lib.filter.filterCard && (!lib.filter.cardEnabled(card, player, event) || !lib.filter.cardUsable(card, player, evt))) return false;
					if (event.addCount_extra) {
						if (!lib.filter.cardUsable2(card, player) && !game.checkMod(card, player, target, false, "cardUsableTarget", player)) return false;
					}
					var info = get.info(card);
					if (info.singleCard && info.filterAddedTarget && ui.selected.targets.length) return Boolean(info.filterAddedTarget(card, player, target, ui.selected.targets[ui.selected.targets.length - 1]));
					return lib.filter.targetEnabled.apply(this, arguments);
				},
				viewAs: {
					name: "sha",
					storage: {
						xu_danpo: true,
					},
				},
				prompt: "将所有手牌当一张【杀】使用",
				check(card) {
					return 7 - get.value(card);
				},
				sub: true,
				sourceSkill: "xu_danpo",
				ai: {
					yingbian(card, player, targets, viewer) {
						if (get.attitude(viewer, player) <= 0) return 0;
						var base = 0,
							hit = false;
						if (get.cardtag(card, "yingbian_hit")) {
							hit = true;
							if (
								targets.some(target => {
									return (
										target.mayHaveShan(
											viewer,
											"use",
											target.getCards("h", i => {
												return i.hasGaintag("sha_notshan");
											})
										) &&
										get.attitude(viewer, target) < 0 &&
										get.damageEffect(target, player, viewer, get.natureList(card)) > 0
									);
								})
							)
								base += 5;
						}
						if (get.cardtag(card, "yingbian_add")) {
							if (
								game.hasPlayer(function (current) {
									return !targets.includes(current) && lib.filter.targetEnabled2(card, player, current) && get.effect(current, card, player, player) > 0;
								})
							)
								base += 5;
						}
						if (get.cardtag(card, "yingbian_damage")) {
							if (
								targets.some(target => {
									return (
										get.attitude(player, target) < 0 &&
										(hit ||
											!target.mayHaveShan(
												viewer,
												"use",
												target.getCards("h", i => {
													return i.hasGaintag("sha_notshan");
												})
											) ||
											player.hasSkillTag(
												"directHit_ai",
												true,
												{
													target: target,
													card: card,
												},
												true
											)) &&
										!target.hasSkillTag("filterDamage", null, {
											player: player,
											card: card,
											jiu: true,
										})
									);
								})
							)
								base += 5;
						}
						return base;
					},
					canLink(player, target, card) {
						if (!target.isLinked() && !player.hasSkill("wutiesuolian_skill")) return false;
						if (player.hasSkill("jueqing") || player.hasSkill("gangzhi") || target.hasSkill("gangzhi")) return false;
						let obj = {};
						if (get.attitude(player, target) > 0 && get.attitude(target, player) > 0) {
							if (
								(player.hasSkill("jiu") ||
									player.hasSkillTag("damageBonus", true, {
										target: target,
										card: card,
									})) &&
								!target.hasSkillTag("filterDamage", null, {
									player: player,
									card: card,
									jiu: player.hasSkill("jiu"),
								})
							)
								obj.num = 2;
							if (target.hp > obj.num) obj.odds = 1;
						}
						if (!obj.odds)
							obj.odds =
								1 -
								target.mayHaveShan(
									player,
									"use",
									target.getCards("h", i => {
										return i.hasGaintag("sha_notshan");
									}),
									"odds"
								);
						return obj;
					},
					basic: {
						useful: [5, 3, 1],
						value: [5, 3, 1],
					},
					order(item, player) {
						let res = 3.2;
						if (player.hasSkillTag("presha", true, null, true)) res = 10;
						if (typeof item !== "object" || !game.hasNature(item, "linked") || game.countPlayer(cur => cur.isLinked()) < 2) return res;
						//let used = player.getCardUsable('sha') - 1.5, natures = ['thunder', 'fire', 'ice', 'kami'];
						let uv = player.getUseValue(item, true);
						if (uv <= 0) return res;
						let temp = player.getUseValue("sha", true) - uv;
						if (temp < 0) return res + 0.15;
						if (temp > 0) return res - 0.15;
						return res;
					},
					result: {
						target(player, target, card, isLink) {
							let eff = -1.5,
								odds = 1.35,
								num = 1;
							if (isLink) {
								eff = isLink.eff || -2;
								odds = isLink.odds || 0.65;
								num = isLink.num || 1;
								if (
									num > 1 &&
									target.hasSkillTag("filterDamage", null, {
										player: player,
										card: card,
										jiu: player.hasSkill("jiu"),
									})
								)
									num = 1;
								return odds * eff * num;
							}
							if (
								player.hasSkill("jiu") ||
								player.hasSkillTag("damageBonus", true, {
									target: target,
									card: card,
								})
							) {
								if (
									target.hasSkillTag("filterDamage", null, {
										player: player,
										card: card,
										jiu: player.hasSkill("jiu"),
									})
								)
									eff = -0.5;
								else {
									num = 2;
									if (get.attitude(player, target) > 0) eff = -7;
									else eff = -4;
								}
							}
							if (
								!player.hasSkillTag(
									"directHit_ai",
									true,
									{
										target: target,
										card: card,
									},
									true
								)
							)
								odds -=
									0.7 *
									target.mayHaveShan(
										player,
										"use",
										target.getCards("h", i => {
											return i.hasGaintag("sha_notshan");
										}),
										"odds"
									);
							_status.event.putTempCache("sha_result", "eff", {
								bool: target.hp > num && get.attitude(player, target) > 0,
								card: ai.getCacheKey(card, true),
								eff: eff,
								odds: odds,
							});
							return odds * eff;
						},
					},
					tag: {
						respond: 1,
						respondShan: 1,
						damage(card) {
							if (game.hasNature(card, "poison")) return;
							return 1;
						},
						natureDamage(card) {
							if (game.hasNature(card, "linked")) return 1;
						},
						fireDamage(card, nature) {
							if (game.hasNature(card, "fire")) return 1;
						},
						thunderDamage(card, nature) {
							if (game.hasNature(card, "thunder")) return 1;
						},
						poisonDamage(card, nature) {
							if (game.hasNature(card, "poison")) return 1;
						},
					},
				},
				_priority: 0,
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_yanliang: {
		sunbenSkill: true,
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		filterTarget(card, player, target) {
			return player.canUse("juedou", target);
		},
		filter(event, player) {
			return !player.hasSkill("xu_yanliang_sunben");
		},
		prompt: "视为使用一张【决斗】",
		async content(event, trigger, player) {
			player.useCard({ name: "juedou", isCard: true }, event.target);
			await player.addSkill("xu_yanliang_sunben");
			if (player.countCards("h") > 0) {
				await player.chooseToDiscard("h", true);
			} else return;
			player.draw(2);
		},
		ai: {
			order: 5,
			result: {
				player(player, target) {
					return get.effect(target, { name: "juedou" }, player, player);
				},
			},
		},
		subSkill: {
			sunben: {
				charlotte: true,
				trigger: {
					player: ["loseHpEnd", "damageEnd"],
				},
				forced: true,
				nopop: true,
				async content(event, trigger, player) {
					player.removeSkill("xu_yanliang_sunben");
					game.log(player, "恢复了技能", "#g〖颜良〗");
				},
				sourceSkill: "xu_yanliang",
				_priority: 1,
			},
		},
	},
	xu_wenchou: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		filterTarget: true,
		sunbenSkill: true,
		prompt: "令一名角色摸一张牌并令其使用一张牌",
		filter(event, player) {
			return !player.hasSkill("xu_wenchou_sunben");
		},
		async content(event, trigger, player) {
			await event.target.draw();
			let cards = event.target.getCards("h");
			if (cards.some(card => event.target.hasUseTarget(card, null, true))) {
				await event.target.chooseToUse(true);
			}
			const result = await event.target
				.chooseToUse(
					function (card, player, event) {
						return get.name(card) == "sha";
					},
					"文丑：对" + get.translation(player) + "使用一张【杀】",
					false
				)
				.set("targetRequired", true)
				.set("complexSelect", true)
				.set("filterTarget", function (card, player, target) {
					return target == _status.event.sourcex;
				})
				.set("sourcex", player)
				.forResult();
			if (!result.bool && event.target.countCards("he")) {
				await player.discardPlayerCard(event.target, "he", true, 2);
			}
			await player.addSkill("xu_wenchou_sunben");
		},
		subSkill: {
			sunben: {
				trigger: {
					player: "gainAfter",
					global: "loseAsyncAfter",
				},
				charlotte: true,
				direct: true,
				filter(event, player) {
					return event.getg(player).length >= 2;
				},
				async content(event, trigger, player) {
					player.removeSkill("xu_wenchou_sunben");
					game.log(player, "恢复了技能", "#g〖文丑〗");
				},
			},
		},
		ai: {
			order: 6,
			expose: 0.2,
			result: {
				target: -1,
				player(player, target) {
					if (target.countCards("h") == 0) return 0;
					if (target.countCards("h") == 1) return -0.1;
					if (player.hp <= 2) return -2;
					if (player.countCards("h", "shan") == 0) return -1;
					return -0.5;
				},
			},
			threaten: 1.1,
		},
	},
	xu_shuangxiong: {
		audio: "ext:虚界/audio:2",
		trigger: {
			player: "damageEnd",
			source: "damageSource",
		},
		zhuanhuanji: true,
		forced: true,
		mark: true,
		marktext: "☯",
		intro: {
			content(storage, player) {
				return (storage ? "造成伤害后" : "受到伤害后") + "摸一张牌";
			},
		},
		filter(event, player, name) {
			if (player.storage.xu_shuangxiong) return name == "damageSource";
			return name == "damageEnd";
		},
		async content(event, trigger, player) {
			player.draw();
			player.changeZhuanhuanji(event.name);
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_zhengpian: {
		trigger: {
			global: "damageEnd",
		},
		filter(event, player) {
			if (!event.player.isIn()) return false;
			return event.source != undefined && event.source?.isIn() && player.canCompare(event.source, true);
		},
		logTarget: "source",
		check(event, player) {
			return get.attitude(player, event.source) < 0;
		},
		async content(event, trigger, player) {
			const next = player.chooseToCompare(trigger.source);
			if (!next.fixedResult) {
				next.fixedResult = {};
			}
			next.fixedResult[player.playerid] = get.cards()[0];
			const result = await next.forResult();
			if (result.bool) {
				player.drawTo(player.maxHp);
			} else {
				const result = await player
					.chooseCard("请打出一张牌代替" + cards, "hes", function (card) {
						const player = _status.event.player;
						const mod2 = game.checkMod(card, player, "unchanged", "cardEnabled2", player);
						if (mod2 != "unchanged") return mod2;
						const mod = game.checkMod(card, player, "unchanged", "cardRespondable", player);
						if (mod != "unchanged") return mod;
						return true;
					})
					.set("ai", function (card) {
						const trigger = _status.event.getTrigger();
						const player = _status.event.player;
					})
					.forResult();
				if (result.bool) {
					await player.respond(result.cards);
				}
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_qizuo: {
		enable: "phaseUse",
		usable: 1,
		filter(event, player) {
			return game.hasPlayer(current => lib.skill.xu_qizuo.filterTarget(null, player, current));
		},
		filterTarget(card, player, target) {
			if (!player.storage.xu_qizuo_effect) {
				return true;
			}
			return !player.storage.xu_qizuo_effect[0]?.includes(target) && !player.storage.xu_qizuo_effect[1]?.includes(target);
		},
		async content(event, trigger, player) {
			let num = 2 + Math.min(player.getAllHistory("useSkill", i => i.skill == "xu_qizuo").length, 3),
				cards = get.cards(num, true);
			await player.showCards(cards, get.translation(player) + "发动了〖奇佐〗");
		},
		ai: {
			order: 7,
			result: {
				target(player, target) {
					return -get.attitude(player, target);
				},
			},
			threaten: 1.3,
		},
	},
	xu_shouli: {
		group: ["xu_shouli_enter", "xu_shouli_range"],
		trigger: {
			player: "useCardToPlayered",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			return event.notLink() && [3, 4, 6].some(i => event.target.getEquips(i).length > 0);
		},
		prompt2(event, player) {
			return "弃置" + get.translation(event.target) + "的一张坐骑牌";
		},
		async content(event, trigger, player) {
			const result = await player
				.chooseButton(["是否弃置" + get.translation(trigger.target) + "的一张坐骑牌？", trigger.target.getCards("e", { subtype: ["equip3", "equip4", "equip6"] })])
				// .set("att", get.attitude(player, trigger.player) <=0)
				.set("ai", function (button) {
					const trigger = get.event().getTrigger();
					if (lib.skill.xunshi.isXunshi(trigger.card)) return 114514;
					if (get.tag(trigger.card, "damage")) return 1;
					return 0;
				})
				.forResult();
			if (result.bool) {
				await trigger.target.discard(result.links[0]);
				game.setNature(trigger.card, "thunder");
				trigger.target.addTempSkill("fengyin");
				if (get.subtype(result.links[0]) == "equip3") {
					const stat = player.getStat().card,
						name = trigger.card.name;
					if (typeof stat[name] === "number") {
						stat[name]--;
					}
					trigger.getParent().baseDamage++;
				} else {
					trigger.getParent().effectCount++;
				}
			}
		},
		subSkill: {
			range: {
				mod: {
					inRange(from, to) {
						if (to.getEquip(3) || to.getEquip(4) || to.getEquip(6)) {
							return true;
						}
					},
				},
			},
			enter: {
				audio: "xu_shouli",
				trigger: {
					global: "phaseBefore",
					player: "enterGame",
				},
				forced: true,
				filter(event, player) {
					return event.name != "phase" || game.phaseNumber == 0;
				},
				logTarget: () => game.filterPlayer(),
				// equips: [["heart",5,"chitu"],["diamond",13,"zixin"],["spade",5,"jueying"],["diamond",13,"hualiu"],["club",5,"dilu"],["spade",13,"dawan"],["heart",13,"zhuahuang"],["heart",3,"jingfanma"]],
				async content(event, trigger, player) {
					const cards = Array.from(ui.cardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i)));
					if (!cards) return;
					let cardx = [];
					for (let card of cards) {
						cardx.push(game.createCard2(card));
					}
					await game.cardsGotoPile(cardx, () => {
						return ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length - 1)];
					});
					game.log("牌堆中加入了", cardx);
					const targets = game.filterPlayer();
					while (targets.length) {
						const target = targets.shift();
						let cards = get.cardPile2(function (card) {
							if (get.cardtag(card, "gifts")) {
								return false;
							}
							var type = get.subtype(card);
							if (type != "equip3" && type != "equip4" && type != "equip6") {
								return false;
							}
							return target.canUse(card, target);
						});
						if (!cards) continue;
						/* let cardx = lib.skill.xu_shouli_enter.equips.randomRemove();
            if (!cardx) return
            
            game.log(cards)
            cardx = {
                suit: cardx[0],
                number: cardx[1],
                name: cardx[2],
            };*/
						/*cards = {
                suit: cards[0],
                number: cards[1],
                name: cards[2],
            };*/
						/*if (!_status.xu_shouli_equips) {
                _status.xu_shouli_equips = [];
            }
            _status.xu_shouli_equips.push(card.cardid);*/
						await target.equip(cards, true, "nopopup");
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_hengwu: {
		group: "xu_hengwu_damage",
		mark: true,
		onremove: true,
		intro: {
			markcount: () => Array.from(ui.discardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i))).length,
			content(player) {
				const cards = Array.from(ui.discardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i)));
				return `弃牌堆中有<span class='bluetext'>${get.cnNumber(cards.length)}</span>张坐骑牌`;
			},
		},
		trigger: {
			player: "useCard",
		},
		forced: true,
		filter(event, player) {
			const cards = Array.from(ui.discardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i)));
			return cards.length > 0 && get.type(event.card) != "equip";
		},
		async content(evevnt, trigger, player) {
			const cards = Array.from(ui.discardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i)));
			player.draw(cards.length);
		},
		subSkill: {
			damage: {
				audio: "ext:虚界/audio:2",
				trigger: {
					global: "damageBegin4",
				},
				mod: {
					cardUsable(card) {
						if (get.number(card) === "unsure" || card.cards?.some(card => card.hasGaintag("xu_hengwu"))) {
							return Infinity;
						}
					},
				},
				forced: true,
				filter(event, player) {
					const cards = Array.from(ui.discardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i)));
					const list = cards.map(card => get.color(card)).toUniqued();
					if (event.source == player) return list.length > 1;
					return event.player.hasCard(function (card) {
						return get.type(card, player) == "equip";
					}, "h");
				},
				async content(event, trigger, player) {
					if (trigger.source != undefined && trigger.source == player) {
						const cards = Array.from(ui.discardPile.childNodes).filter(i => ["equip3", "equip4", "equip6"].includes(get.subtype(i)));
						const list = cards.map(card => get.color(card)).toUniqued();
						//     let result = { control: list[0] };
						/* let card=0
        list.map(i => [
                        `${get.translation(i)}：${get.translation(
                            cards.filter(card => {
                                return get.color(card) == i;
                            })
                        )}`,
                    ])
        game.log(list)*/
						const result = await trigger.player
							.chooseControl(list)
							.set("prompt", "横骛：选择一种颜色的坐骑牌加入牌堆")
							.set(
								"choiceList",
								list.map(i => [
									`${get.translation(i)}：${get.translation(
										cards.filter(card => {
											return get.color(card) == i;
										})
									)}`,
								])
							)
							.set("ai", () => {
								return get.event().results;
							})
							.set(
								"results",
								(() => {
									let count = color => cards.filter(card => get.color(card) == color);
									let results = list.sort((a, b) => count(b) - count(a));
									return results[0];
								})()
							)
							.forResult();
						const color = result.control,
							gains = cards.filter(card => get.color(card) == color);
						await game.cardsGotoPile(gains, () => {
							return ui.cardPile.childNodes[get.rand(0, ui.cardPile.childNodes.length - 1)];
						});
						game.log("牌堆中加入了", gains);
						player.popup(color);
						trigger.cancel();
						/*player.when("phaseEnd")
								.then(() => {
									var num = 0;
									player.getHistory("sourceDamage", evt => {						
											num += evt.num;
                                    })
if(num==0){       
const cards=[]                            
let card = get.cardPile(card => {
                if (cards.includes(card)) {
                    return false;
                }
                return card.name == "sha" || get.cardDescription(card, player).includes("【杀】");
            });
            if (card) {
                cards.push(card);
            }else return
            if (cards.length) {
            player.gain(cards, "gain2").gaintag.add('xu_hengwu');
        }else return
    }
})*/
						return;
					}
					const cards = trigger.player.getCards("h");
					const result = await trigger.player
						.chooseCardButton("请使用一张装备牌来防止此伤害", cards)
						.set("filterButton", button => {
							return get.player().hasUseTarget(button.link) && get.type(button.link) == "equip";
						})
						.forResult();
					if (result?.bool && result.links?.length) {
						await trigger.player.chooseUseTarget(result.links[0], true);
						trigger.cancel();
					}
					/*player.when({global:"phaseEnd"})
								.then(() => {
									var num = 0;
									player.getHistory("sourceDamage", evt => {						
											num += evt.num;
                                    })
if(num==0){       
const cards=[]                            
let card = get.cardPile(card => {
                if (cards.includes(card)) {
                    return false;
                }
                return card.name == "sha" || get.cardDescription(card, player).includes("【杀】");
            });
            if (card) {
                cards.push(card);
            }else return
            if (cards.length) {
            player.gain(cards, "gain2").gaintag.add('xu_hengwu');
        }else return
    }
})*/
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_zhuiji: {
		audio: "ext:虚界/audio:2",
		trigger: {
			global: "damageEnd",
		},
		filter(event, player) {
			let cards = player.getCards("hs");
			if (!cards.length) return false;
			return (
				event.player != player &&
				event.player.isIn() &&
				event.player.getHistory("damage").indexOf(event) == 0 &&
				cards.some(card => player.canUse(card, event.player, true, false))
			);
		},
		prompt2(event, player) {
			return "对" + get.translation(event.player) + "使用一张牌";
		},
		async content(event, trigger, player) {
			await player.chooseToUse({
				filterCard(card, player, event) {
					if (get.itemtype(card) != "card" || (get.position(card) != "h" && get.position(card) != "s")) return false;
					const trig = _status.event.getTrigger();
					return trig?.player && player.canUse(card, trig.player, true, false);
				},
				filterTarget: trigger.player,
				prompt2: "使用一张手牌",
				addCount: false,
				ai1(card) {
					return get.order(card);
				},
			});
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_shichou: {
		group: ["xu_shichou_dying", "xu_shichou_damage", "xu_shichou_dy"],
		trigger: {
			player: "damageEnd",
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		filter(event, player) {
			return event.source && event.source != player && !player.getStorage("xu_shichou").includes(event.source);
		},
		mark: true,
		intro: {
			content: "players",
		},
		mod: {
			globalFrom(from, to) {
				if (from.getStorage("xu_shichou").includes(to)) {
					return -Infinity;
				}
			},
			ignoredHandcard(card, player) {
				if (card.hasGaintag("xu_shichou_dying")) return true;
			},
			cardDiscardable(card, player, name) {
				if (name == "phaseDiscard" && card.hasGaintag("xu_shichou_dying")) return false;
			},
			cardUsableTarget(card, player, target) {
				if (player.getStorage("xu_shichou").includes(target)) {
					return true;
				}
			},
		},
		async content(event, trigger, player) {
			player.markAuto(event.name, trigger.source) && player.getStorage("xu_shichou").includes(event.source);
		},
		subSkill: {
			dy: {
				trigger: {
					player: "dying",
				},
				audio: "xu_shichou",
				filter(event, player) {
					return event.source && player.getStorage("xu_shichou").includes(event.source) && !player.storage.xu_shichou_dy;
				},
				forced: true,
				async content(event, trigger, player) {
					const num =
						player.getAllHistory("sourceDamage", evt => {
							return evt.player && evt.player == trigger.source;
						}).length +
						trigger.source.getAllHistory("sourceDamage", evt => {
							return evt.player && evt.player == player;
						}).length;
					let cards = get.cards(num);
					await game.cardsGotoOrdering(cards);
					await player.showCards(cards, get.skillTranslation(event.name));
					cards.reverse();
					for (let i = 0; i < cards.length; i++) {
						//  let result={bool:false};
						const card = cards[i];
						if (get.tag(card, "damage") >= 1 && trigger.source?.isIn() && player.canUse(card, trigger.source)) {
							await player.useCard(card, trigger.source);
						}
						if (!get.tag(card, "damage") && player.isIn() && player.canUse(card, player)) {
							await player.useCard(card, player);
						}
						// if(result.bool)cards.splice(i--,1);
					}
					if (
						trigger.source.getHistory("damage", function (evt) {
							return evt.getParent("xu_shichou_dy") == event && evt._dyinged;
						}).length
					) {
						player.recoverTo(player.maxHp);
						player.storage.xu_shichou_dy = [];
					}
				},
			},
			damage: {
				trigger: {
					target: "useCardToTarget",
					player: "useCardToPlayer",
				},
				usable(skill, player) {
					return player.getDamagedHp();
				},
				filter(event, player, name) {
					if (name == "useCardToPlayer") return player.getStorage("xu_shichou").includes(event.target);
					if (name == "useCardToTarget") return player.getStorage("xu_shichou").includes(event.player);
					return false;
				},
				forced: true,
				async content(event, trigger, player) {
					player.draw();
				},
			},
			dying: {
				trigger: {
					global: "dying",
				},
				audio: "xu_shihchou",
				forced: true,
				filter(event, player) {
					return player.getStorage("xu_shichou").includes(event.player);
				},
				async content(event, trigger, player) {
					player.unmarkAuto("xu_shichou", trigger.player);
					player.draw(Math.max(1, player.getDamagedHp())).gaintag = [event.name];
				},
			},
		},
		ai: {
			maixie: true,
			maixie_hp: true,
			threaten: 1.3,
		},
	},
	xu_jinao: {
		trigger: {
			player: "useCardAfter",
		},
		audio: "ext:虚界/audio:2",
		usable: 1,
		async content(event, trigger, player) {
			if (player.countCards("h")) {
				await player.recast(player.getCards("h", lib.filter.cardRecastable));
			} else {
				player.loseHp();
				player.draw(3);
				event.type = "lose";
			}
			switch (get.color(trigger.card)) {
				case "red":
					if (lib.config.extension_虚界_xu_yuanshao == "false") {
						player.addTempSkill("xu_jinao_add");
						return;
					}
					for (const phase of lib.phaseName) {
						const evt = event.getParent(phase);
						if (evt?.name === phase) {
							player.addTempSkill("xu_jinao_add", phase + "After");
						}
					}
					break;
				case "black":
					if (event.type == "lose") {
						event.cards = [1, 2, 3];
					} else {
						event.cards = player
							.getHistory("lose", evt => evt.getParent(3) == event)
							.reduce((list, evt) => {
								list.addArray(evt.cards);
								return list;
							}, []);
					}
					const result = await player
						.chooseTarget(`矜傲：弃置一名其他角色的${get.cnNumber(event.cards.length)}张牌`, (card, player, target) => {
							return target.countDiscardableCards(player, "he") && player != target;
						})
						.set("ai", target => {
							const player = get.player();
							return -get.attitude(player, target);
						})
						.forResult();
					if (result.bool) {
						await player.discardPlayerCard(event.cards.length, "he", result.targets[0], true);
						break;
					}
			}
		},
		subSkill: {
			add: {
				mark: true,
				intro: {
					content() {
						if (lib.config.extension_虚界_xu_yuanshao == "false") return "本回合造成伤害+1";
						return "本阶段造成伤害+1";
					},
				},
				forced: true,
				locked: false,
				charlotte: true,
				trigger: {
					source: "damageBegin",
				},
				async content(event, trigger, player) {
					trigger.num++;
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_wanren: {
		trigger: {
			player: "phaseJieshu",
		},
		audio: "ext:虚界/audio:2",
		getcards: () => get.discarded().filterInD("d"),
		filter(event, player) {
			return get.info("xu_wanren").getcards().length;
		},
		async content(event, trigger, player) {
			let cards = get.info("xu_wanren").getcards();
			await player.showCards(cards, get.skillTranslation(event.name));
			cards.reverse();
			const suits = cards.map(card => get.suit(card));
			let size = suits.length;
			let test = [];
			let arr = [];
			let num = 1;
			for (let i = 0; i < size; i++) {
				for (let j = i + 1; j < size; j++) {
					if (suits[i] == suits[j]) {
						suits.splice(j, 1);
						size--;
						j--;
						num++;
					}
				}
				test[i] = num;
				num = 1;
				arr[i] = suits[i];
			}
			let suit = 0;
			for (let i = 0; i < size; i++) {
				game.log("花色：" + get.translation(arr[i]) + "，个数：" + test[i]);
				if (test[i] > 1) {
					suit += Math.floor(test[i] / 2);
				}
			}
			if (suit > 0) {
				if (suit > game.players.length) suit = game.players.length;
				const result = await player
					.chooseTarget(`万仞：对至多${get.cnNumber(suit)}名角色造成一点伤害`, [1, suit], true)
					.set("ai", target => get.damageEffect(target, get.player(), get.player()))
					.forResult();
				if (result?.bool) {
					for (let i = 0; i < result.targets.length; i++) {
						result.targets[i].damage();
					}
				}
			}
			game.log(suit);
			/*let suit=[]
const suits = cards.map(card => get.suit(card))
/*suits.forEach(i=>{
if(suits.indexOf(i)!==suits.lastIndexOf(i)&&suit.lastIndexOf(i)===-1)suit.push(i)
})
let list=[]
for(i=0;i<suits.length;i++){
if(suits.indexOf(i)!==suits.lastIndexOf(i))list.push(suits[i])
}
game.log(list)*/
			//const suits = cards.map(card => get.suit(card)).toUniqued();
			//game.log(suits)
		},
		ai: {
			threaten: 1.6,
		},
	},
	xu_zhengfeng: {
		audio: "ext:虚界/audio:2",
		enable: "phaseUse",
		trigger: {
			global: "roundStart",
		},
		usable: 1,
		filterTarget(card, player, target) {
			return player.canCompare(target);
		},
		selectTarget: [1, Infinity],
		multitarget: true,
		multiline: true,
		filter(event, player) {
			return game.hasPlayer(current => {
				return player.canCompare(current);
			});
		},
		async cost(event, trigger, player) {
			if (lib.config.extension_虚界_xu_xin_yuanshao == "false") {
				event.result = await player
					.chooseTarget("争锋：请选择至少一人进行拼点", [1, Infinity], (card, player, target) => {
						return player.canCompare(target);
					})
					.set("ai", target => {
						const player = get.player();
						return get.effect(target, "xu_zhengfeng", player, player);
					})
					.forResult();
			} else return;
		},
		async content(event, trigger, player) {
			const targets = event.targets || event.targets[0];
			const result = await player.chooseToCompare(targets).setContent("chooseToCompareMeanwhile").forResult();
			if (result.winner) {
				const choiceList = ["你视为对赢的角色使用一张【杀】", "赢的角色视为对所有没赢的角色使用一张【杀】"];
				const choices = ["选项一", "选项二", "cancel2"];
				if (player == result.winner) {
					choiceList[0] = '<span style="opacity:0.5">' + choiceList[0] + "</span>";
					choices.remove("选项一");
				}
				if (player == result.winner && lib.config.extension_虚界_xu_xin_yuanshao == "false") {
					delete player.getStat("skill")[event.name];
					game.log(player, "重置了〖争锋〗");
				}
				const result1 = await player
					.chooseControl()
					.set("controls", choices)
					.set("choiceList", choiceList)
					.set("prompt", "请选择一项")
					.set("pindianWinner", result.winner)
					.set("pindianTargets", targets.slice())
					.set("ai", () => {
						const evt = _status.event;
						const p = evt.player;
						const winner = evt.pindianWinner;
						const sha = { name: "sha", isCard: true };
						const opt1 = winner && p.canUse(sha, winner, false) ? get.effect(winner, sha, p, p) : -Infinity;
						const losers = [...(evt.pindianTargets || []), p].filter(t => t && t !== winner && t.isIn());
						let opt2 = 0;
						for (const l of losers) {
							if (winner && winner.canUse(sha, l, false)) {
								opt2 += get.effect(l, sha, winner, p);
							}
						}
						if (opt1 <= 0 && opt2 <= 0) return "cancel2";
						return opt1 >= opt2 ? "选项一" : "选项二";
					})
					.forResult();
				if (result1.control == "cancel2") return;
				if (result1.control == "选项一") {
					const sha = new lib.element.VCard({ name: "sha", isCard: true });
					if (player.canUse(sha, result.winner, false)) {
						await player.useCard(sha, result.winner, false);
					}
				} else {
					targets.push(player);
					const loser = targets.remove(result.winner),
						sha = new lib.element.VCard({ name: "sha", isCard: true });
					await result.winner.useCard(sha, loser, false);
				}
			}
			if (player.hasHistory("sourceDamage", evt => evt.getParent(3) == event)) {
				const target = game.filterPlayer(function (current) {
					return current.hasHistory("damage", function (evt) {
						return evt.getParent(3) == event;
					});
				});
				await player.draw(target.length);
			}
		},
		ai: {
			order: 8,
			result: {
				target: -1,
			},
		},
	},
	xu_zhuni: {
		audio: "ext:虚界/audio:2",
		getCards() {
			const cards = game
				.getGlobalHistory("everything", evt => {
					if (!evt.cards || !evt.cards.someInD("d")) {
						return false;
					}
					if (evt.name == "lose") {
						return evt.position == ui.discardPile;
					}
					if (evt.name != "cardsDiscard") {
						return false;
					}
					const evtx = evt.getParent();
					if (evtx.name != "orderingDiscard") {
						return false;
					}
					const evt2 = evtx.relatedEvent || evtx.getParent();
					return evt2 && evt2.name != "useCard";
				})
				.map(evt => evt.cards.filterInD("d"))
				.flat()
				.reverse();
			return cards;
		},
		trigger: {
			global: "useCardToPlayer",
		},
		filter(event, player) {
			if (event.targets.length == 1) return get.info("xu_zhuni").getCards().length && event.target.countDiscardableCards(event.target, "he") && event.card.name == "sha";
			return event.isFirstTarget && event.card.name == "sha";
		},
		check(event, player) {
			return get.attitude(player, event.player) > 0;
		},
		usable: 1,
		prompt2(event, player) {
			let str = "<br>注：点击确定后再点击取消发动上述效果";
			let str1 = "弃置" + get.translation(event.targets) + "的" + get.cnNumber(get.info("xu_zhuni").getCards().length) + "张牌";
			if (event.targets.length > 1) {
				return str1 + str;
			} else return str1;
		},
		async content(event, trigger, player) {
			if (player == trigger.player && lib.config.extension_虚界_xu_xin_yuanshao == "false") {
				player.restoreSkill(event.name);
				game.log(player, "重置了〖诛逆〗");
			}
			if (trigger.targets.length == 1) {
				trigger.target.chooseToDiscard("he", get.info("xu_zhuni").getCards().length, true);
				return;
			}
			const result = await player
				.chooseTarget("请选择一个角色令其成为唯一目标", (card, player, target) => {
					return get.event().getTrigger().targets.includes(target);
				})
				.set("ai", target => {
					const trigger = get.event().getTrigger();
					const player = get.player();
					const eff = -get.effect(target, trigger.card, trigger.player, player);
					if (trigger.card.name == "wugu" && eff == 0 && get.attitude(player, target) < 0) {
						return 0.01;
					}
					return eff;
				})
				.forResult();
			if (result.bool) {
				const targets = trigger.targets.remove(result.targets[0]);
				game.log(targets);
				trigger.getParent().excluded.addArray(targets);
				trigger.untrigger();
				trigger.targets.push(result.targets[0]);
			} else {
				for (let i of trigger.targets) {
					i.chooseToDiscard("he", get.info("xu_zhuni").getCards().length, true);
				}
				return;
			}
			if (trigger.excluded.length > 0) {
				let num;
				if (lib.config.extension_虚界_xu_xin_yuanshao == "false") {
					num = trigger.getParent().excluded.length;
				} else num = Math.min(trigger.getParent().excluded.length, 2);
				trigger.getParent().effectCount += num;
			} else {
				const targets = trigger.targets.remove(result.targets[0]);
				for (let i of targets) {
					i.chooseToDiscard("he", get.info("xu_zhuni").getCards().length, true);
				}
			}
		},
		ai: {
			effect: {
				target_use(card, player, target) {
					if (get.tag(card, "multineg")) {
						return "zeroplayertarget";
					}
					if (get.tag(card, "multitarget")) {
						var info = get.info(card);
						if (info.selectTarget == -1 && !info.multitarget) {
							return [1, Math.min(3, 1 + target.maxHp - target.hp)];
						}
					}
				},
			},
		},
	},
	xu_xueyi: {
		mode: "identity",
		round: 1,
		audio: "luanji",
		enable: "phaseUse",
		filterTarget: true,
		selectTarget: -1,
		multitarget: true,
		multiline: true,
		zhuSkill: true,
		async content(event, trigger, player) {
			player.chat(["全都去死吧", "弓箭手，准备放箭"].randomGet());
			event.targets.remove(player);
			await player.useCard({ name: "wanjian" }, event.targets);
		},
		ai: {
			order: 7,
			result: {
				target(player, target) {
					return -get.attitude(player, target);
				},
			},
			threaten: 1.3,
		},
	},
	xu_shouji: {
		group: "xu_shouji_compare",
		trigger: {
			player: ["phaseZhunbei", "phaseJieshu"],
		},
		audio: "ext:虚界/audio:2",
		forced: true,
		async content(event, trigger, player) {
			const result = (await player.draw().forResult()).cards;
			if (!result.length) return;
			await player.showCards(result[0]);
			if (get.type(result[0]) == "equip") {
				await player.useCard(result[0], player);
				player.loseHp();
			} else {
				player.recover();
			}
		},
		subSkill: {
			compare: {
				/*getCards() {
        let cards = game.getGlobalHistory('cardMove', evt => {
            if (evt.type != "compare") { return true }
            let evtx = evt.getParent()?.relatedEvent;
            return evtx?.name == "judge";
        }).map(evt => evt.getd()).flat();
        return [...new Set(cards)].filterInD('d');
    },*/
				audio: "xu_shouji",
				trigger: {
					player: "loseAfter",
					global: ["cardsDiscardAfter", "loseAsyncAfter", "equipAfter"],
				},
				forced: true,
				filter(event, player) {
					if (event.getParent(2).name == "chooseToCompare") return false;
					if (event.name != "cardsDiscard") {
						return event.getd(player, "cards2").length > 0;
					} else {
						if (event.cards.filterInD("d").length <= 0) {
							return false;
						}
						const evt = event.getParent();
						if (evt.name != "orderingDiscard") {
							return false;
						}
						const evtx = evt.relatedEvent || evt.getParent();
						if (evtx.player != player) {
							return false;
						}
						return player.hasHistory("lose", evtxx => {
							return evtx == (evtxx.relatedEvent || evtxx.getParent());
						});
					}
					/*  if(event.position !== ui.discardPile) {
                    return false;
                }  
     //   return event.type!='compare'&&event.cards//?.someInD("d")*/
				},
				async content(event, trigger, player) {
					const card = trigger.cards;
					await game.cardsGotoPile(card);
					game.log(player, "将", card, "置于牌堆底");
					const cards = get.bottomCards(player.hp, true);
					const result = await player
						.chooseToMove("〖守稽〗：将牌按顺序置于牌堆底(左为底)", true)
						.set("list", [["牌堆底", cards]])
						.set("processAI", function (list) {
							const cards = list[0][1].slice(0);
							return [cards];
						})
						.forResult();
					if (result.bool) {
						let cards = result.moved[0];
						while (cards.length) {
							await game.cardsGotoPile(cards.pop().fix());
						}
					}
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_jinv: {
		forced: true,
		group: ["xu_jinv_compare", "xu_jinv_number", "xu_jinv_sha"],
		trigger: {
			player: "useCardToPlayer",
			target: "useCardToTarget",
		},
		audio: "ext:虚界/audio:2",
		usable(player, skill) {
			if (lib.config.extension_虚界_xu_xin_wanglang == "false") return Infinity;
			return 1;
		},
		forced: true,
		filter(event, player, name) {
			if (name == "useCardToPlayer" && lib.config.extension_虚界_xu_xin_wanglang == "false") return player.canCompare(event.target) && event.card && ["sha", "juedou"].includes(event.card.name);
			if (name == "useCardToTarget" && lib.config.extension_虚界_xu_xin_wanglang == "false") return player.canCompare(event.player) && event.card && ["sha", "juedou"].includes(event.card.name);
			if (name == "useCardToPlayer") return player.canCompare(event.target) && event.card && event.card.name == "sha";
			if (name == "useCardToTarget") return player.canCompare(event.player) && event.card && event.card.name == "sha";
			return false;
		},
		async content(event, trigger, player) {
			if (event.triggername == "useCardToPlayer") {
				const result = await player.chooseToCompare(trigger.target).forResult();
				if (result.bool) {
					const result1 = await trigger.target
						.chooseControl("失去一点体力", "减一点上限")
						.set("prompt", "〖激衄〗：请选择一项")
						.set("ai", function () {
							const p = _status.event.player;
							if (p.maxHp > 4 || p.hp < 2) {
								return "减一点上限";
							} else return "失去一点体力";
						})
						.forResult();
					if (result1.control == "失去一点体力") {
						trigger.target.loseHp();
					} else {
						trigger.target.loseMaxHp();
					}
				} else {
					const result1 = await player
						.chooseControl("失去一点体力", "减一点上限")
						.set("prompt", "〖激衄〗：请选择一项")
						.set("ai", function () {
							const p = _status.event.player;
							if (p.maxHp > 4 || p.hp < 2) {
								return "减一点上限";
							} else return "失去一点体力";
						})
						.forResult();
					if (result1.control == "失去一点体力") {
						player.loseHp();
					} else {
						player.loseMaxHp();
					}
					return;
				}
			} else {
				const result = await player.chooseToCompare(trigger.player).forResult();
				if (result.bool) {
					const result1 = await trigger.player
						.chooseControl("失去一点体力", "减一点上限")
						.set("prompt", "激衄：请选择一项")
						.set("ai", function () {
							const p = _status.event.player;
							if (p.maxHp > 4 || p.hp < 2) {
								return "减一点上限";
							} else return "失去一点体力";
						})
						.forResult();
					if (result1.control == "失去一点体力") {
						trigger.player.loseHp();
					} else {
						trigger.player.loseMaxHp();
					}
				} else {
					const result1 = await player
						.chooseControl("失去一点体力", "减一点上限")
						.set("prompt", "激衄：请选择一项")
						.set("ai", function () {
							const p = _status.event.player;
							if (p.maxHp > 4 || p.hp < 2) {
								return "减一点上限";
							} else return "失去一点体力";
						})
						.forResult();
					if (result1.control == "失去一点体力") {
						player.loseHp();
					} else {
						player.loseMaxHp();
					}
				}
			}
		},
		subSkill: {
			sha: {
				trigger: {
					player: "damageBegin2",
					source: "damageBegin1",
				},
				forced: true,
				filter(event, player) {
					return event.card && ["sha", "juedou"].includes(event.card.name) && lib.config.extension_虚界_xu_xin_wanglang == "false";
				},
				async content(event, trigger, player) {
					trigger.cancel();
				},
			},
			compare: {
				audio: "xu_jinv",
				enable: "chooseCard",
				check(event, player) {
					var player = _status.event.player;
					return !player.hasCard(function (card) {
						var val = get.value(card);
						return val < 0 || (val <= 4 && (get.number(card) >= 11 || get.type(card) == "equip"));
					}, "h")
						? 20
						: 0;
				},
				filter(event) {
					return event.type == "compare" && !event.directresult;
				},
				onCompare(player) {
					return game.cardsGotoOrdering(get.bottomCards()).cards;
				},
				ai: {
					forceWin: true,
					skillTagFilter(player, tag, arg) {
						return arg.card && get.type(arg.card, false) == "equip";
					},
				},
			},
			number: {
				trigger: {
					player: "compare",
					target: "compare",
				},
				filter(event, player) {
					if (event.player == player) {
						return !event.iwhile && get.type(event.card1) == "equip"; //&&event.card1.vanishtag.includes('tianbian');
					} else {
						return get.type(event.card2) == "equip"; //&&event.card2.vanishtag.includes('tianbian');
					}
				},
				silent: true,
				async content(event, trigger, player) {
					game.log(player, "拼点牌点数视为", "#yK");
					if (player == trigger.player) {
						trigger.num1 = 13;
					} else {
						trigger.num2 = 13;
					}
				},
				sub: true,
				forced: true,
				popup: false,
				_priority: 1,
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_luanlve: {
		trigger: { global: "damageEnd" },
		filter(event, player) {
			const card = get.autoViewAs({ name: "chenghuodajie" }, "unsure");
			return player.countCards("hes") && event.player.isIn() && [event.player, _status.currentPhase].some(i => i?.isIn?.() && lib.filter.filterTarget(card, player, i));
		},
		direct: true,
		async content(event, trigger, player) {
			const name = event.name + "_backup";
			game.broadcastAll(
				(targets, name) => {
					lib.skill[name].viewAs = { name: "chenghuodajie" };
					lib.skill[name]._targets = targets;
				},
				[trigger.player, _status.currentPhase],
				name
			);
			const next = player
				.chooseToUse()
				.set("openskilldialog", "乱掠：你可以将一张牌当做【趁火打劫】使用")
				.set("_backupevent", name)
				.set("norestore", true)
				.set("custom", {
					add: {},
					replace: { window() {} },
				})
				.set("logSkill", event.name);
			next.backup(name);
			const result = await next.forResult();
			if (!result || !result.bool) {
				return;
			}
			const targets = game.filterPlayer(current => {
				return current.hasHistory("lose", evtx => evtx.getParent(2).name == "chenghuodajie" && evtx.getParent(5) == event);
			});
			if (targets.length) {
				for (let target of targets.sortBySeat()) {
					target.addTempSkill("xu_luanlve_debuff");
					target.addMark("xu_luanlve_debuff", 1, false);
				}
			}
		},
		subSkill: {
			debuff: {
				trigger: { player: "damageBegin3" },
				charlotte: true,
				onremove: true,
				silent: true,
				async content(event, trigger, player) {
					const num = player.countMark(event.name);
					trigger.num += num;
				},
				intro: {
					content: "本回合受到伤害时，此伤害+#",
				},
			},
			backup: {
				audio: "ext:虚界/audio:3",
				filterCard: true,
				position: "hes",
				filterTarget(card, player, target) {
					return (lib.skill?.xu_luanlve_backup?._targets || []).includes(target) && lib.filter.filterTarget.apply(this, arguments);
				},
				viewAs: { name: "chenghuodajie" },
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_xiongni: {
		trigger: {
			global: "loseEnd",
		},
		audio: "ext:虚界/audio:3",
		forced: true,
		filter(event, player) {
			if (player == event.player) return false;
			return !player.storage["xu_xiongni_effect"] || !player.storage["xu_xiongni_effect"].includes(event.player);
		},
		async content(event, trigger, player) {
			player.addTempSkill(event.name + "_effect", "roundStart");
			if (!player.storage[event.name + "_effect"].includes(trigger.player)) player.storage[event.name + "_effect"].push(trigger.player);
			player.update();
			if (player.countCards("h") >= trigger.player.countCards("h")) {
				await trigger.player.damage();
			} else {
				await player.loseHp();
				await player.gainPlayerCard(trigger.player, "he", true);
			}
		},
		subSkill: {
			effect: {
				mark: true,
				intro: {
					content: "players",
				},
				charlotte: true,
				init(player, skill) {
					player.storage[skill] = [];
				},
				onremove(player, skill) {
					delete player.storage[skill];
				},
				sub: true,
				sourceSkill: "xu_xiongni",
				_priority: 0,
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_moufei: {
		forced: true,
		locked: false,
		trigger: {
			global: "phaseBefore",
			player: "enterGame",
		},
		audio: "ext:虚界/audio:2",
		derivation: "yjqingzheng",
		filter(event, player) {
			if (!game.countPlayer(current => current != player)) {
				return false;
			}
			return event.name != "phase" || game.phaseNumber == 0;
		},
		async content(event, trigger, player) {
			let num = Math.min(2, game.players.length);
			const result = await player
				.chooseTarget(num, "请选择〖谋废〗的目标", lib.translate.xu_moufei_info, true, function (card, player, target) {
					return target != player;
				})
				.set("ai", function (target) {
					let att = get.attitude(_status.event.player, target);
					if (att > 0) {
						return att + 1;
					}
					if (att == 0) {
						return Math.random();
					}
					return att;
				})
				.forResult();
			const [target, target1] = result.targets;
			await target.gainMaxHp();
			player.gainMaxHp();
			await target.recover();
			player.recover();
			let list = [];
			for (let i = 1; i < 6; i++) {
				if (player.hasEnabledSlot(i)) list.push("equip" + i);
			}
			if (!list) return;
			const tar = [player, target1];
			for (const target of tar) {
				if (player.storage[event.name]) {
					await target.disableEquip(player.storage[event.name]);
					break;
				}
				const result1 = await target
					.chooseControl(list)
					.set("prompt", "请废除一个装备栏")
					.set("ai", () => {
						return _status.event.list.randomGet();
					})
					.set("list", list)
					.forResult();
				await target.disableEquip(result1.control);
				player.storage[event.name] = result1.control;
			}
			const skills = target1.getSkills();
			if (get.translation(skills).includes("清正")) {
				await target1.draw(3);
			} else {
				await target1.addSkill("yjqingzheng");
			}
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_daojue: {
		forced: true,
		mod: {
			targetInRange(card, player, target) {
				if (target.hp >= player.hp || target.hasDisabledSlot()) {
					return true;
				}
			},
			cardUsableTarget(card, player, target) {
				if (target.hp >= player.hp || target.hasDisabledSlot()) {
					return Infinity;
				}
			},
		},
	},
	xu_zhangmu: {
		trigger: {
			player: "useCardAfter",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let list = [];
			player.getHistory("useCard", function (evt) {
				if (event.card != evt.card) {
					list.push(get.type2(evt.card));
				}
			});
			return !list.includes(get.type2(event.card));
		},
		async content(event, trigger, player) {
			player.draw().set("bottom", true);
			_status.currentPhase.draw();
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_zhongji: {
		init(player, skill) {
			player.storage[skill] = [];
		},
		audio: "ext:虚界/audio:2",
		mark: true,
		intro: {
			content(storage) {
				if (storage != undefined) return get.translation(storage);
				return "无";
			},
		},
		enable: "phaseUse",
		filter(event, player) {
			const cards = player.getCards("h");
			const color = get.color(cards);
			if (player.storage["xu_zhongji"].includes(color)) return false;
			return player.storage["xu_zhongji"].length < 2 && lib.skill.bingyi.filterx(event, player) && player.countCards("h");
		},
		async content(event, trigger, player) {
			const cards = player.getCards("h");
			const color = get.color(cards);
			player.when(["phaseUseBefore", "phaseAfter"]).then(() => {
				player.storage["xu_zhongji"] = [];
				player.update();
			});
			if (!player.storage[event.name].includes(color)) {
				player.storage[event.name].add(color);
				player.updateMarks();
				const num = player.getCards("h").length;
				await player.draw(num);
				await player.chooseToDiscard(num, true);
				const choiceList = ["弃置一名角色" + get.cnNumber(num) + "张牌", "摸两张牌并跳过本回合弃牌阶段"];
				const result1 = await player
					.chooseControl("选项一", "选项二", "cancel2")
					.set("choiceList", choiceList)
					//.set("prompt", get.prompt(event.name.slice(0, -5)))
					.set("ai", () => {
						const player = get.player();
						const choices = get.event().controls.slice().remove("cancel2");
						const eff = get.recoverEffect(player, player, player);
						if (eff <= 0) {
							choices.remove("选项一");
						}
						if (!choices.length) {
							return "cancel2";
						}
						return choices.randomGet();
					})
					.forResult();
				const control = result1.control;
				if (control == "选项一") {
					const result = await player
						.chooseTarget("螽集：弃置一名角色的" + get.cnNumber(num) + "张牌", (card, player, target) => {
							return target.countDiscardableCards(player, "he");
						})
						.set("ai", target => {
							return -get.attitude(_status.event.player, target);
						})
						.forResult();
					if (result?.bool) {
						await player.discardPlayerCard(result.targets[0], "he", num, true);
					}
				}
				if (control == "选项二") {
					await player.draw(2);
					player.skip("phaseDiscard");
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
	xu_lvecheng: {
		unique: true,
		limited: true,
		skillAnimation: true,
		animationColor: "fire",
		trigger: {
			player: "phaseZhunbeiBegin",
		},
		audio: "ext:虚界/audio:2",
		filter(event, player) {
			let card = [];
			player.getAllHistory("lose", evt => {
				if (evt.type != "discard") return false;
				for (let i of evt.cards2) {
					card.add(i);
				}
			});
			return card.length > 0;
		},
		prompt2(event, player) {
			let card = [];
			player.getAllHistory("lose", evt => {
				if (evt.type != "discard") return false;
				for (let i of evt.cards2) {
					card.add(i);
				}
			});
			return "获得 " + get.translation(card);
		},
		async content(event, trigger, player) {
			let card = [];
			player.getAllHistory("lose", evt => {
				if (evt.type != "discard") return false;
				for (let i of evt.cards2) {
					card.add(i);
				}
			});
			if (!card) return;
			/*player.addGaintag(card,'xu_lvecheng')
const cards = ["cardPile", "discardPile"].map(pos => Array.from(ui[pos].childNodes)).flat();
        const sishiList = [];
        const isSishi =  card => card.hasGaintag('xu_lvecheng')
        const lose_list = [],
            players = game.filterPlayer();
        players.forEach(current => {
            const pos = "ej" + (current !== player ? "h" : "");
            const sishis = current.getCards(pos,isSishi );
            if (sishis.length > 0) {
                current.$throw(sishis);
                lose_list.push([current, sishis]);
                sishiList.addArray(sishis);
            }
        });
        if (lose_list.length) {
            await game.loseAsync({ lose_list }).setContent("chooseToCompareLose");
            await game.delayx();
        }
        sishiList.addArray(cards.filter(isSishi));
        game.log(sishiList)*/
			await player.gain(card, "gain2");
			player.addGaintag(card, "xu_shiyong_lvecheng");
			player.addTempSkill("xu_shiyong_lvecheng");
			player.when("phaseAfter").then(() => {
				const targets = game.filterPlayer(current => {
					return current.hasHistory("damage", evt => evt.source == player);
				});
				const num = player.getHistory("sourceDamage").length;
				if (!targets) return;
				for (const target of targets) {
					target.randomDiscard(num);
					if (lib.config.extension_虚界_xu_zhangmancheng == "false") {
						target.damage("thunder", num);
					} else target.damage("thunder");
				}
			});
			player.awakenSkill(event.name);
		},
		ai: {
			order: 5.5,
			result: {
				player: 1,
			},
		},
	},
	xu_shiyong_lvecheng: {
		onremove(player, skill) {
			player.removeGaintag(skill);
		},
		mod: {
			cardUsable(card) {
				if (get.number(card) === "unsure" || card.cards?.some(card => card.hasGaintag("xu_shiyong_lvecheng"))) return Infinity;
			},
		},
	},
	xu_feibai: {
		audio: "ext:虚界/audio:2",
		enable: ["chooseToUse", "chooseToRespond"],
		mark: true,
		marktext: "白",
		intro: {
			name: "飞白",
			markcount(storage, player) {
				return player.storage.xu_feibai || 1;
			},
			content(storage, player) {
				const need = player.storage.xu_feibai || 1;
				const used = player.getStorage("xu_feibai_bp");
				const usedStr = used.length ? used.map(n => `【${get.translation(n)}】`).join("") : "无";
				return `本次发动需将至少${need}张手牌置于牌堆顶<br>本回合已使用牌名：${usedStr}`;
			},
		},
		init(player) {
			if (typeof player.storage.xu_feibai !== "number" || player.storage.xu_feibai < 1) {
				player.storage.xu_feibai = 1;
				player.syncStorage("xu_feibai");
			}
			player.markSkill("xu_feibai");
		},
		onremove(player) {
			delete player.storage.xu_feibai;
			delete player.storage.xu_feibai_bp;
			player.unmarkSkill("xu_feibai");
		},
		getUsableList(event, player) {
			const need = player.storage.xu_feibai || 1;
			if (player.countCards("h") < need) return [];
			const used = player.getStorage("xu_feibai_bp");
			return get
				.inpileVCardList(info => !used.includes(info[2]) && get.type(info[2]) != "equip")
				.filter(card => {
					const vcard = get.autoViewAs({ name: card[2], nature: card[3] }, "unsure");
					if (!event.filterCard(vcard, player, event)) return false;
					if (event.type == "phase" && !player.hasUseTarget(vcard)) return false;
					return true;
				});
		},
		hiddenCard(player, name) {
			const need = player.storage.xu_feibai || 1;
			if (player.countCards("h") < need) return false;
			if (get.type(name) == "equip") return false;
			return !player.getStorage("xu_feibai_bp").includes(name);
		},
		filter(event, player) {
			return get.info("xu_feibai").getUsableList(event, player).length > 0;
		},
		chooseButton: {
			dialog(event, player) {
				const list = get.info("xu_feibai").getUsableList(event, player);
				return ui.create.dialog("飞白", [list, "vcard"]);
			},
			check(button) {
				const player = get.player();
				const parent = _status.event.getParent();
				const card = { name: button.link[2], nature: button.link[3], isCard: true };
				if (parent?.type != "phase") return 1;
				return player.getUseValue(card);
			},
			backup(links, player) {
				const need = player.storage.xu_feibai || 1;
				return {
					audio: "xu_feibai",
					filterCard: true,
					check(card) {
						return 8 - get.value(card);
					},
					viewAs: {
						name: links[0][2],
						nature: links[0][3],
						suit: "none",
						number: null,
						isCard: true,
					},
					selectCard: [need, Infinity],
					position: "h",
					popname: true,
					ignoreMod: true,
					async precontent(event, trigger, player) {
						const cards = event.result.cards.slice();
						game.log(player, "将", cards, "置于牌堆顶");
						player.storage.xu_feibai = (player.storage.xu_feibai || 1) + 1;
						player.syncStorage("xu_feibai");
						player.markAuto("xu_feibai_bp", event.result.card.name);
						player.markSkill("xu_feibai");
						event.result.cards = [];
						const loseEvt = player.loseToDiscardpile(cards, ui.cardPile, "visible", "insert");
						loseEvt.log = false;
						await loseEvt;
					},
				};
			},
			prompt(links, player) {
				const need = player.storage.xu_feibai || 1;
				return `将至少${get.cnNumber(need)}张手牌置于牌堆顶并视为使用或打出【${get.translation(links[0][3] || "")}${get.translation(links[0][2])}】`;
			},
		},
		group: "xu_feibai_clear",
		subSkill: {
			clear: {
				charlotte: true,
				silent: true,
				forced: true,
				popup: false,
				trigger: {
					global: ["phaseAfter", "phaseBefore"],
				},
				async content(event, trigger, player) {
					delete player.storage.xu_feibai_bp;
					player.storage.xu_feibai = 1;
					player.syncStorage("xu_feibai");
					player.markSkill("xu_feibai");
				},
				sub: true,
				sourceSkill: "xu_feibai",
			},
		},
		ai: {
			order: 8,
			respondSha: true,
			fireAttack: true,
			respondShan: true,
			skillTagFilter(player, tag) {
				const need = player.storage.xu_feibai || 1;
				if (player.countCards("h") < need) return false;
				if (tag == "respondSha") return !player.getStorage("xu_feibai_bp").includes("sha");
				if (tag == "respondShan") return !player.getStorage("xu_feibai_bp").includes("shan");
				return true;
			},
			result: {
				player: 1,
			},
		},
	},
	xu_jiaowei: {
		trigger: {
			global: ["loseAfter", "equipAfter", "addJudgeAfter", "gainAfter", "loseAsyncAfter", "addToExpansionAfter"],
		},
		audio: "ext:虚界/audio:2",
		frequent: true,
		mark: true,
		marktext: "焦",
		intro: {
			name: "焦尾",
			content(storage) {
				if (Array.isArray(storage) && storage.length) {
					return "本回合已记录离开牌数：" + storage.join("、");
				}
				return "本回合暂未记录牌数";
			},
		},
		onremove(player) {
			delete player.storage.xu_jiaowei;
			player.unmarkSkill("xu_jiaowei");
		},
		getLostHandCards(event) {
			if (event.getParent().name == "useCard") return [];
			const cards = [];
			if (event.getl) {
				for (const current of game.filterPlayer()) {
					const hs = event.getl(current)?.hs || [];
					for (const c of hs) {
						if (!current.getCards("h").includes(c) && get.position(c, true) != "o") {
							cards.add(c);
						}
					}
				}
			}
			return cards;
		},
		filter(event, player) {
			return get.info("xu_jiaowei").getLostHandCards(event).length > 0;
		},
		preHidden: true,
		async content(event, trigger, player) {
			const cards = get.info("xu_jiaowei").getLostHandCards(trigger);
			if (!cards.length) return;
			const lostCount = cards.length;
			player.addTempSkill("xu_jiaowei_mark", "phaseAfter");
			const result = await player
				.chooseButton(["焦尾：获得其中一张牌", cards], true)
				.set("ai", button => get.value(button.link))
				.forResult();
			if (result.bool && result.links?.length) {
				await player.gain(result.links[0], "gain2");
				const recorded = player.getStorage("xu_jiaowei");
				if (recorded.includes(lostCount)) {
					player.tempBanSkill("xu_jiaowei");
				}
				player.markAuto("xu_jiaowei", [lostCount]);
			}
		},
		subSkill: {
			mark: {
				charlotte: true,
				onremove(player) {
					delete player.storage.xu_jiaowei;
					player.markSkill("xu_jiaowei");
				},
			},
		},
		ai: {
			threaten: 1.3,
		},
	},
	xu_dangduan: {
		trigger: {
			global: "phaseDiscardBegin",
		},
		filter(event, player) {
			return event.player != player && (event.player.isDamaged() || player.isDamaged()) && event.player.countCards("h");
		},
		prompt2(event, player) {
			return "弃置" + get.translation(event.player) + "的牌";
		},
		getCards(event) {
			let cards = [];
			game.countPlayer2(function (current) {
				current.checkHistory("lose", function (evt) {
					if (evt.position == ui.discardPile && evt.getParent("phaseDiscard") == event) {
						cards.addArray(evt.cards);
					}
				});
			});
			game.checkGlobalHistory("cardMove", function (evt) {
				if (evt.name == "cardsDiscard" && evt.getParent("phaseDiscard") == event) {
					cards.addArray(evt.cards);
				}
			});
			return cards.filterInD("d");
		},
		audio: "ext:虚界/audio:2",
		async content(event, trigger, player) {
			const num = player.getDamagedHp(),
				num1 = trigger.player.getDamagedHp(),
				hs = trigger.player.countCards("h");
			let num2, num3;
			if (num > num1) {
				num2 = num;
			} else if (num < num1) {
				num2 = num1;
			} else if (num == num1) {
				num2 = num;
			}
			if (num1 == 0 || num == 0) {
				num3 = 2;
			} else num3 = 1;
			const result = await player.discardPlayerCard("h", trigger.player, [1, num2]).forResult();
			if (!result?.bool) return;
			if (result.cards.length == hs) {
				const card = get.autoViewAs({ name: "sha", nature: "thunder", isCard: true });
				if (trigger.player?.isIn() && player.canUse(card, trigger.player, false)) {
					await player.useCard(card, trigger.player).set("oncard", card => {
						var evt = _status.event;
						evt.baseDamage = num2;
					});
				}
			} else {
				const choiceList = ["失去一点体力", "弃置" + get.cnNumber(num3) + "张牌"];
				const choices = ["选项一", "选项二"];
				if (!player.countCards("he")) {
					choiceList[1] = '<span style="opacity:0.5">' + choiceList[1] + "</span>";
					choices.remove("选项二");
				}
				const result = await player
					.chooseControl()
					.set("controls", choices)
					.set("choiceList", choiceList)
					.set("prompt", "请选择一项")
					.set("dangduanDiscardNum", num3)
					.set("ai", () => {
						const evt = _status.event;
						const p = evt.player;
						const ctrls = evt.controls || [];
						if (!ctrls.includes("选项二")) return "选项一";
						if (p.hp <= 1) return "选项二";
						const need = evt.dangduanDiscardNum || 1;
						if (p.hp >= 3 && need >= 3) return "选项一";
						if (p.hp >= 2 && need >= 4 && !p.hasSkillTag("maixie")) return "选项一";
						return "选项二";
					})
					.forResult();
				if (result.control == "选项二") {
					await player.chooseToDiscard("he", true, num3);
				} else {
					await player.loseHp();
				}
			}
			if (
				game.getGlobalHistory("everything", evt => {
					return evt.name === "dying";
				}).length > 0
			) {
				const cards = lib.skill.xu_dangduan.getCards(trigger);
				if (cards.length) {
					game.log(cards);
					await player.gain(cards, "gain2");
				}
			}
		},
		group: "xu_dangduan_skip",
		subSkill: {
			skip: {
				trigger: {
					player: "phaseDiscardBefore",
				},
				charlotte: true,
				forced: true,
				locked: false,
				async content(event, trigger, player) {
					trigger.cancel();
					game.log(player, "跳过了弃牌阶段");
				},
			},
		},
		ai: {
			order: 7,
			result: {
				player: 1,
			},
			threaten: 0.7,
		},
	},
};
