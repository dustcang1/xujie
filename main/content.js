import {lib,game,ui,get,ai,_status} from '../../../noname.js'
export async function content(config,pack){
  Array.prototype.contains = Array.prototype.includes;
	  //S武将
	  lib.rank.rarity.rare.addArray([]);
	  //SS武将
	  lib.rank.rarity.epic.addArray(['xu_lingtong','xu_wanglang','xu_dongzhuo','xu_xuyou','xu_caoang','xu_liangxing','xu_zhuran','xu_dongyun','xu_xiahouyuan','xu_zhangjiao','xu_ganning','xu_zhouyu','xu_handang','xu_huojun','xu_zhaoyun','xu_yanliangwenchou','xu_sp_machao','xu_guanning','xu_yuanshao','xu_xin_yuanshao','xu_xin_wanglang','xu_mou_sunquan','xu_guanyu','xu_zhangmancheng','xu_caiyong','xu_xiahouba','xu_huaxiong','xu_zhouchu','xu_guojia','xu_gongsunyuan','xu_gongsundu','xu_sunquan','xu_xin_zhaoyun','xu_yan_buzhi','xu_yan_sunquan','xu_yan_lvdai','xu_dongyun','xu_yanyan','xu_cenhun','xu_wenyang','xu_zhangliao','xu_wangping','xu_shen_zhonghui','xu_lukang','xu_yi_liubei','xu_simashi','xu_liubian','xu_xin_caoang','xu_xin_xuyou','xu_gurong','xu_xin_dongzhuo','xu_jiling','xu_sunxiu','xu_lvmeng','xu_mou_yuanshao','xu_simazhao','xu_xiangyu','xu_jiangwei','xu_xin_simashi','xu_caoren','xu_dengai','xu_tengyin','xu_jiaxu','xu_zhugezhan','xu_yan_zhouyu','xu_sp_menghuo','xu_xin_lvmeng','xu_wangbi','xu_xin_liubian','xu_guanlu','xu_xin_zhangjiao','xu_yan_caocao','xu_weihuacun','xu_han_caocao','xu_han_liubei','xu_han_zhangjiao','xu_han_zhangrang','xu_han_dongzhuo','xu_qun_yuanshao','xu_liubiao','xu_liuyan','xu_liuyu','xu_han_fuwan','xu_gongsunzan']);
	  //SSS武将
	  lib.rank.rarity.legend.addArray(['xu_shen_zhoutai','xu_shen_lvbu','xu_sunce',"xu_shen_zhangjiao",'xu_shen_zhangliao','xu_zhaoxiang','xu_zhugedan','xu_shen_machao','xu_quyi','xu_xin_xiahouyuan','xu_shen_ganning','xu_xushao','xu_shen_zhugeliang']);
	};
