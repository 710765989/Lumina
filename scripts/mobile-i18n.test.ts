import {expect,it} from 'vitest';
import {translator} from '../apps/desktop/mobile/i18n';

it('localizes the mobile connection/library labels and interpolates pairing expiry text',()=>{
 for(const language of ['zh-CN','en','ja'] as const){const t=translator(language);expect(t('局域网状态')).not.toBe('');expect(t('有效期至 {0}',['12:30'])).not.toContain('{0}');}
 expect(translator('en')('有效期至 {0}',['12:30'])).toBe('Valid until 12:30');expect(translator('ja')('个下级相册')).toBe('個の子アルバム');
 for(const language of ['en','ja'] as const)for(const key of ['兼容播放','正在准备兼容视频…','重试兼容播放','使用原视频','添加到主屏幕','将 Lumina 添加到主屏幕','通过浏览器分享菜单添加，无需等待安装弹窗。','安装手机信任证书','下载手机信任证书','下载被拦截？打开备用证书设置页','选择手机系统','更多','连接帮助与关于','返回登录','电脑端版本','连接信息','连接电脑后显示','当前账号','访问地址','旋转屏幕','恢复屏幕方向','全屏显示','退出全屏','关闭提示','当前浏览器不支持系统全屏，已切换为页面全屏。'])expect(translator(language)(key)).not.toBe(key);
 for(const language of ['en','ja'] as const)for(const key of ['账号登录','登录账号','密码','登录并查看','账号或密码错误，或账号已停用','登录尝试过多，请在5分钟后重试','账号操作正在处理中，请稍候','连接已失效，请重新登录或使用配对码连接。'])expect(translator(language)(key)).not.toBe(key);
});
