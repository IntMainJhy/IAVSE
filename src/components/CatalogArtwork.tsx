import '@/app/catalog-artwork.css';
import {BookOpen, Boxes, Brain, Bug, CodeXml, Cog, Compass, FileText, HeartHandshake, Layers, MessagesSquare, MousePointerClick, Palette, PanelsTopLeft, PenTool, Play, Scale, ShieldCheck, Sparkles, Terminal, Waypoints, type LucideIcon} from 'lucide-react';

// The small drawings describe each task. No remote icon service or site requests.
const symbols:Record<string,LucideIcon>={
 engineering:CodeXml,design:PenTool,testing:Bug,motion:Play,knowledge:BookOpen,agents:MessagesSquare,
 'getting-started':Compass,community:HeartHandshake,moderation:ShieldCheck,connect:Waypoints,
 'iavse-legal-consultation':Scale,'webapp-testing':MousePointerClick,'mcp-builder':Boxes,
 'skill-creator':Cog,'frontend-design':PanelsTopLeft,'canvas-design':PenTool,'theme-factory':Palette,
 'brand-guidelines':Layers,'writing-plans':FileText,brainstorming:Brain,vibehub:Terminal,
 stylekit:Palette,vibeui:Sparkles,
};

export function SkillCategoryIcon({category}:{category:string}){
 const Symbol=symbols[category]??Sparkles;
 return <Symbol size={16} strokeWidth={1.9} aria-hidden="true"/>;
}

function taskDrawing(id:string){
 switch(id){
  case 'react-best-practices':
  case 'reactbits':
   return <g stroke="#3268be" strokeWidth="2.1">
    {[0,60,120].map(angle=><ellipse key={angle} cx="24" cy="24" rx="20" ry="8" transform={'rotate('+angle+' 24 24)'}/>)}
    <circle cx="24" cy="24" r="3.6" fill="#3268be" stroke="none"/>
   </g>;
  case 'composition-patterns':
   return <><path fill="#8795f0" d="m5 29 19-9 19 9-19 10z"/><path fill="#bdc9ff" d="m5 22 19-9 19 9-19 10z"/><path fill="white" d="M5 15 24 6l19 9-19 10z"/><path stroke="#5268c4" d="m18 15 6-3 6 3-6 3z"/></>;
  case 'impeccable':
  case 'brand-identity':
   return <><path fill="#b69bfa" d="M10 11h17l10 20-14 10L8 28z"/><path fill="white" d="M10 11l10 12m3 18 14-10"/><circle cx="22" cy="25" r="3.5" fill="white"/><path fill="#ffd282" d="m36 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/></>;
  case 'iavse-rbp-design-system':
  case 'ui-ux-pro-max':
   return <><rect x="6" y="6" width="16" height="16" rx="4" fill="#b0a0ff"/><circle cx="34" cy="14" r="8" fill="#ffd09a"/><path d="M6 41 14 26l8 15z" fill="#98c7ff"/><path d="M27 33h14m-7-7v15" strokeWidth="4"/></>;
  case 'iavse-rbp-scroll-reveal':
  case 'gsap':
   return <><path d="M5 35C22 35 23 12 41 12" stroke="#6550af" strokeDasharray="3 4"/><circle cx="10" cy="34" r="5" fill="#f6adcd"/><path d="m29 23 3-16 12 11z" fill="#baa3ff"/><path d="M14 12h7m-3.5-3.5v7"/></>;
  case 'iavse-rbp-page-integration':
  case 'showcase':
  case 'desktop':
   return <><rect x="5" y="7" width="37" height="32" rx="5" fill="#fff"/><path fill="#b1bdfe" d="M5 16v-4a5 5 0 0 1 5-5h27a5 5 0 0 1 5 5v4z"/><path d="M11 11.5h1m4 0h1M12 23h10m-10 6h6"/><path d="m27 23 15 8-6 2-2 7z" fill="#ffcb86"/></>;
  case 'systematic-debugging':
   return <><path d="m30 30 11 11" strokeWidth="5"/><circle cx="21" cy="21" r="15" fill="#ffcf97"/><rect x="16" y="16" width="10" height="13" rx="5" fill="white"/><path d="M16 19h10m-14 3h4m10 0h4m-12-6-2-3m8 3 2-3"/></>;
  case 'test-driven-development':
   return <><rect x="9" y="7" width="29" height="34" rx="5" fill="#fff"/><rect x="17" y="4" width="13" height="7" rx="2" fill="#ffbe82"/><path d="M16 20h11m-11 6h6"/><circle cx="33" cy="33" r="10" fill="#ffcf97"/><path d="m28 33 3 3 6-6"/></>;
  case 'json-canvas':
   return <><path d="M12 18v16h14M18 12h16v14"/><rect x="5" y="5" width="15" height="14" rx="3" fill="#acc9ff"/><circle cx="34" cy="12" r="6" fill="#ffcd94"/><rect x="23" y="26" width="20" height="15" rx="3" fill="#a2ddef"/></>;
  case 'mdn':
   return <><rect x="3" y="7" width="42" height="34" rx="6" fill="#273c69"/><path d="m15 19-7 6 7 6m18-12 7 6-7 6" stroke="white" strokeWidth="2.6"/><path d="m27 15-6 19" stroke="#90d7ff" strokeWidth="3"/></>;
  case 'apple-hig':
   return <><rect x="10" y="4" width="25" height="40" rx="6" fill="#fff"/><path d="M20 9h5m-6 30h7"/><rect x="15" y="14" width="15" height="9" rx="2" fill="#baa8ff"/><path d="M16 28h7m-7 5h4"/><path fill="#ffcb86" d="M26 33 40 19l4 4-14 14-6 2z"/></>;
  case 'dimensional-drawing':
  case 'threejs':
   return <><path fill="#fcc7de" d="M5 14 24 4l19 10v20L24 44 5 34z"/><path fill="#fff" d="m5 14 19 10 19-10L24 4z"/><path d="M24 24v20m-9-25 18-10M15 19v20M5 24l19 10 19-10"/></>;
  case 'figma-community':
   return <g stroke="none"><path d="M24 4h-7a7 7 0 0 0 0 14h7" fill="#ed6949"/><path d="M24 4h7a7 7 0 0 1 0 14h-7" fill="#ff9688"/><path d="M24 18h-7a7 7 0 0 0 0 14h7" fill="#8658d0"/><circle cx="31" cy="25" r="7" fill="#55adda"/><path d="M24 32h-7a7 7 0 1 0 7 7z" fill="#27a69e"/></g>;
  case 'geist':return <path fill="currentColor" d="M24 7 44 40H4Z"/>;
  case 'shadcn':return <path strokeWidth="4" d="M7 39 39 7M24 39l15-15"/>;
  case 'radix':return <g fill="currentColor" stroke="none"><path d="M7 5h17v19H7zm17 19v19a9.5 9.5 0 0 1 0-19"/><circle cx="35" cy="14" r="8"/></g>;
  default:return null;
 }
}

export function CatalogArtwork({id,category,mark,coverId}:{id:string;category:string;mark?:string;coverId?:string}){
 const drawing=taskDrawing(id);
 const Symbol=symbols[id]??symbols[category]??FileText;
 return <span className="catalog-artwork" aria-hidden="true">
  {coverId?<img src={'/media/'+coverId} alt="" width={46} height={46} loading="lazy"/>:
   drawing?<svg viewBox="0 0 48 48" stroke="currentColor" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{drawing}</svg>:
   mark&&!symbols[id]?<span>{mark}</span>:<Symbol size={28} strokeWidth={1.65}/>}
 </span>;
}
