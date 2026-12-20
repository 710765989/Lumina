// Runs in either renderer. Exclude continuous controls and scrolling media strips.
export function controlSpacing() {
 const controls=[...document.querySelectorAll('button,select')].filter(el=>
  el.getClientRects().length && el.offsetWidth && el.offsetHeight && getComputedStyle(el).visibility==='visible'
  && !el.closest('[hidden],.sidebar,.filmstrip,.axis-months,[aria-hidden=true],.sort-control,.filter-group,.permission-profile,.context-menu,.sort-menu,.album-action-menu,.login-record,.tag-submenu'));
 const issues=[],pairs=[],selects=[];
 const context=document.createElement('canvas').getContext('2d');
 for(const el of controls){
  const name=el.getAttribute('aria-label')||el.title||el.innerText?.trim().slice(0,18);
  const s=getComputedStyle(el),r=el.getBoundingClientRect();
  if(el.matches('select:not([size]):not([multiple])')){
   const inset=parseFloat(s.paddingLeft),reserved=parseFloat(s.paddingRight);
   const arrow=s.backgroundPositionX;
   if(s.appearance!=='none'||!s.backgroundImage.includes('svg')||!arrow.includes(inset+'px')||reserved<inset+20)issues.push(['arrow',name,inset,arrow,reserved]);
   context.font=s.font;
   const need=Math.ceil(context.measureText(el.selectedOptions[0]?.text||'').width);
   const available=el.clientWidth-inset-reserved;
   selects.push({name,inset,arrow,need,available});
   if(el.matches('.view-select,.view-controls select,.mobile-sort-controls select,.language')&&need>available+1)issues.push(['text',name,need,available]);
  }
  const other=el.nextElementSibling;
  if(!other?.matches('button,select')||!controls.includes(other)||s.position==='absolute'||getComputedStyle(other).position==='absolute')continue;
  const rect=other.getBoundingClientRect();
  const dx=Math.max(rect.left-r.right,r.left-rect.right),dy=Math.max(rect.top-r.bottom,r.top-rect.bottom);
  const gap=Math.round(Math.max(dx,dy));
  const pair=[el.parentElement.className,name,gap];
  pairs.push(pair);
  if(gap<4)issues.push(['gap',...pair]);
 }
 return {count:controls.length,pairs,selects,issues};
}
