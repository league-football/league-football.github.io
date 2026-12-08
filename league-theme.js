/* Shared display preference; contains no account or private data. */
(function(root){
 const key='league-theme-v1',valid=v=>['dark','light','system'].includes(v),read=()=>{try{const v=localStorage.getItem(key);return valid(v)?v:'system'}catch{return 'system'}};
 const resolve=(v,light,dark)=>v==='light'||v==='dark'?v:light?'light':dark?'dark':'light';
 function systemTheme(v){let light=false,dark=false;try{light=window.matchMedia('(prefers-color-scheme: light)').matches;dark=window.matchMedia('(prefers-color-scheme: dark)').matches}catch{}return resolve(v,light,dark)}
 function apply(v=read()){const actual=systemTheme(v);root.dataset.theme=actual;root.style.colorScheme=actual;const m=document.querySelector('meta[name=theme-color]');if(m)m.content=actual==='dark'?'#0b1220':'#dce4ec';return actual}
 function set(v){if(!valid(v))v='system';try{localStorage.setItem(key,v)}catch{}return apply(v)}
 function refresh(){apply(read())}
 window.LeagueTheme={read,resolve,systemTheme,apply,set};
 refresh();for(const q of ['(prefers-color-scheme: light)','(prefers-color-scheme: dark)']){try{const m=window.matchMedia(q);if(m.addEventListener)m.addEventListener('change',refresh);else m.addListener?.(refresh)}catch{}}
 window.addEventListener('pageshow',refresh);window.addEventListener('focus',refresh);window.addEventListener('storage',e=>{if(e.key===key||e.key===null)refresh()});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})(document.documentElement);