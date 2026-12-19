import { lib, game, ui, get, ai, _status } from "../../../noname.js";
let block = {
	//武将称号
	// xu_wanglang: "凤鹛", // 世子之争素来如此，朕予注释已是仁慈！
	xu_wangshuang: "遏北的悍锋",
	xu_yuanshen: "高贵的名门",
	xu_shen_zhoutai: "不灭神躯",
	xu_shen_lvbu: "监兵噬魅",
	xu_lingtong: "挥戈卷虏",
	xu_sunce: "江东小王八",
	xu_quyi: "竞驹伏骊",
	xu_shen_zhangjiao: "符祝太平",

	//处咅是
	xu_xin_wanglang: "斗阵刚魂",
	xu_caoang: "殉身捍君",
	xu_xuyou: "汉祚谋倾",
	xu_sb_yuanshao: "冀北盟烬",

	//Kim御马
	xu_mou_sunquan: "荡定江东",
	xu_xin_xiahouyuan: "疾风迅雷势",
	xu_handang: "石城侯",
	xu_yanliangwenchou: "死斗不已",
	xu_lvmeng: "趋之若鹜",
    xu_xin_liubian: "虬鸩秦楚",
	xu_huangfusong: "盖世奇英",

	//南德忆见
	xu_xin_yuanshao: "拔剑而起",
	xu_dongzhuo: "翦覆四海",
	xu_caiyong: "琴韵鹤友",
	xu_xin_zhaoyun: "天武耆龙",
	xu_yanyan: "虽老亦战",
	xu_yi_liubei: "不复往昔",
	xu_zhaoxiang: "拾梅鹊影",
	xu_xin_caoang: "取义成仁",
	xu_simazhao: "独袄吞天",
	xu_xin_simashi: "备武行役",
	xu_xiangyu: "西楚霸王",
	xu_wangbi: "",

	//訾灵
	xu_wanglang: "动行止荒",
	xu_wenyang: "只身入云",
	xu_cenhun: "倾权攥财",
	xu_zhangliao: "直势协力",
	xu_wangping: "行若倾雨",
	xu_shen_zhonghui: "瘟卷病席",
	xu_lukang: "稚童雄望",
	xu_simashi: "旷廷皆爪",
	xu_jiling: "兵戈踏骨",
	xu_liubian: "腹毒遗身",
	xu_xin_dongzhuo: "横断朝野",
	xu_xin_xuyou: "短滞鼠目",
	xu_sunxiu: "戈筹交错",
	xu_gurong: "善保己身",

	//鹡鸰
	xu_huojun: "堅磐石銳",
	xu_yuanshao: "萬仞傾魁",
	xu_zhangmancheng: "黃巾蟻附",
	xu_xiahouba: "烈膽奔霆",
	xu_gongsunkang: "辽东枭虎",
	xu_huaxiong: "汜水狂驍",
	xu_zhouchu: "義除三害",
	xu_gongsunyuan: "禍弈遼東",
	xu_gongsundu: "滄溟裂疆",
	xu_yan_zhouyu: "雅宴絕弦",
	xu_yan_buzhi: "宴刃藏鋒",
	xu_yan_lvdai: "樽前斧鉞",
	xu_yan_sunquan: "宴主",

	// 此路不通
	xu_jiangqin: "豪侠尚义",
	xu_xin_lvmeng: "武略英博",
	// 云雾梦叶
	xu_mo_lvbu: "巨口嚼六合",
	// 訾灵
	xu_xunyou: "奇策灵佐",
	xu_dongzhao: "裹玺藏渊",
	// 南德忆见
	xu_liuxie: "真龙天子",
	xu_mou_zhangjiao: "时代的先驱",
	// 此路不通
	xu_sunjiao: "轻财能施",
	xu_chengyu: "捻须细观",
	xu_tuti: "屯戍难易",
	xu_xin_shen_zhangjiao: "苍生之唤",
	xu_xin_zhugedan: "一剑而斥",
	xu_xin_dengai: "矫然的壮士",
	xu_pangtong: "凤智舛途",
	xu_yan_caocao: "对食论雄",
	xu_weihuacun: "化境登仙",
	xu_yangxianrong: "荣辱由时",
};
export const characterTitle = block;
