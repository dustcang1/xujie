// characterSort.js
import { characterData } from './characterData.js';

// 定义明确的势力分组
const groupMapping = {
    'wei': 'xu_groupwei',
    'shu': 'xu_groupshu',
    'wu': 'xu_groupwu',
    'jin': 'xu_groupjin',
    'shen': 'xu_groupshen',
    'devil': 'xu_groupdevil',
    'xu_xijin': 'xu_groupxu_xijin',
    'xu_han': 'xu_groupxu_han',
    // 其他未匹配的全部归入群雄
};

// 默认群雄分组名
const DEFAULT_GROUP = 'xu_groupqun';

function generateCharacterSort() {
    // 初始化分组对象
    const groups = {
        xu_groupshen: [],
        xu_groupdevil: [],
        xu_groupwei: [],
        xu_groupshu: [],
        xu_groupwu: [],
        xu_groupqun: [],
        xu_groupjin: [],
        xu_groupxu_xijin: [],
        xu_groupxu_han: [],
    };

    // 遍历所有武将
    for (const [charId, charInfo] of Object.entries(characterData)) {
        if (!charInfo.group) {
            // 没有 group 属性的默认归入群雄
            groups[DEFAULT_GROUP].push(charId);
            continue;
        }
        
        const targetGroup = groupMapping[charInfo.group];
        if (targetGroup) {
            // 属于魏蜀吴晋，放入对应分组
            groups[targetGroup].push(charId);
        } else {
            // 不属于魏蜀吴晋，归入群雄
            groups[DEFAULT_GROUP].push(charId);
        }
    }

    return {
        mode_extension_虚界: groups,
    };
}

export const characterSort = generateCharacterSort();