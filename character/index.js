import { lib, game, ui, get, ai, _status } from "../../../noname.js";
import { config } from "../main/config.js";
import { characterData } from "./characterData.js";
import { characterIntro } from "./characterIntro.js";
import { characterReplace } from "./characterReplace.js";
import { characterSort } from "./characterSort.js";
import { characterSubstitute } from "./characterSubstitute.js";
import { characterTitle } from "./characterTitle.js";
import { perfectPair } from "./perfectPair.js";
import { skill } from "./skill.js";
import { translate } from "./translate.js";
import { dynamicTranslate } from "./dynamicTranslate.js";
import { syncXujieCharacterPack } from "./packSync.js";

let block = {
	name: "mode_extension_虚界",
	connect: true,
	character: { ...characterData }, //武将信息
	characterIntro: { ...characterIntro }, //武将简介
	characterReplace: { ...characterReplace }, //武将切换
	characterSort: { ...characterSort }, //武将分类
	characterTitle: { ...characterTitle }, //武将称号
	characterSubstitute: { ...characterSubstitute }, //转换技切换皮肤
	perfectPair: { ...perfectPair }, //珠联璧合
	skill: { ...skill },
	translate: translate, //翻译信息
	dynamicTranslate: dynamicTranslate, //动态翻译
};

if (lib.device || lib.node) {
	if (!_status.postReconnect.xuje)
		_status.postReconnect.xuje = [
			function (list, info) {
				for (let i in list) {
					lib.character[i] = list[i];
				}
				for (let i in info) if (!lib.translate[i]) lib.translate[i] = info[i];
			},
			{},
			{},
		];
	syncXujieCharacterPack(characterData, translate);
}
export const character = block;
