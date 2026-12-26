import Link from 'next/link';
import type {ReactNode} from 'react';
import {ChevronDown,Plus,Sparkles} from 'lucide-react';
import {FeaturedPicks,type FeaturedPick} from './FeaturedPicks';

export function CatalogHeading({title,description,action,href}:{title:string;description:string;action:string;href:string}){
 return <header className="collection-heading">
  <div><h1>{title}</h1><p>{description}</p></div>
  <Link className="collection-share" href={href}><Plus size={17} aria-hidden="true"/>{action}</Link>
 </header>;
}

export function CatalogResults({children,title,items}:{children:ReactNode;title:string;items:FeaturedPick[]}){
 return <div className="collection-results">
  <div className="catalog-result-info">{children}</div>
  {items.length>0&&<details className="collection-picks">
   <summary><Sparkles size={16} aria-hidden="true"/>{title}<ChevronDown size={16} aria-hidden="true"/></summary>
   <FeaturedPicks title={title} groups={[{id:'recommended',label:title,items}]}/>
  </details>}
 </div>;
}
