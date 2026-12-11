import {expect,it} from 'vitest';
import {viewerPoint} from '../apps/desktop/mobile/viewer-coordinates';
it('maps normal pointer locations to viewing coordinates without losing the tapped point',()=>{
 expect(viewerPoint(90,150,{left:20,top:50,width:300,height:400},300,400,false)).toEqual({x:70,y:100});
});
it('inverts the manual clockwise rotation for taps, drags and pinch anchors',()=>{
 const rect={left:50,top:20,width:300,height:800};
 expect(viewerPoint(200,420,rect,800,300,true)).toEqual({x:400,y:150});
 expect(viewerPoint(230,500,rect,800,300,true)).toEqual({x:480,y:120});
});
