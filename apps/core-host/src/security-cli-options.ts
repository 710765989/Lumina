import path from 'node:path';
export function parseSecurityOptions(args:string[]){
 const values:Record<string,string>={},words:string[]=[];let yes=false;
 const names=new Set(['data','lang','username','directory','role','from','to','query','result','offset','limit']);
 for(let i=0;i<args.length;i++){
  const arg=args[i]!;if(arg==='--yes'){yes=true;continue;}if(arg==='--help'||arg==='-h')return {help:true,values,yes,group:'',action:''};
  if(!arg.startsWith('-')){words.push(arg);continue;}
  const name=arg.slice(2);if(!names.has(name))throw new Error('不支持的命令行参数：'+arg);
  const value=args[++i];if(!value||value.startsWith('--')||values[name]!==undefined)throw new Error('参数缺少值或重复：'+arg);values[name]=value;
 }
 const [group='',action='']=words;
 const commands:Record<string,string[]>= {status:[''],accounts:['list','enable','disable'],root:['reset-password','set-role','unlock-vault'],audit:['list','export'],index:['check','rebuild'],export:['metadata']};
 if(words.length>2||!commands[group]?.includes(action))throw new Error('不支持的救援命令');
 if(values.lang&&!['zh-CN','en','ja'].includes(values.lang))throw new Error('语言必须为 zh-CN、en 或 ja');
 if(values.role&&!['admin','member'].includes(values.role))throw new Error('角色必须为 admin 或 member');
 if(values.result&&!['success','denied','failed'].includes(values.result))throw new Error('审计结果必须为 success、denied 或 failed');
 for(const key of ['offset','limit'])if(values[key]!==undefined&&(!/^\d+$/u.test(values[key]!)||!Number.isSafeInteger(Number(values[key]))||Number(values[key])<(key==='limit'?1:0)||key==='limit'&&Number(values[key])>100))throw new Error('分页参数无效');
 for(const key of ['from','to'])if(values[key]&&!/^\d{4}-\d{2}-\d{2}$/u.test(values[key]!))throw new Error('日期必须使用 YYYY-MM-DD 格式');
 for(const key of ['from','to'])if(values[key]&&(Number.isNaN(Date.parse(values[key]!))||new Date(values[key]!).toISOString().slice(0,10)!==values[key]))throw new Error('日期无效');
 if(values.from&&values.to&&values.from>values.to)throw new Error('开始时间不能晚于结束时间');
 if(values.query&&values.query.length>200)throw new Error('搜索内容过长');
 if(values.username&&values.username.length>64)throw new Error('账号名过长');
 if(values.from||values.to){if(group!=='audit'||action!=='export')throw new Error('日期范围仅用于审计导出');}
 for(const key of ['data','directory'])if(values[key])values[key]=path.resolve(values[key]!);
 return {help:false,values,yes,group,action};
}
