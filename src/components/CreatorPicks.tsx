import {creatorPicks,websitePicks} from '@/lib/creator-picks.mjs';
import {FeaturedPicks} from './FeaturedPicks';
import {ToolkitArtwork} from './ToolkitArtwork';

export function CreatorPicks(){
 const skills=creatorPicks.map(item=>({...item,artwork:<ToolkitArtwork kind={item.kind}/>}));
 return <FeaturedPicks groups={[
  {id:'skills',label:'正在用的 Skills',items:skills},
  {id:'websites',label:'常逛的网站',items:websitePicks()},
 ]}/>;
}
