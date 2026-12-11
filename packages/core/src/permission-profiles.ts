import {randomUUID} from 'node:crypto';
import {permissionProfileSchema,rolePresets,sameCapabilities,type Capabilities,type PermissionProfile} from '@lumina/contracts';
import type {LuminaDatabase} from '@lumina/storage';

const profilesKey='security-permission-profiles',bindingsKey='security-account-profiles';
const builtIns:PermissionProfile[]=(['parent','family','guest'] as const).map(key=>({id:`builtin:${key}`,name:{parent:'家长',family:'家人',guest:'访客'}[key],permissions:{...rolePresets[key]},builtIn:true}));
const normalize=(name:string)=>name.trim().normalize('NFKC').toLocaleLowerCase();
const reservedNames=new Set(['家长','家人','访客','Parent','Family','Guest','保護者','家族','ゲスト'].map(normalize));

export class PermissionProfiles{
 constructor(private db:LuminaDatabase){}
 private custom():PermissionProfile[]{
  const row=this.db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(profilesKey) as {value:string}|undefined;
  if(!row)return [];
  try{const profiles=permissionProfileSchema.array().max(50).parse(JSON.parse(row.value));if(profiles.some(p=>p.builtIn||!p.id.startsWith('custom:')))throw Error();return profiles;}
  catch{throw new Error('权限方案数据异常，请从备份恢复或联系维护者');}
 }
 list(){return [...builtIns,...this.custom()];}
 private write(profiles:PermissionProfile[]){this.db.prepare('INSERT INTO settings(key,value_json) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run(profilesKey,JSON.stringify(profiles));}
 private bindings():Record<string,string>{const row=this.db.prepare('SELECT value_json AS value FROM settings WHERE key=?').get(bindingsKey) as {value:string}|undefined;return row?JSON.parse(row.value):{};}
 bind(accountId:string,id:string|null){const bindings=this.bindings();if(id)bindings[accountId]=id;else delete bindings[accountId];this.db.prepare('INSERT INTO settings(key,value_json) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run(bindingsKey,JSON.stringify(bindings));}
 selection(accountId:string,permissions:Capabilities){const profiles=this.list(),saved=profiles.find(p=>p.id===this.bindings()[accountId]&&sameCapabilities(p.permissions,permissions));return saved?.id??profiles.find(p=>p.builtIn&&sameCapabilities(p.permissions,permissions))?.id??null;}
 assertSelection(id:string|undefined|null,permissions:Capabilities){if(!id)return;const profile=this.list().find(p=>p.id===id);if(!profile||!sameCapabilities(profile.permissions,permissions))throw new Error('权限方案已变化，请重新选择后保存');}
 save(input:{id?:string;name:string;permissions:Capabilities}){
  const profiles=this.custom(),name=input.name.trim(),existing=input.id?profiles.find(p=>p.id===input.id):null;
  if(input.id&&!existing)throw new Error('内置预设不能覆盖，请另存为自定义方案');
  if(reservedNames.has(normalize(name))||profiles.some(p=>p.id!==input.id&&normalize(p.name)===normalize(name)))throw new Error('权限方案名称已存在');
  if(!input.id&&profiles.length>=50)throw new Error('自定义权限方案最多50个');
  const profile:PermissionProfile={id:existing?.id??`custom:${randomUUID()}`,name,permissions:{...input.permissions},builtIn:false};
  this.write(existing?profiles.map(p=>p.id===profile.id?profile:p):[...profiles,profile]);return profile;
 }
 delete(id:string){const profiles=this.custom();if(!profiles.some(p=>p.id===id))throw new Error('内置预设不能删除');this.write(profiles.filter(p=>p.id!==id));for(const [accountId,selected] of Object.entries(this.bindings()))if(selected===id)this.bind(accountId,null);}
}
