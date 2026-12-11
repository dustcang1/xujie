// path.js
import { lib, game, ui, get, ai, _status } from "../../../../noname.js";
/**
 * 路径工具库 - 挂载到 lib.TGtool.pathUtils
 * 用于处理角色之间的路径计算和分析
 * 兼容无名杀1.11.2 API
 */
const pathUtils = (function () {
	// ===== 缓存配置 =====
	const CACHE_CONFIG = {
		MAX_SIZE: 50,
		TTL: 5000, // 缓存有效期5秒
	};

	const pathCache = new Map();
	const cacheTimer = new Map();

	/**
	 * 生成缓存键
	 * @private
	 */
	function generateCacheKey(source, target, options) {
		return `${source.playerid}-${target.playerid}-${JSON.stringify(options || {})}`;
	}

	/**
	 * 清理过期缓存
	 * @private
	 */
	function cleanExpiredCache() {
		const now = Date.now();
		for (const [key, expireTime] of cacheTimer.entries()) {
			if (now > expireTime) {
				pathCache.delete(key);
				cacheTimer.delete(key);
			}
		}
	}

	/**
	 * 设置缓存
	 * @private
	 */
	function setCache(key, value) {
		cleanExpiredCache();

		if (pathCache.size >= CACHE_CONFIG.MAX_SIZE) {
			const oldestKey = cacheTimer.keys().next().value;
			if (oldestKey) {
				pathCache.delete(oldestKey);
				cacheTimer.delete(oldestKey);
			}
		}

		pathCache.set(key, value);
		cacheTimer.set(key, Date.now() + CACHE_CONFIG.TTL);
	}

	/**
	 * 获取两个角色之间的所有路径（核心算法）
	 * @private
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} options - 配置选项
	 * @param {boolean} [options.includeEndpoints=false] - 是否包含始末角色
	 * @param {boolean} [options.onlyAlive=true] - 是否只包含存活角色
	 * @param {number} [options.maxPaths=2] - 最大返回路径数
	 * @param {boolean} [options.includeEmpty=false] - 是否包含空路径
	 * @returns {Array<Array<Player>>} 路径数组，每个元素是玩家对象数组
	 */
	function getPathsBetweenCore(source, target, options) {
		const { includeEndpoints = false, onlyAlive = true, maxPaths = 2, includeEmpty = false } = options;

		if (!source?.playerid || !target?.playerid) {
			console.warn("pathUtils: 无效的source或target参数");
			return [];
		}

		// 起点终点相同
		if (source === target) {
			const path = includeEndpoints ? [source] : [];
			return includeEmpty ? [path] : path.length > 0 ? [path] : [];
		}

		// 获取完整座位环（所有玩家，按座位排序）
		const gameRing = game.filterPlayer2().sortBySeat();
		const ringLength = gameRing.length;
		if (ringLength < 2) return [];

		const sourceIdx = gameRing.indexOf(source);
		if (sourceIdx === -1) return [];

		const paths = [];
		const maxReturnPaths = Math.min(maxPaths, 2); // 最多两个方向

		// 两个方向：顺时针 (dir=1)，逆时针 (dir=-1)
		for (let dir = -1; dir <= 1; dir += 2) {
			if (paths.length >= maxReturnPaths) break;

			const currentPath = [];
			let steps = 1;
			let found = false;

			while (steps < ringLength) {
				const currentIdx = (sourceIdx + dir * steps + ringLength) % ringLength;
				const player = gameRing[currentIdx];

				if (player === target) {
					found = true;
					break;
				}

				if (onlyAlive && !player.isIn()) {
					steps++;
					continue;
				}

				currentPath.push(player);
				steps++;
			}

			if (found) {
				paths.push(currentPath);
			}
		}

		if (includeEndpoints) {
			return paths.map(path => [source, ...path, target]);
		}

		return paths;
	}

	/**
	 * 获取两个角色之间的所有路径（带缓存）
	 * @public
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} [options] - 配置选项
	 * @param {boolean} [options.includeEndpoints=false] - 是否包含始末角色
	 * @param {boolean} [options.onlyAlive=true] - 是否只包含存活角色
	 * @param {number} [options.maxPaths=2] - 最大返回路径数
	 * @param {boolean} [options.includeEmpty=false] - 是否包含空路径
	 * @returns {Array<Array<Player>>} 路径数组，每个元素是玩家对象数组
	 */
	function getPathsBetween(source, target, options = {}) {
		if (source === target) {
			return options.includeEndpoints ? [[source]] : [[]];
		}

		const key = generateCacheKey(source, target, options);

		if (pathCache.has(key)) {
			cacheTimer.set(key, Date.now() + CACHE_CONFIG.TTL);
			return pathCache.get(key);
		}

		const paths = getPathsBetweenCore(source, target, options);
		setCache(key, paths);

		return paths;
	}

	/**
	 * 获取极值路径（内部方法）
	 * @private
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} options - 配置选项
	 * @param {boolean} getMax - true获取最长路径，false获取最短路径
	 * @returns {Object} 极值路径信息
	 */
	function getExtremePath(source, target, options, getMax) {
		const paths = getPathsBetween(source, target, options);

		if (paths.length === 0) {
			return {
				path: null,
				paths: [],
				length: 0,
				isUnique: false,
				isExtreme: true,
				isOnlyExtreme: false,
				count: 0,
				pathIndices: [],
			};
		}

		let extremeValue = getMax ? -1 : Infinity;
		for (const path of paths) {
			const length = path.length;
			if (getMax) {
				if (length > extremeValue) extremeValue = length;
			} else {
				if (length < extremeValue) extremeValue = length;
			}
		}

		const extremePaths = [];
		const extremeIndices = [];

		paths.forEach((path, index) => {
			if (path.length === extremeValue) {
				extremePaths.push(path);
				extremeIndices.push(index);
			}
		});

		const count = extremePaths.length;
		const isUnique = count === 1;

		return {
			path: isUnique ? extremePaths[0] : null,
			paths: extremePaths,
			length: extremeValue,
			isUnique,
			isExtreme: true,
			isOnlyExtreme: isUnique,
			count,
			pathIndices: extremeIndices,
		};
	}

	// ===== 公共 API =====

	/**
	 * 获取两个角色之间的所有路径
	 * @type {getPathsBetween}
	 */
	const getPublicPathsBetween = getPathsBetween;

	/**
	 * 获取两个角色之间的最短路径
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} [options] - 配置选项
	 * @returns {Object} 最短路径信息
	 */
	function getShortestPath(source, target, options = {}) {
		return getExtremePath(source, target, options, false);
	}

	/**
	 * 获取两个角色之间的最长路径
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} [options] - 配置选项
	 * @returns {Object} 最长路径信息
	 */
	function getLongestPath(source, target, options = {}) {
		return getExtremePath(source, target, options, true);
	}

	/**
	 * 获取路径统计信息
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} [options] - 配置选项
	 * @returns {Object} 路径统计信息
	 */
	function getPathStats(source, target, options = {}) {
		const paths = getPathsBetween(source, target, { ...options, maxPaths: 2 });
		const shortest = getShortestPath(source, target, options);
		const longest = getLongestPath(source, target, options);

		const lengthDistribution = paths.reduce((acc, path) => {
			const len = path.length;
			acc[len] = (acc[len] || 0) + 1;
			return acc;
		}, {});

		return {
			allPaths: paths,
			shortest,
			longest,
			pathCount: paths.length,
			hasMultiplePaths: paths.length > 1,
			allPathsUnique: new Set(paths.map(p => p.length)).size === paths.length,
			lengthDistribution,
			getPathsByLength: length => paths.filter(p => p.length === length),
		};
	}

	/**
	 * 获取技能选择界面用的路径选项
	 * @param {Player} player - 技能使用者
	 * @param {Player} target - 目标角色
	 * @param {Object} [options] - 配置选项
	 * @returns {Array<Object>} 路径选项数组
	 */
	function getSkillPathChoices(player, target, options = {}) {
		const { allowEmptyPath = false, includeEndpoints = false, onlyAlive = true, format = "full" } = options;

		const paths = getPathsBetween(player, target, { includeEndpoints, onlyAlive });
		const choices = [];

		for (let i = 0; i < paths.length; i++) {
			const path = paths[i];

			if (!allowEmptyPath && path.length === 0) {
				continue;
			}

			const direction = i === 0 ? "顺时针" : "逆时针";

			let description;
			if (format === "minimal") {
				description = `${direction}(${path.length}人)`;
			} else {
				const playerNames = path.map(p => get.translation(p)).join("→");
				description = format === "simple" ? `${direction}：${path.length}名角色` : `${direction}：${playerNames || "无中间角色"} (${path.length}人)`;
			}

			// 检查极值
			const stats = getPathStats(player, target, options);
			const markers = [];
			if (path.length === stats.shortest.length) markers.push(stats.shortest.isUnique ? "唯一最短" : "最短");
			if (path.length === stats.longest.length) markers.push(stats.longest.isUnique ? "唯一最长" : "最长");

			const finalDescription = markers.length > 0 ? `${description}【${markers.join("·")}】` : description;

			choices.push({
				path,
				index: i,
				direction,
				description: finalDescription,
				length: path.length,
				markers,
				button: [path, finalDescription],
			});
		}

		return choices;
	}

	/**
	 * 分析角色在路径中的位置
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Player} checkPlayer - 要检查的角色
	 * @param {Object} [options] - 配置选项
	 * @returns {Object} 位置分析结果
	 */
	function analyzePlayerPosition(source, target, checkPlayer, options = {}) {
		const { pathType = "all", includeEndpoints = true } = options;
		const baseOptions = { includeEndpoints, onlyAlive: true };

		let pathsToCheck = [];
		if (pathType === "all") {
			pathsToCheck = getPathsBetween(source, target, baseOptions);
		} else if (pathType === "shortest") {
			const shortest = getShortestPath(source, target, baseOptions);
			if (shortest.path) pathsToCheck = [shortest.path];
		} else if (pathType === "longest") {
			const longest = getLongestPath(source, target, baseOptions);
			if (longest.path) pathsToCheck = [longest.path];
		}

		const result = {
			isInAnyPath: false,
			isInShortestPath: false,
			isInLongestPath: false,
			positions: [],
			containingPaths: [],
		};

		pathsToCheck.forEach((path, index) => {
			const pos = path.indexOf(checkPlayer);
			if (pos !== -1) {
				result.isInAnyPath = true;
				result.containingPaths.push(index);
				result.positions.push({
					pathIndex: index,
					position: pos,
					distanceFromSource: pos,
					distanceFromTarget: path.length - 1 - pos,
					pathLength: path.length,
					isStart: pos === 0,
					isEnd: pos === path.length - 1,
					isMiddle: pos > 0 && pos < path.length - 1,
				});

				const stats = getPathStats(source, target, baseOptions);
				if (path.length === stats.shortest.length) result.isInShortestPath = true;
				if (path.length === stats.longest.length) result.isInLongestPath = true;
			}
		});

		return result;
	}

	/**
	 * 检查玩家是否在任意路径上
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Player} checkPlayer - 要检查的玩家
	 * @param {Object} [options] - 配置选项
	 * @returns {boolean}
	 */
	function isPlayerOnPath(source, target, checkPlayer, options = {}) {
		const paths = getPathsBetween(source, target, options);
		return paths.some(path => path.includes(checkPlayer));
	}

	/**
	 * 获取路径上的所有玩家（去重）
	 * @param {Player} source - 起始角色
	 * @param {Player} target - 目标角色
	 * @param {Object} [options] - 配置选项
	 * @returns {Array<Player>}
	 */
	function getPlayersOnPath(source, target, options = {}) {
		const paths = getPathsBetween(source, target, options);
		const players = new Set();
		paths.forEach(path => path.forEach(p => players.add(p)));
		return Array.from(players);
	}

	/**
	 * 清除缓存
	 * @param {string} [key] - 可选，指定要清除的缓存键。如果不传，则清除所有缓存
	 */
	function clearCache(key) {
		if (key) {
			pathCache.delete(key);
			cacheTimer.delete(key);
		} else {
			pathCache.clear();
			cacheTimer.clear();
		}
	}

	/**
	 * 获取缓存统计信息
	 * @returns {Object}
	 */
	function getCacheStats() {
		return {
			size: pathCache.size,
			maxSize: CACHE_CONFIG.MAX_SIZE,
			ttl: CACHE_CONFIG.TTL,
			keys: Array.from(pathCache.keys()),
		};
	}

	// 导出公共接口
	return {
		getPathsBetween: getPublicPathsBetween,
		getShortestPath,
		getLongestPath,
		getPathStats,
		getSkillPathChoices,
		analyzePlayerPosition,
		isPlayerOnPath,
		getPlayersOnPath,
		clearCache,
		getCacheStats,
	};
})();

export { pathUtils };