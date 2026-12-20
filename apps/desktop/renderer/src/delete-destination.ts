const modes=['software','system','permanent','index'];
const key=(account?:string)=>'lumina.delete.destination.'+(account??'local');
export function lastDestination(account?:string){
 try{
  const value=localStorage.getItem(key(account));
  return value&&modes.includes(value)?value:undefined;
 }catch{return undefined;}
}
export function rememberDestination(account:string|undefined,mode:string){
 if(!modes.includes(mode))return;
 try{localStorage.setItem(key(account),mode);}catch{/* The operation has already succeeded. */}
}
