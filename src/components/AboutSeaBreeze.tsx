'use client';

import {useState} from 'react';
import {useAboutReducedMotion} from './rbp/about/use-about-motion';
import {LandingScene} from './landing/LandingScene';
import {useLocale} from './LocaleProvider';
import {Icon} from './Icons';
import '@/app/home-styles.css';

/** Keep the original scene separate from the server-rendered page introduction. */
export function AboutSeaBreeze() {
 const {locale} = useLocale();
 const say = (zh: string, en: string, ja: string) => locale === 'en' ? en : locale === 'ja' ? ja : zh;
 const quiet = useAboutReducedMotion();
 const [paused, setPaused] = useState(false);
 const still = quiet || paused;
 const label = paused
  ? say('播放海风动画', 'Play the sea breeze animation', '海風のアニメーションを再開')
  : say('暂停海风动画', 'Pause the sea breeze animation', '海風のアニメーションを停止');

 return <figure className="about-sea-breeze" data-about-sea-breeze data-paused={still} aria-label={say('海风来信', 'A letter on the sea breeze', '海風の便り')}>
  <LandingScene style="anime" paused={still} opened={false} dusk={false}/>
  {!quiet && <button type="button" onClick={() => setPaused(value => !value)} aria-label={label} title={label}>
   <Icon name={paused ? 'play' : 'pause'}/>
  </button>}
 </figure>;
}
