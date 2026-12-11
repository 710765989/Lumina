import {it,expect} from 'vitest';
import {parseSecurityOptions as parse} from './security-cli-options.js';
it('supports public flags and validates before secret prompts',()=>{
 expect(parse(['audit','list','--query','login','--limit','20','--offset','10']).values).toMatchObject({query:'login',limit:'20',offset:'10'});
 expect(parse(['root','set-role','--username','admin','--role','admin','--yes']).yes).toBe(true);
 expect(parse(['--help']).help).toBe(true);
 for(const args of [[],['root','invalid'],['audit','list','--limit','0'],['audit','list','--offset','-1'],['audit','list','--result','x'],['root','set-role','--role','root'],['status','--data'],['status','--password','secret'],['status','--recovery-code','secret'],['audit','export','--from','2026-02-30'],['audit','export','--from','2026-12-11','--to','2026-12-10'],['status','--lang','de']])expect(()=>parse(args)).toThrow();
});
