import { lib, game, ui, get, ai, _status } from "../../../noname.js";
let block = {
	//动态翻译
	xu_shuzui(player) {
		let str = "<br>1.其他角色失去过伤害牌",
			str1 = '<br>2.你造成过伤害（<span class="bluetext">+' + player.storage.xu_shuzui + "</span>）",
			str2 = "<br>3.你未弃置过牌";
		if (player.storage.xu_shuzui_1 && player.storage.xu_shuzui_1 > 0) str += '（<span class="bluetext">已满足</span>）';
		if (player.storage.xu_shuzui_2 && player.storage.xu_shuzui_2 > 0) str1 += '（<span class="bluetext">已满足</span>）';
		if (player.storage.xu_shuzui_3 && player.storage.xu_shuzui_3 > 0) str2 += '（<span class="bluetext">已满足</span>）';
		return `锁定技，摸牌阶段，改为摸你上回合满足以下三项中任意一项：${str}；${str1}；${str2}。<br>若均不满足，则减1点体力上限来背水。`;
	},
	xu_feizhi(player) {
		if (lib.config.extension_虚界_xu_dengai == "false") return "准备阶段，你可视为使用一张【过河拆桥】，若之未弃置非基本牌，结束本回合，然后你于其回合结束后获得一张伤害牌并执行一个出牌阶段；反之，此技能本回合的发动时机改为‘每阶段开始时’";
		return lib.translate["xu_feizhi_info"];
	},
	xu_taishi(player) {
		if (lib.config.extension_虚界_xu_caoren == "false") return "每回合结束时，你可将体力调整至X，若你此前的数值：小于X，你令X减Y直至轮次结束；大于X，每多一点你便摸三张牌（X为你回合开始时的体力，Y为你上次受到的伤害值）<br>一名角色脱离濒死后，你可随机使用一张装备牌";
		return lib.translate["xu_taishi_info"];
	},
	xu_qiongze(player) {
		if (lib.config.extension_虚界_xu_jiangwei == "false") return "出牌阶段限一次，你可摸[体力值]或[体力上限]张牌（须与上次不同），然后你将对应[]里的值调整至另一项。若你因此：回复体力，你弃置等量张牌；减少上限，你分配等量点伤害<br>轮次结束时，若你体力值为一，你可对一名其他角色造成X点火焰伤害并失去此技能，若其因此死亡，你重新获得此技能（X为你的已损体力与手牌数的差值且至少为一）";
		return lib.translate["xu_qiongze_info"];
	},
	// 旧实现（已被文件末尾的 xu_yice 覆盖，保留作参考）
	xu_yice_old(player) {
		/// 1. 核心配置
		const blueSpan = text => `<span class="bluetext">${text}</span>`;
		const typeToCn = { basic: "基本", trick: "锦囊", equip: "装备" };

		// 2. 强制固定初始位置数组
		let parts = ["基本", "锦囊", "装备"];
		game.log(`[奕侧] 强制初始位置数组：${JSON.stringify(parts)}`);

		// 3. 处理【第一句话（即时牌奇思）】：全位置、全词匹配（全替换）
		let xuQisiG = player.getStorage("xu_qisi_g") || [];
		if (typeof xuQisiG === "string") xuQisiG = [xuQisiG];
		game.log(`[奕侧] 读取到的xu_qisi_g: ${JSON.stringify(xuQisiG)}`);

		xuQisiG.forEach(usedType => {
			// 关键：根据usedType获取要替换的中文词（如trick → 锦囊）
			const targetWordToFind = typeToCn[usedType];
			const replaceCn = blueSpan("装备");

			if (!targetWordToFind) {
				game.log(`[奕侧] 错误：无效的 usedType: ${usedType}`);
				return;
			}

			game.log(`[奕侧] 第一句话要替换的词: ${targetWordToFind}`);

			// 遍历所有三个位置，确保全替换
			for (let j = 0; j < parts.length; j++) {
				const currentPart = parts[j];
				const currentWord = currentPart.replace(/<[^>]+>/g, "");

				if (currentWord === targetWordToFind) {
					parts[j] = replaceCn;
					game.log(`[奕侧] 第一句话生效：位置${j}（${currentWord}）→ 装备（蓝色）`);
				}
			}
		});

		// 4. 处理【第二句话（轮次奇思）】：支持修改“第几个出现的词”
		let originalWords = player.getStorage("xu_qisi") || [];
		if (typeof originalWords === "string") {
			try {
				originalWords = JSON.parse(originalWords);
			} catch (e) {
				originalWords = [originalWords.replace(/"/g, "")];
			}
		}
		originalWords = originalWords
			.map(word => {
				if (typeof word === "string") {
					return word.replace(/"/g, "").trim();
				}
				return word;
			})
			.filter(item => item);

		let targetTypes = player.getStorage("xu_qisi_type") || [];
		if (typeof targetTypes === "string") {
			try {
				targetTypes = JSON.parse(targetTypes);
			} catch (e) {
				targetTypes = [targetTypes.replace(/"/g, "")];
			}
		}
		targetTypes = targetTypes
			.map(type => {
				if (typeof type === "string") {
					return type.replace(/"/g, "").replace(/^to_/, "").trim();
				}
				return type;
			})
			.filter(type => type);

		let targetIndices = player.getStorage("xu_qisi_index") || [];
		if (typeof targetIndices === "string") {
			try {
				targetIndices = JSON.parse(targetIndices);
			} catch (e) {
				targetIndices = [targetIndices.replace(/"/g, "")];
			}
		}
		targetIndices = targetIndices.map(idx => {
			const num = parseInt(idx, 10);
			return isNaN(num) ? 0 : num;
		});

		const maxLen = Math.min(originalWords.length, targetTypes.length, targetIndices.length);

		for (let i = 0; i < maxLen; i++) {
			const targetWord = originalWords[i];
			const targetType = targetTypes[i];
			const targetIndex = targetIndices[i];
			const targetCn = typeToCn[targetType];

			if (!targetWord || !targetCn || isNaN(targetIndex)) {
				game.log(`[奕侧] 第二句话跳过无效项: 词${targetWord} → 类型${targetType} → 索引${targetIndex}`);
				continue;
			}

			// --- 暴力兜底：直接遍历 parts 找位置 ---
			const positions = [];
			for (let j = 0; j < parts.length; j++) {
				const rawWord = parts[j]
					.replace(/<[^>]+>/g, "")
					.replace(/"/g, "")
					.trim();
				if (rawWord === targetWord.replace(/"/g, "").trim()) {
					positions.push(j);
				}
			}

			if (!positions || positions.length === 0) {
				game.log(`[奕侧] 第二句话：未找到词 "${targetWord}" 的位置`);
				continue;
			}

			if (targetIndex < 0 || targetIndex >= positions.length) {
				game.log(`[奕侧] 第二句话：词 "${targetWord}" 的出现次数不足${targetIndex + 1}次，跳过`);
				continue;
			}

			const pos = positions[targetIndex];
			parts[pos] = blueSpan(targetCn);
			game.log(`[奕侧] 第二句话生效：词【${targetWord}】在位置${pos} → 【${targetCn}（蓝色）】`);
		}

		// 5. 拼接最终文本
		const cardTypesStr = parts.join("/");
		const text = `其他角色回合结束时，若其于此回合使用的第一/二/三张牌类别分别为${cardTypesStr}，你可令其为你们分配牌堆顶四张牌`;
		game.log(`[奕侧] 最终文本: ${text}`);
		return text;
	},
	/*xu_yice(player){
let map={
'basic':"<span class='bluetext'>基本</span>",
'trick':"<span class='bluetext'>锦囊</span>",
'equip':"<span class='bluetext'>装备</span>"
}
let text=lib.translate['xu_yice_info']
// 检查是否有奇思修改记录
   const modifiedTypes = player.getStorage('xu_qisi_type');
   const modifiedTexts = player.getStorage('xu_qisi');
   const list=player.getStorage('xu_qisi_g')
   if (modifiedTypes?.length && modifiedTexts?.length) {
     // 遍历所有修改，进行多次替换
     for (let i = 0; i < modifiedTypes.length; i++) {
       const originalText = modifiedTexts[i];  // 原始中文，如“基本”
       const newType = modifiedTypes[i];      // 修改后的英文类型，如“equip”
       const newText = map[newType];          // 带样式的新中文，如“<span>装备</span>”
       // 替换当前这一项
       text = text.replace(originalText, newText);
     }
   }   
   if (list?.length) {
     for (const type of list) {
         // 找到该类别对应的原始中文文本
         let originalText;
         if (type === 'basic') originalText = '基本';
         else if (type === 'trick') originalText = '锦囊';
         else if (type === 'equip') originalText = '装备';
         else continue;
         // 替换为带样式的“装备”
         text = text.replace(originalText, map['equip']);
     }
 }
   return text;
/*let str =lib.translate['xu_yice_info']
const c = str.match(/基本|锦囊|装备/g);
return lib.translate['xu_yice_info'].replace(c[0], (match, index) => {
if(player.getStorage('xu_qisi_type').length)match=player.getStorage('xu_qisi_type')[0]
return player.getStorage('xu_qisi').length?"<span class='bluetext'>装备</span>":match
}).replace(c[1], (match, index) => {
if(player.getStorage('xu_qisi_type').length)match=player.getStorage('xu_qisi_type')[0]
return player.getStorage('xu_qisi').length>1?"<span class='bluetext'>装备</span>":match
})
.replace(c[2], (match, index) => {
if(player.getStorage('xu_qisi_type').length)match=player.getStorage('xu_qisi_type')[0]
return player.getStorage('xu_qisi').length>2?"<span class='bluetext'>装备</span>":match
})
},*/
	xu_xuemeng(player) {
		if (player.storage.xu_xuemeng === true) return `当你使用伤害类即时牌指定唯一目标后，你可以减少一点体力上限并令所有另外的其他角色各摸一张牌并成为此牌的额外目标。`;
		return lib.translate["xu_xuemeng_info"];
	},
	xu_chuwei() {
		if (lib.config.extension_虚界_xu_xin_dongzhuo == "false") return "出牌阶段开始时，若你为手牌最多者，你可令任意名其他角色将手牌数调整至比你少两张，每有一名角色因此弃置牌，你失去一点体力，然后你将因此失去或获得的♠️和❤️牌置于你的武将牌上称为‘威’。每轮结束时，你将所有‘威’置于弃牌堆并将体力调整至‘威’数";
		return lib.translate["xu_chuwei_info"];
	},
	xu_lanjiao() {
		if (lib.config.extension_虚界_xu_xin_xuyou == "false") return "你可明置一张即时牌来视为使用此牌，若如此做所有其他角色明置与此牌牌名相同的牌；准备阶段或结束阶段，[你" + get.poptip("rule_xu_rongzhu") + "所有明置牌，然后你失去X点体力并视为使用X张无距离限制的火【杀】]，然后你可令一名其他角色也执行[]里的效果；所有角色均不可使用明置牌（有概率使用不了【无懈可击】）。（X为你因此失去的类别数）";
		return lib.translate["xu_lanjiao_info"];
	},
	xu_bingrui() {
		if (lib.config.extension_虚界_xu_lukang == "false") return "每个牌名限一次，你可视为使用一张牌名字数等于当前项序号的即时牌并转换〖敏言〗的状态。若造成伤害，重置此技能</span>";
		return lib.translate["xu_bingrui_info"];
	},
	xu_minyan(player) {
		const bool = player.storage.xu_minyan;
		let yang = "同类别",
			yin = "同花色";
		if (bool) {
			yin = `<span class='bluetext'>${yin}</span>`;
		} else {
			yang = `<span class='firetext'>${yang}</span>`;
		}
		let start = "转换技，你成为牌的目标时，你可弃置一张：",
			end = "<br>的牌来转移此牌的目标";
		return `${start}①：${yang}；②：${yin}${end}`;
	},
	xu_yanghui() {
		if (lib.config.extension_虚界_xu_shen_zhonghui == "false") return "每轮开始时，你可选择一名未选择过的其他角色，其仅可于濒死时使用【桃】且手牌上限-1；当你陷入濒死时，你令所有被〖养晦〗过的角色执行一项：对你使用一张【桃】；手牌中所有♠️牌转化为【毒】。然后你令其从〖养晦〗角色中移除";
		return lib.translate["xu_yanghui_info"];
	},
	xu_tongyi() {
		if (lib.config.extension_虚界_xu_shen_zhonghui == "false") return "当有牌被使用后，若点数对应座次角色已被〖养晦〗过，你可移除弃牌堆内所有此点数的牌，然后你令该角色失去一点体力";
		return lib.translate["xu_tongyi_info"];
	},
	xu_xingzhou() {
		if (lib.config.extension_虚界_xu_wangping == "false") return "回合开始时，你可以优先执行出牌阶段，你于本回合的此阶段每造成一点伤害，便将本回合下个主要阶段改为摸牌阶段，下个非主要阶段改为出牌阶段（独立计算）";
		return lib.translate["xu_xingzhou_info"];
	},
	xu_zhuichen() {
		if (lib.config.extension_虚界_xu_wenyang == "false") return "锁定技，你每造成/受到一点伤害，便亮出牌堆顶一张牌并将其置于弃牌堆，你触发此技能次数大于一的阶段结束时，你摸两张牌";
		return lib.translate["xu_zhuichen_info"];
	},
	xu_zhitong() {
		if (lib.config.extension_虚界_xu_sunquan == "false") return "一名同势力的角色回合结束时，若你于此回合获得/弃置至少X+1张牌，你可视为使用本回合使用过的一张普通锦囊牌（X为你于本轮发动〖斡衡〗的次数）。当你造成伤害/受到伤害后，你可以更改〖斡衡〗的状态并令你本轮〖斡衡〗的一个数值+1";
		return lib.translate["xu_zhitong_info"];
	},
	xu_woheng(player) {
		const bool = player.storage.xu_woheng;
		let yang = "手牌区",
			yin = "装备区";
		if (bool) {
			yin = `<span class='bluetext'>${yin}</span>`;
		} else {
			yang = `<span class='firetext'>${yang}</span>`;
		}
		let start = "转换技，你使用牌指定/成为牌的目标后，你将：",
			end = "的牌数调整至均值，然后你可令一名其他角色执行相反效果";
		return `${start}阳：${yang}；阴：${yin}${end}`;
	},
	xu_hengjiang() {
		if (lib.config.extension_虚界_xu_zhouchu == "false") return "锁定技，准备阶段，你令你与一名其他角色横置（若所有其他角色均横置你跳过此流程），然后你随机获得所有横置的其他角色区域内的一张牌，出牌阶段结束后，若你拥有这些牌，你失去一点体力并弃置之，反之你回复一点体力";
		return lib.translate["xu_hengjiang_info"];
	},
	xu_kuangzhan() {
		if (lib.config.extension_虚界_xu_huaxiong == "false") return "当你回复一点体力后，你摸一张牌，若你的体力因此回复至上限，你失去一点体力并摸两张牌，然后视为使用一张不计入次数限制的【酒】。你可将一张红色‘战’当做【决斗】使用，一名角色陷入濒死时，你可将一张黑色‘战’当做【酒】对其使用";
		return lib.translate["xu_kuangzhan_info"];
	},
	xu_qingdi() {
		if (lib.config.extension_虚界_xu_huaxiong == "false") return "准备阶段，若你已受伤，你可以回复一点体力并摸一张牌，然后本回合结束时，你须弃置两张牌或失去一点体力。一名角色的回合结束后，若你于此回合未造成过伤害且受到过伤害，你失去一点体力并从牌堆中获得X张伤害牌（体力为一则不失去，X为你本回合受到的伤害次数），你将这些牌称为‘战’";
		return lib.translate["xu_qingdi_info"];
	},
	xu_gongqi() {
		if (lib.config.extension_虚界_xu_handang == "false") return "当你不因此技能使用或打出一张非基本牌后，你视为对一名角色使用一张【以逸待劳】，然后你可不计入次数地使用其中一张因此【以逸待劳】弃置的牌（X为中央区的花色数）";
		return lib.translate["xu_gongqi_info"];
	},
	xu_jiefan() {
		if (lib.config.extension_虚界_xu_handang == "false") return "当你使用一张普通锦囊牌后，若中央区花色含一种，你卜算一；两种，你计算与其他角色距离减一；三种，你摸一张牌；四种，你下张即时牌可增加一个目标";
		return lib.translate["xu_jiefan_info"];
	},
	xu_gue() {
		if (lib.config.extension_虚界_xu_huojun == "false") return "锁定技，<br>游戏开始时，你废除的你装备区<br>准备阶段，你随机恢复一个装备栏，随机使用一张对应副类别的装备牌，若没有已废除的装备栏，你摸三张牌。你杀死一名角色后，你摸一张牌并发动【孤扼】";
		return lib.translate["xu_gue_info"];
	},
	xu_eyu() {
		if (lib.config.extension_虚界_xu_huojun == "false") return "你可将手牌中一种类型的所有牌当做一张无次数限制的【杀】使用，根据你未被废除的装备栏，目标角色：武器，弃置一张基本牌或不可响应此牌；防具，受到此牌伤害翻倍；坐骑，受到此牌伤害后攻击范围-2直至其回合结束；宝物，受到此牌伤害后废除一个装备栏。";
		return lib.translate["xu_eyu_info"];
	},
	xu_mtongye() {
		if (lib.config.extension_虚界_xu_msunquan == "false") return "当你发动〖制衡〗后，若你区域的牌包含：1，三种类型，你摸一张牌；2，四种花色，你可弃置两张相同花色的牌，视为使用一张不计入次数的基本牌；都有，【制衡】视为未发动过";
		return lib.translate["xu_mtongye_info"];
	},
	xu_zhangchi() {
		if (lib.config.extension_虚界_xu_xin_xiahouyuan == "false") return "出牌阶段，若你能使用【杀】且你手牌中【闪】的数目为：0，你可摸一张牌，并将两张牌当【杀】使用；1，你可重铸并弃置一张牌，移动场上一张牌";
		return lib.translate["xu_zhangchi_info"];
	},
	xu_danshou() {
		if (lib.config.extension_虚界_xu_zhuran == "false") return "锁定技，<br>①当你成为一张基本牌/锦囊牌的目标后，你可以摸x张牌（x为你本回合成为此种牌目标次数且至多为三）若此时你的手牌数为最值你调整至均值（向上取整），若此牌目标数大于一，你令使用者代替你成为目标。<br>②当你一次性获得至少两张牌后，你本回合手牌上限加一，若y不小于4改为对至多y名角色造成一点伤害（y为你本回合【胆守②】发动次数）";
		return lib.translate["xu_danshou_info"];
	},
	xu_shebian() {
		if (lib.config.extension_虚界_xu_xiahouyuan == "false") return "当一名角色翻面/横置后，你可摸一张牌或令其回复一点体力";
		return lib.translate["xu_shebian_info"];
	},
	xu_zhengfeng() {
		if (lib.config.extension_虚界_xu_xin_yuanshao == "false") return "每轮开始后或出牌阶段限一次，你可以与任意名角色拼点，拼点完后，你选择一项：1、视为对赢的角色使用一张【杀】；2、赢的角色视为对所有没赢的角色使用一张【杀】。若赢的角色为你，你重置【争锋】。结算完成后，若你因此造成伤害，你摸X张牌（X为本次结算因【争锋】受到伤害的角色数）";
		return lib.translate["xu_zhengfeng_info"];
	},
	xu_zhuni() {
		if (lib.config.extension_虚界_xu_xin_yuanshao == "false") return "每回合限一次，当有角色使用【杀】指定一名角色为目标时，你可以令此【杀】对该目标外的所有其他角色无效，若有角色因此导致【杀】对其无效，此【杀】额外结算等同于无效角色的次数，否则目标角色弃置Y张牌（Y为本回合不因使用进入弃牌堆的牌数）。若使用者是你，你重置【诛逆】";
		return lib.translate["xu_zhuni_info"];
	},
	xu_jinao() {
		if (lib.config.extension_虚界_xu_yuanshao == "false") return "每回合限一次，你使用牌结算完成后，你可以重铸所有手牌（若你没有手牌改为失去一点体力并摸三张牌），然后若此牌为：红色，本回合你造成的伤害+1；黑色，你可弃置一名其他角色等量张牌";
		return lib.translate["xu_jinao_info"];
	},
	xu_jinv() {
		if (lib.config.extension_虚界_xu_xin_wanglang == "false") return "锁定技，当你使用/受到【杀】或【决斗】造成/的伤害时，防止之。当你使用【杀】或【决斗】指定/成为的目标时，你与对方拼点，没赢的角色须失去体力/减一点体力上限。你拼点时可改为用牌堆底的一张牌进行拼点，若你的拼点牌为装备牌，点数视为K";
		return lib.translate["xu_jinv_info"];
	},
	xu_bumie() {
		if (lib.config.extension_虚界_xuj_zhoutai == "false") return "锁定技，<br>①当你进入濒死状态时，你摸一张牌，你有77%概率将体力回复至上限并复原武将牌，然后你有44%概率可以对一名其他角色造成一点伤害<br>②你不能成为延时类锦囊的目标。当一名其他角色受到伤害后，你有55%概率摸一张牌<br>③轮次开始时，若你已死亡，你复活。你的手牌上限+你以此法复活的次数";
		return lib.translate["xu_bumie_info"];
	},
	xu_lvecheng() {
		if (lib.config.extension_虚界_xu_zhangmancheng == "false") return "限定技，准备阶段，你可获得你弃置的牌（无论它在何处），然后本回合你使用这些牌无次数限制，且本回合结束时，受到你伤害的角色随机弃置X张牌并受到你造成的X点雷电伤害（X为你本回合造成的伤害次数)";
		return lib.translate["xu_lvecheng_info"];
	},
	xu_kangkai() {
		if (lib.config.extension_虚界_xu_caoang == "false") return "锁定技，当一张非基本牌不因使用或打出进入弃牌堆后，你翻面，然后将其当无距离限制的【杀】使用，若此【杀】造成了伤害，你选择一项：1、令受伤角色回复一点体力；2、获得受伤角色区域内至多一张牌，若此牌可以使用，你使用之";
		return lib.translate["xu_kangkai_info"];
	},
	xu_wusheng() {
		if (lib.config.extension_虚界_xu_guanyu == "false") return "回合开始时，你可从两个分别包含‘武’、‘义’的技能名的技能选择一个获得直至你下次因此获得；一名角色发动一个技能名包含‘武’/‘义’的技能后，你摸一张牌；你造成伤害/受到伤害时，你从系统生成的三个对应时机的技能选择一个并发动";
		return lib.translate["xu_wusheng_info"];
	},
	xu_sheyan(player) {
		if (lib.config.extension_虚界_xu_dongyun == "false") return "每回合限X次，当一名角色不因技能使用即使牌指定目标后，你可为此牌增加/减少一个目标；一名角色因技能失去牌后，你可视为使用一张目标为Y的【五谷丰登】（X为你的体力值，Y为此次失去牌数）";
		return lib.translate["xu_sheyan_info"];
	},
	xu_shuangxiong(player) {
		let str = "转换技，";
		if (!player.storage.xu_shuangxiong) str += '<span class="bluetext">阴，受到伤害后，摸一张牌</span>；阳，造成伤害后，摸一张牌';
		else str += '阴，受到伤害后，摸一张牌；<span class="bluetext">阳，造成伤害后，摸一张牌</span>';
		return str;
	},
	xu_gongao(player) {
		if (player.storage.xu_gongao) return "锁定技，<br>①一名角色进入濒死状态时你加一点体力上限并回复一点体力<br>②当你使用牌造成伤害/受到牌的伤害时，你重铸一张同名牌并令此伤害加一";
		return "锁定技，一名角色进入濒死状态时你加一点体力上限并回复一点体力<br><span style='text-decoration:line-through'>当你使用牌造成伤害/受到牌的伤害时，你重铸一张同名牌并令伤害加一</span>";
	},
	xu_liwu(player) {
		const names = player.storage.xu_liwu_names || ["sha"];
		const str = `当你造成或受到牌的伤害后，`;
		let nameStr;
		if (names.length === 0) {
			nameStr = `【滚木】`;
		} else if (names.length === 1) {
			nameStr = `【${get.translation(names[0])}】`;
		} else if (names.length > 1) {
			const last = `【${get.translation(names[names.length - 1])}】`;
			const rest = names.slice(0, -1).map(n => `【${get.translation(n)}】`).join("、");
			nameStr = `${rest}或${last}`;
		}
		const extra = "当你的体力值为全场最低时，你视为拥有【渴血】。";
		const extraHtml = lib.config.extension_虚界_xu_mo_lvbu == "false" ? extra : `<span style='text-decoration:line-through'>${extra}</span>`;
		return str + `若为${nameStr}，你可以移去此牌名并发动最后一个技能，否则你可以加入此牌名并失去最后一个技能。` + extraHtml;
	},
	// 奕侧：显示当前三个类别（与初始类别不同的槽位蓝色高亮）
	xu_yice(player) {
		const info = get.info("xu_yice");
		const defaults = ["basic", "trick", "equip"];
		let slots = defaults;
		if (player && player.storage) slots = info.slots(player);
		const names = info.slotNames;
		return (
			"其他角色回合结束时，若其于此回合内使用的第一/二/三张牌类别分别为" +
			slots
				.map((type, index) => {
					const label = names[type] || type;
					return type !== defaults[index] ? `<span class="bluetext">${label}</span>` : label;
				})
				.join("、") +
			"，你可令其分配牌堆顶四张牌给你们。"
		);
	},
	xu_hengcha(player) {
		const items = Array.isArray(player?.storage?.xu_hengcha) ? player.storage.xu_hengcha : ["guohe", "juedou", "sha"];
		if (!items.length) {
			return '出牌阶段开始时，你可观看一名其他角色的手牌并选择对其视为使用一张：<span class="bluetext">【出其不意】</span>。当无项时，此技能改为视为使用【出其不意】。';
		}
		const listStr = items.map((name, idx) => `${idx + 1}.【${get.translation(name)}】`).join("；");
		return `出牌阶段开始时，你可观看一名其他角色的手牌并选择对其视为使用一张：${listStr}。当无项时，此技能改为视为使用【出其不意】。`;
	},
	xu_fuxi(player) {
		const items = Array.isArray(player?.storage?.xu_fuxi) ? player.storage.xu_fuxi : [];
		if (!items.length) {
			return "回合结束时，你可将【衡察】一个项移入此技能末尾。每轮每项限一次，其他角色结束阶段，你可对其视为使用一张：____";
		}
		const listStr = items.map((name, idx) => `<span class="bluetext">${idx + 1}.【${get.translation(name)}】</span>`).join("；");
		return `回合结束时，你可将【衡察】一个项移入此技能末尾。每轮每项限一次，其他角色结束阶段，你可对其视为使用一张：${listStr}`;
	},
	xu_yaoli(player) {
		const texts = {
			1: "1.不可被使用牌",
			2: "2.不可失去体力",
			3: "3.不可受到伤害",
			4: "4.不可使用手牌",
		};
		const items = Array.isArray(player?.storage?.xu_yaoli) ? player.storage.xu_yaoli : [1, 2, 3, 4];
		if (!items.length) {
			return '锁定技，你无需选择势力。你势力为神时，<span class="bluetext">（当前已无生效项）</span>。';
		}
		const body = items.map(id => texts[id]).join("；");
		const suffix = player && player.group !== "shen" ? ' <span class="bluetext">（当前势力非神，未生效）</span>' : "";
		return `锁定技，你无需选择势力。你势力为神时，${body}。${suffix}`;
	},
	xu_dianshi(player) {
		const isYin = !!player?.storage?.xu_dianshi;
		const p1 = isYin ? "①手牌" : '<span class="bluetext">①手牌</span>';
		const p2 = isYin ? '<span class="bluetext">②体力</span>' : "②体力";
		return `锁定技，转换技，每名角色限一次，当一名其他角色${p1}${p2}变化为0时，你删去【邀离】首项并令其将之调整至对应上限。若无可删项，你可将势力由神改为其他势力来发动。`;
	},
	xu_yingmou(player) {
		const defaults = ["shunshou", "huogong", "guohe"];
		const slots = Array.isArray(player?.storage?.xu_yingmou) && player.storage.xu_yingmou.length === 3 ? player.storage.xu_yingmou : defaults;
		const listStr = slots
			.map((name, idx) => {
				const text = `【${get.translation(name)}】`;
				return name !== defaults[idx] ? `<span class="bluetext">${text}</span>` : text;
			})
			.join("、");
		return `出牌阶段限一次，你可令一名角色从${listStr}中选一张视为使用。若有红色牌因此被弃置，使用者摸两张牌。`;
	},
	xu_xunji(player) {
		const isFull = lib.config.extension_虚界_xu_pangtong == "false";
		if (!isFull) {
			return "当一名其他角色手牌变为1时，你可对其视为使用【颖谋】内的一张牌且那个牌名改为【杀】。<span style='text-decoration:line-through'>若因此【颖谋】牌名全为【杀】，此技能的【杀】改为随机普通锦囊牌。</span>";
		}
		const targetWord = player?.storage?.xu_xunji_trick ? '<span class="bluetext">随机普通锦囊牌</span>' : "【杀】";
		return `当一名其他角色手牌变为1时，你可对其视为使用【颖谋】内的一张牌且那个牌名改为${targetWord}。若因此【颖谋】牌名全为【杀】，此技能的【杀】改为随机普通锦囊牌。`;
	},
	xu_cunshen(player) {
		let realmIdx = Number(player?.storage?.xu_cunshen_realm);
		if (!Number.isInteger(realmIdx) || realmIdx < 0 || realmIdx > 2) realmIdx = 0;
		const fmt = (active, text) => (active ? `<span class="bluetext">${text}</span>` : `<span style="opacity:0.65;">${text}</span>`);
		const tianText = fmt(realmIdx === 0, "天：判定区");
		const diText = fmt(realmIdx === 1, "地：手牌区");
		const renText = fmt(realmIdx === 2, "人：装备区");
		const isYin = !!player?.storage?.xu_cunshen;
		const yinText = fmt(isYin, "阴：【登斋】");
		const yangText = fmt(!isYin, "阳：【入靖】");
		return `转换技、锁定技。当你在${tianText}、${diText}、${renText}，区域内牌的花色相同时，令一名其他角色获得：${yinText}；${yangText}，直至其下回合结束。`;
	},
};
export const dynamicTranslate = block;
