import {useEffect,useState} from 'react';
import {mobileImages} from './image-resources';
export function useImage(url:string|null,attempt=0,reuseThumbnail=false){
 const [state,setState]=useState<{key:string|null;attempt:number;src?:string;failed:boolean}>({key:url,attempt,failed:false});
 useEffect(()=>{setState({key:url,attempt,failed:false});if(!url)return;return mobileImages.acquire(url,{ready:src=>setState({key:url,attempt,src,failed:false}),error:()=>setState({key:url,attempt,failed:true})},reuseThumbnail);},[url,attempt,reuseThumbnail]);
 return state.key===url&&state.attempt===attempt?state:{key:url,attempt,failed:false,src:undefined};
}
