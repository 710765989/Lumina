import { StrictMode } from 'react';
import {WindowCloseDialog} from './WindowCloseDialog';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './styles-m1.css';
import './styles-m2.css';
import './styles-interactions.css';
import './styles-data-protection.css';
import './styles-security.css';
import '../../shared/watermark.css';
import './styles-dark.css';
import './sidebar.css';
import './responsive.css';
import '../../shared/hdr-badge.css';
import '../../shared/control-spacing.css';
import {applyUiTheme,readUiTheme} from './theme';
import {initializeLanguage} from './i18n';
import {consumeRestoredPreferences} from './restore-preferences';
import {userErrorMessage} from './user-error';
let starting=false,started=false;
const stopRetry=window.lumina.onStartupRetry(()=>void start());

async function start(){
 if(starting||started)return;starting=true;
 try{
  const security=await window.lumina.command({type:'security.status'});
  if(!security.enabled||security.user?.role==='admin')await consumeRestoredPreferences();

 applyUiTheme(readUiTheme());await initializeLanguage();const [{AppM1:App},{SecurityBoundary}]=await Promise.all([import('./AppM1'),import('./SecurityBoundary')]);createRoot(document.getElementById('root')!).render(<StrictMode><SecurityBoundary><App /></SecurityBoundary><WindowCloseDialog/></StrictMode>);started=true;stopRetry();
 }catch(reason){window.lumina.startup({phase:'error',message:userErrorMessage(reason)});}
 finally{starting=false;}
}
void start();
