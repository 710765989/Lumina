import {userErrorMessage} from '@lumina/contracts';
export {userErrorMessage as startupErrorMessage};
export function coreHostError(stderr:string){
 const text=stderr.trim();return userErrorMessage(text||'Lumina core host exited');
}
