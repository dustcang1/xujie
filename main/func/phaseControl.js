// phaseControl.js
import { lib, game, ui, get, ai, _status } from "../../../../noname.js";
/**
 * 阶段控制系统
 *
 * 提供阶段级别的控制能力，包括：
 * - 为玩家执行一个额外的主要阶段（判定/摸牌/出牌/弃牌等）
 * - 跳过一个主要阶段
 * - 支持延时插入（在当前阶段结束后再插入）
 * - 阶段来源识别（判断某个阶段是否由本模块插入）
 *
 * @module phaseControl
 * @description
 * 挂载方式：`import { phaseControl } from './phaseControl.js'; lib.TGtool.phaseControl = phaseControl;`
 * 之后通过 `lib.TGtool.phaseControl.xxx` 调用所有方法。
 *
 * 初始化：在 precontent.js 中调用 `lib.TGtool.phaseControl.init()` 以注册延时执行技能。
 *
 * @example
 * // 让玩家 source 为目标 target 执行一个额外阶段
 * await lib.TGtool.phaseControl.executePhaseControl(source, target, "技能名");
 *
 * // 直接插入一个阶段（立即）
 * await lib.TGtool.phaseControl.insertPhaseToQueue(target, "phaseDraw", false, { skill: "某技能" });
 *
 * // 判断当前事件是否处于额外阶段中
 * if (lib.TGtool.phaseControl.isInPhaseControlExtraPhase(event)) { ... }
 */

const phaseControl = (function () {
	"use strict";

	/**
	 * 模块配置常量
	 * @namespace CONFIG
	 */
	const CONFIG = {
		/** @type {Object<string, string>} 阶段 key 到中文名的映射 */
		PHASE_MAP: {
			phaseZhunbei: "准备阶段",
			phaseJudge: "判定阶段",
			phaseDraw: "摸牌阶段",
			phaseUse: "出牌阶段",
			phaseDiscard: "弃牌阶段",
			phaseJieshu: "结束阶段",
		},
		/** @type {string[]} 可以被跳过的阶段 key 列表 */
		MAIN_PHASES: ["phaseJudge", "phaseDraw", "phaseUse", "phaseDiscard"],
		/** @type {string[]} 标准回合阶段顺序 */
		PHASE_ORDER: ["phaseZhunbei", "phaseJudge", "phaseDraw", "phaseUse", "phaseDiscard", "phaseJieshu"],
	};

	/**
	 * 阶段 key 标准化
	 * 将可能带后缀的阶段字符串（如 `"phaseUseAfter"`）转换为标准阶段 key（如 `"phaseUse"`）
	 * @param {string} phaseStr 输入阶段字符串
	 * @returns {string} 标准阶段 key，若无法匹配则返回原值
	 */
	function extractStandardPhase(phaseStr) {
		const standardPhases = Object.keys(CONFIG.PHASE_MAP);
		if (typeof phaseStr !== "string") return phaseStr;
		if (CONFIG.PHASE_MAP[phaseStr]) return phaseStr;
		for (const stdPhase of standardPhases) {
			if (phaseStr.includes(stdPhase)) return stdPhase;
		}
		return phaseStr;
	}

	/**
	 * 安全获取玩家/卡牌等的翻译文本
	 * @param {*} target 任意对象（通常为 Player 或 Card）
	 * @returns {string} 翻译后的名称
	 */
	function getTranslation(target) {
		return typeof get !== "undefined" && get.translation ? get.translation(target) : String(target);
	}

	/**
	 * 阶段 key 转中文显示名
	 * @param {string} phaseKey 阶段 key
	 * @returns {string} 中文名，若无对应则返回 phaseKey 本身
	 */
	function getPhaseName(phaseKey) {
		return CONFIG.PHASE_MAP[phaseKey] || phaseKey;
	}

	/**
	 * 根据玩家的 skipList 过滤阶段列表
	 * @param {string[]} phases 待过滤的阶段 key 数组
	 * @param {Player} player 目标玩家
	 * @param {boolean} [include=true] 为 true 则返回未跳过的阶段，false 返回已跳过的阶段
	 * @returns {string[]} 过滤后的阶段 key 数组
	 */
	function filterPhases(phases, player, include = true) {
		const skipList = player.skipList || [];
		return include ? phases.filter(phase => !skipList.includes(phase)) : phases.filter(phase => skipList.includes(phase));
	}

	/**
	 * 通用控件选择器构建器
	 * @param {Object} args
	 * @param {Player} args.player 执行选择的玩家
	 * @param {string[]} args.controls 控件按钮文本数组
	 * @param {string[]} [args.choiceList] 选项列表文本（用于列表模式）
	 * @param {string} [args.prompt] 主提示
	 * @param {string} [args.prompt2] 副提示
	 * @param {Function} [args.aiFunc] AI 决策函数，返回选中控件的文本
	 * @returns {Promise<{control: string, index: number}>} 选择结果
	 */
	async function buildControlSelector({ player, controls, choiceList, prompt, prompt2, aiFunc }) {
		const selector = player
			.chooseControl(controls)
			.set("prompt", prompt || "请选择")
			.set("prompt2", prompt2 || "");
		if (choiceList) selector.set("choiceList", choiceList);
		if (typeof aiFunc === "function") selector.set("ai", aiFunc);
		return await selector.forResult();
	}

	/**
	 * 标记阶段事件为额外阶段，并添加来源信息
	 * @param {GameEvent} phaseEvent 阶段事件对象
	 * @param {Object} [tags={}] 来源标记
	 * @param {string} [tags.skill] 来源技能名
	 * @param {Player} [tags.player] 发起玩家
	 * @param {string} [tags.reason] 插入原因
	 * @param {string} [tags.type] 额外阶段类型
	 * @returns {GameEvent} 返回被标记的事件对象（链式调用）
	 */
	function markPhaseEvent(phaseEvent, tags = {}) {
		if (!phaseEvent || typeof phaseEvent !== "object") return phaseEvent;
		try {
			phaseEvent._isExtraPhase = true;
			phaseEvent._phaseControlSource = "phaseControl";
			phaseEvent._insertTime = Date.now();
			if (tags.skill) phaseEvent._sourceSkill = tags.skill;
			if (tags.player) phaseEvent._sourcePlayer = tags.player;
			if (tags.reason) phaseEvent._insertReason = tags.reason;
			if (tags.type) phaseEvent._extraPhaseType = tags.type;
		} catch (e) {
			console.warn("标记阶段事件失败:", e);
		}
		return phaseEvent;
	}

	/**
	 * 获取当前阶段事件的详细信息
	 * 从当前执行栈向上查找最近的阶段事件，并提取其 phaseList、当前阶段、索引、玩家等
	 * @returns {Object|null} 包含 event, currentPhase, phaseIndex, phaseList, player 的对象；若获取失败返回 null
	 */
	function getCurrentPhaseInfo() {
		const evt = get && get.event ? get.event() : undefined;
		if (!evt || get.itemtype?.(evt) !== "event") return null;

		const phaseEvent = evt.getParent?.("phase", true, true);
		if (!phaseEvent || get.itemtype?.(phaseEvent) !== "event") return null;

		const phaseList = phaseEvent.phaseList;
		if (!Array.isArray(phaseList) || !phaseList.length) return null;

		const currentPhase = phaseEvent.currentPhase;
		const phaseIndex = phaseEvent.num;
		const player = phaseEvent.player;

		if (!player || get.itemtype?.(player) !== "player") return null;

		return {
			event: phaseEvent,
			currentPhase,
			phaseIndex,
			phaseList: phaseList.map(p => extractStandardPhase(p)),
			player,
		};
	}

	/**
	 * AI 决策逻辑集合
	 * @namespace AI_SELECTOR
	 */
	const AI_SELECTOR = {
		/**
		 * 决定是执行额外阶段还是跳过阶段
		 * @param {Player} source 操作发起者
		 * @param {Player} target 目标玩家
		 * @returns {string} 返回 "执行一个额外阶段" 或 "跳过一个主要阶段"
		 */
		operation(source, target) {
			if (typeof get !== "undefined" && get.attitude) {
				return get.attitude(source, target) < 0 ? "跳过一个主要阶段" : "执行一个额外阶段";
			}
			return "执行一个额外阶段";
		},

		/**
		 * 选择具体阶段（用于额外阶段执行或跳过）
		 * @param {Player} source 操作发起者
		 * @param {Player} target 目标玩家
		 * @param {string} operationType "execute" 或 "skip"
		 * @param {string[]} controls 可选的阶段中文名列表
		 * @returns {string} 返回选中的阶段中文名
		 */
		phaseSelection(source, target, operationType, controls) {
			const phaseMap = CONFIG.PHASE_MAP;
			if (operationType === "execute") {
				if (get.attitude(source, target) >= 0) {
					if (target.countCards?.("h") < 2) return phaseMap.phaseDraw;
					if (target.hp < target.maxHp) return phaseMap.phaseUse;
				} else {
					return phaseMap.phaseJieshu;
				}
				return controls[0] || phaseMap.phaseDraw;
			} else {
				if (controls.includes(phaseMap.phaseUse)) return phaseMap.phaseUse;
				if (controls.includes(phaseMap.phaseDraw)) return phaseMap.phaseDraw;
				return controls[0] || phaseMap.phaseJudge;
			}
		},
	};

	/**
	 * 阶段控制核心对象
	 * @namespace phaseControl
	 * @description 通过 IIFE 导出，最终挂载到 lib.TGtool.phaseControl
	 */
	const phaseControl = {
		/** @returns {Object<string, string>} 阶段映射表 */
		get phaseMap() {
			return CONFIG.PHASE_MAP;
		},
		/** @returns {string[]} 主要阶段数组副本 */
		get mainPhases() {
			return [...CONFIG.MAIN_PHASES];
		},
		/** @returns {string[]} 阶段顺序数组副本 */
		get phaseOrder() {
			return [...CONFIG.PHASE_ORDER];
		},

		/**
		 * 阶段控制主入口：让 source 选择对 target 的阶段操作
		 * @param {Player} source 操作发起者
		 * @param {Player} target 目标玩家
		 * @param {string} [prompt="阶段控制"] 技能名称/提示，用于日志和标记
		 * @returns {Promise<boolean>} 操作是否成功
		 */
		async executePhaseControl(source, target, prompt = "阶段控制") {
			if (!source || !target) {
				console.warn("phaseControl: 无效参数");
				return false;
			}

			const executablePhases = this.getExecutablePhases(target);
			const skippablePhases = this.getSkippablePhases(target);

			if (!executablePhases.length && !skippablePhases.length) {
				console.log(target, "没有可操作的阶段");
				return false;
			}

			const operations = [];
			if (executablePhases.length) operations.push("执行一个额外阶段");
			if (skippablePhases.length) operations.push("跳过一个主要阶段");

			const opResult = await buildControlSelector({
				player: source,
				controls: operations,
				prompt: `${prompt}：选择对${getTranslation(target)}的操作`,
				aiFunc: () => AI_SELECTOR.operation(source, target),
			});

			if (!opResult?.control) return false;

			if (opResult.control === "执行一个额外阶段") {
				return await this.executeAnyPhase(source, target, executablePhases, prompt);
			} else {
				return await this.skipMainPhase(source, target, skippablePhases, prompt);
			}
		},

		/**
		 * 获取玩家当前可执行的阶段（未被跳过的所有阶段）
		 * @param {Player} player 目标玩家
		 * @returns {string[]} 阶段 key 数组
		 */
		getExecutablePhases(player) {
			return filterPhases(Object.keys(CONFIG.PHASE_MAP), player, true);
		},

		/**
		 * 获取玩家当前可跳过的主要阶段（未被跳过的）
		 * @param {Player} player 目标玩家
		 * @returns {string[]} 阶段 key 数组
		 */
		getSkippablePhases(player) {
			return filterPhases(CONFIG.MAIN_PHASES, player, true);
		},

		/**
		 * 统一控制：让 source 选择阶段操作，并作用于 target
		 * @param {Player} source 选择者
		 * @param {Player} target 目标玩家
		 * @param {Object} options
		 * @param {string} options.type - "execute"（执行）或 "skip"（跳过）
		 * @param {string[]} [options.phaseFilter] - 可选的阶段 key 数组，默认 MAIN_PHASES
		 * @param {string} [options.prompt] - 技能名/提示
		 * @returns {Promise<boolean>}
		 */
		async controlPhase(source, target, { type, phaseFilter, prompt = "阶段控制" }) {
			if (!source || !target) {
				console.warn("phaseControl: 无效参数");
				return false;
			}

			const allowedPhases = phaseFilter || CONFIG.MAIN_PHASES;
			const availablePhases = filterPhases(allowedPhases, target, true);

			if (!availablePhases.length) {
				console.log(target, type === "execute" ? "没有可执行的阶段" : "没有可跳过的主要阶段");
				return false;
			}

			const phaseNames = availablePhases.map(p => CONFIG.PHASE_MAP[p]);
			const result = await buildControlSelector({
				player: source,
				controls: phaseNames,
				prompt: `${prompt}：请选择一个阶段${type === "execute" ? "执行" : "跳过"}`,
				aiFunc: () => AI_SELECTOR.phaseSelection(source, target, type, phaseNames),
			});

			if (!result?.control) return false;

			const phaseKey = Object.keys(CONFIG.PHASE_MAP).find(k => CONFIG.PHASE_MAP[k] === result.control);
			if (!phaseKey) return false;

			if (type === "execute") {
				const tags = {
					source: "phaseControl",
					type: "extra",
					skill: prompt,
					player: source,
					reason: "executePhase",
				};
				const success = await this.insertPhaseToQueue(target, phaseKey, true, tags);
				if (success) {
					target.popup(result.control);
					source.line(target, "green");
					if (game?.log) {
						game.log("#b" + get.translation(source), "将要执行一个", "#g【" + prompt + "】", "额外", "#y" + result.control);
					}
				}
				return success;
			} else {
				// 跳过
				if (typeof target.skip === "function") {
					target.skip(phaseKey);
				} else {
					if (!target.skipList) target.skipList = [];
					if (!target.skipList.includes(phaseKey)) target.skipList.push(phaseKey);
				}
				target.popup(result.control);
				source.line(target, "fire");
				return true;
			}
		},

		/**
		 * 便捷方法：执行一个额外阶段
		 * 参数与旧版 executeAnyPhase 完全一致
		 */
		executeAnyPhase: function (source, target, executablePhases, prompt) {
			return this.controlPhase(source, target, {
				type: "execute",
				phaseFilter: executablePhases,
				prompt: prompt,
			});
		},

		/**
		 * 便捷方法：跳过一个主要阶段
		 * 参数与旧版 skipMainPhase 完全一致
		 */
		skipMainPhase: function (source, target, skippablePhases, prompt) {
			return this.controlPhase(source, target, {
				type: "skip",
				phaseFilter: skippablePhases,
				prompt: prompt,
			});
		},

		/**
		 * 插入阶段到玩家队列
		 * @param {Player} player 目标玩家
		 * @param {string} phaseKey 阶段 key（会自动标准化）
		 * @param {boolean} [delayUntilPhaseEnd=false] 是否延时到当前阶段结束后插入
		 * @param {Object} [tags={}] 来源标记，默认补充 `source: "phaseControl"`
		 * @returns {Promise<boolean>} 是否成功
		 */
		async insertPhaseToQueue(player, phaseKey, delayUntilPhaseEnd = false, tags = {}) {
			tags = {
				source: "phaseControl",
				...tags,
			};

			try {
				if (!player || !phaseKey) {
					console.error("insertPhaseToQueue: 参数无效");
					return false;
				}
				phaseKey = extractStandardPhase(phaseKey);
				if (typeof player[phaseKey] !== "function") {
					console.error(`insertPhaseToQueue: 阶段方法 ${phaseKey} 不存在`);
					return false;
				}

				if (delayUntilPhaseEnd) {
					return await this.delayedPhaseInsertion(player, phaseKey, tags);
				}
				return await this.immediatePhaseInsertion(player, phaseKey, tags);
			} catch (error) {
				console.error(`插入阶段 ${phaseKey} 失败:`, error);
				return false;
			}
		},

		/**
		 * 立即执行阶段（直接调用 player[phaseKey]() 并标记事件）
		 * @param {Player} player 目标玩家
		 * @param {string} phaseKey 阶段 key
		 * @param {Object} tags 来源标记
		 * @returns {Promise<boolean>} 是否成功
		 */
		async immediatePhaseInsertion(player, phaseKey, tags) {
			try {
				const phaseObj = player[phaseKey]();
				if (!phaseObj) return false;
				markPhaseEvent(phaseObj, tags);

				// 日志
				if (tags.logs !== false) {
					const phaseName = getPhaseName(phaseKey);
					if (game && game.log) {
						if (tags.skill) {
							game.log("#b" + get.translation(player), "执行了一个", "#g【" + tags.skill + "】", "额外", "#y" + phaseName);
						} else {
							game.log("#b" + get.translation(player), "执行了一个额外", "#y" + phaseName);
						}
					}
				}

				return true;
			} catch (error) {
				console.error("立即插入阶段失败:", error);
				return false;
			}
		},

		/**
		 * 将阶段加入延时队列，等待对应时机结束后执行
		 * @param {Player} player 目标玩家
		 * @param {string} phaseKey 阶段 key
		 * @param {Object} tags 来源标记
		 * @param { SkillTrigger |SAAType<Signal> } [timing] 执行时机，默认为phaseChange
		 * @returns {Promise<boolean>} 是否成功添加至队列
		 */
		async delayedPhaseInsertion(player, phaseKey, tags, timing) {
			try {
				if (!player.storage) player.storage = {};

				const taskId = `_pcd_${player.playerid}_${Date.now()}`;
				const queueKey = `_pcd_queue_${taskId}`;

				if (!player.storage[queueKey]) {
					player.storage[queueKey] = [];
				}
				player.storage[queueKey].push({ phaseKey, tags, timestamp: Date.now() });

				if (!lib.skill[taskId]) {
					const skillDef = {
						trigger: timing || { global: "phaseChange" },
						forced: true,
						silent: true,
						queueKey: queueKey, // 将队列键存为技能属性
						content: function () {
							"异步 content";
							const pl = this.player;
							const skillDef = lib.skill[this.name]; // 获取当前技能定义
							const qKey = skillDef.queueKey; // 取出队列键
							const myQueue = pl.storage?.[qKey];

							if (!myQueue || !myQueue.length) {
								pl.removeSkill(this.name);
								delete pl.storage[qKey];
								return;
							}

							const item = myQueue.shift();
							return lib.TGtool.phaseControl.immediatePhaseInsertion(pl, item.phaseKey, item.tags).then(() => {
								if (!myQueue.length) {
									pl.removeSkill(this.name);
									delete pl.storage[qKey];
								}
							});
						},
					};
					lib.skill[taskId] = skillDef;
				}

				player.addSkill(taskId);

				console.log(get.translation(player), `任务 ${taskId} 添加了延时阶段:`, getPhaseName(phaseKey));
				return true;
			} catch (error) {
				console.error(`延时插入阶段 ${phaseKey} 失败:`, error);
				return await this.immediatePhaseInsertion(player, phaseKey, tags);
			}
		},

		/**
		 * 执行玩家延时队列中的第一个阶段
		 * @param {Player} player 目标玩家
		 * @returns {Promise<boolean>} 是否执行了阶段
		 */
		async executeDelayedPhases(player) {
			if (!player.storage?._delayedPhases?.length) return false;

			const item = player.storage._delayedPhases.shift();

			const remaining = player.storage._delayedPhases;
			const remainingNames = remaining.map(p => getPhaseName(p.phaseKey)).join("、");
			console.log(get.translation(player), `执行延时阶段: ${getPhaseName(item.phaseKey)}，剩余 ${remaining.length} 个` + (remaining.length > 0 ? `（${remainingNames}）` : ""));

			try {
				await this.immediatePhaseInsertion(player, item.phaseKey, item.tags);
			} catch (e) {
				console.error("执行延时阶段失败:", e);
			}

			return true;
		},

		/**
		 * 获取玩家延时队列的详细信息
		 * @param {Player} player 目标玩家
		 * @returns {Object} { hasQueue, count, phases: [{ key, name, source, skill }] }
		 */
		getDelayedPhaseInfo(player) {
			const phases = player.storage?._delayedPhases || [];
			return {
				hasQueue: phases.length > 0,
				count: phases.length,
				phases: phases.map(item => ({
					key: item.phaseKey,
					name: getPhaseName(item.phaseKey),
					source: item.tags?.player ? getTranslation(item.tags.player) : "未知",
					skill: item.tags?.skill || "未知",
				})),
			};
		},

		/**
		 * 清空玩家的延时阶段队列
		 * @param {Player} player 目标玩家
		 * @returns {boolean} 是否成功清空
		 */
		clearDelayedPhases(player) {
			if (player?.storage?._delayedPhases) {
				player.storage._delayedPhases = [];
				return true;
			}
			return false;
		},

		/**
		 * 阶段识别工具集（已合并到 phaseControl 根对象）
		 * @namespace phaseIdentifier
		 */
		phaseIdentifier: {
			/**
			 * 判断一个阶段事件是否为本模块添加的额外阶段
			 * @param {GameEvent} [phaseEvent] 阶段事件，不传则自动从当前事件栈查找
			 * @returns {boolean}
			 */
			isPhaseControlExtraPhase(phaseEvent) {
				if (!phaseEvent) {
					const evt = get.event();
					if (evt) phaseEvent = evt.getParent?.("phase", true, true);
				}
				return phaseEvent?._isExtraPhase === true && phaseEvent?._phaseControlSource === "phaseControl";
			},

			/**
			 * 获取额外阶段的详细信息
			 * @param {GameEvent} phaseEvent 阶段事件
			 * @returns {Object} 包含 isPhaseControl, sourceSkill, sourcePlayer 等字段
			 */
			getPhaseSourceInfo(phaseEvent) {
				if (!this.isPhaseControlExtraPhase(phaseEvent)) {
					return { isPhaseControl: false };
				}
				return {
					isPhaseControl: true,
					sourceSkill: phaseEvent._sourceSkill,
					sourcePlayer: phaseEvent._sourcePlayer,
					insertReason: phaseEvent._insertReason,
					phaseType: phaseEvent._extraPhaseType,
					insertTime: phaseEvent._insertTime,
				};
			},

			/**
			 * 检查给定事件是否处于一个额外阶段内（向上递归查找）
			 * @param {GameEvent} event 任意事件
			 * @returns {boolean}
			 */
			isInPhaseControlExtraPhase(event) {
				if (!event) return false;
				let current = event;
				while (current) {
					if (this.isPhaseControlExtraPhase(current)) return true;
					current = current.parent || (typeof current.getParent === "function" ? current.getParent() : null);
				}
				return false;
			},
		},
	};

	// 将 phaseIdentifier 中的方法提升为 phaseControl 的根方法，以兼容旧版调用
	Object.assign(phaseControl, phaseControl.phaseIdentifier);

	return phaseControl;
})();

export { phaseControl };
