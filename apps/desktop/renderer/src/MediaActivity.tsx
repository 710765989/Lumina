import {createContext,useContext} from 'react';
import {useDesktopVisible} from './window-activity';

// Keep page navigation/filter/scroll state, but let hidden pages release decoded
// image surfaces and automatic players. The same DOM nodes are reused on return.
export const MediaActivity=createContext(true);
export const useMediaActivity=()=>{const page=useContext(MediaActivity),visible=useDesktopVisible();return page&&visible;};
