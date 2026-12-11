import {expect,it} from 'vitest';
import {mergeTagSummaries,type TagSummary} from '../apps/desktop/renderer/src/tag-assignment-summary';

const parent=(changes:Partial<TagSummary>={}):TagSummary=>({key:'["A"]',path:'A',pathIds:['A'],name:'A',count:1000,inherited:true,coveredByDescendants:true,descendantPaths:['A > B'],...changes});
it('keeps a parent visible if a later or earlier batch contains a media with only the parent',()=>{
 const covered=[parent()],standalone=[parent({count:1,inherited:false,coveredByDescendants:false,descendantPaths:[]})];
 for(const batches of [[covered,standalone],[standalone,covered]])expect(mergeTagSummaries(batches)).toMatchObject([{count:1001,inherited:false,coveredByDescendants:false,descendantPaths:['A > B']}]);
});
it('merges all descendant branches for parent removal while retaining shared paths and partial counts',()=>{
 const shared:TagSummary={key:'["other","B"]',path:'other > B',pathIds:['other','B'],name:'B',count:4,coveredByDescendants:false};
 const summary=mergeTagSummaries([[parent(),shared],[parent({count:4,descendantPaths:['A > C']})]]);
 expect(summary.find(row=>row.key==='["A"]')).toMatchObject({count:1004,coveredByDescendants:true,descendantPaths:['A > B','A > C']});expect(summary.find(row=>row.key===shared.key)?.count).toBe(4);
});
