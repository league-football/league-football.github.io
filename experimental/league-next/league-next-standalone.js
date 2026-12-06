const previewThemeMemory={getItem:()=>null,setItem:()=>{}};
/* Share the existing theme preference with standalone pages. Store only UI preference. */
(()=>{
"use strict";const key="league-theme-v1",root=document.documentElement,media=matchMedia("(prefers-color-scheme: dark)");let choice="dark";
try{const saved=previewThemeMemory.getItem(key);if(["dark","light","system"].includes(saved))choice=saved}catch{}
const apply=()=>{root.dataset.theme=choice==="system"?(media.matches?"dark":"light"):choice;const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=root.dataset.theme==="light"?"#f0f3f8":"#0b1220";const b=document.getElementById("lnStandaloneTheme");if(b)b.textContent=root.dataset.theme==="light"?"حالت تاریک":"حالت روشن"};
apply();media.addEventListener?.("change",()=>{if(choice==="system")apply()});
document.addEventListener("DOMContentLoaded",()=>{const main=document.querySelector("main");if(!main)return;const tools=document.createElement("div");tools.className="ln-standalone-tools";const preview=document.createElement("span");preview.className="ln-preview";preview.textContent="نسخه آزمایشی";const b=document.createElement("button");b.type="button";b.id="lnStandaloneTheme";b.onclick=()=>{choice=root.dataset.theme==="light"?"dark":"light";try{previewThemeMemory.setItem(key,choice)}catch{}apply()};tools.append(preview,b);main.prepend(tools);apply()});
})();
