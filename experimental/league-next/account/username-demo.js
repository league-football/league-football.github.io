/* Synthetic account sandbox only. No network, real credentials or persistent storage. */
(function(root){
"use strict";
const reserved=/^(admin|administrator|root|support|system|moderator|league|manager|official|referee|staff)([._-]?\d+)?$/i;
function normalize(raw){
 if(typeof raw!=="string"||raw.length>100)return null;
 const n=raw.trim().toLowerCase();
 if(!/^[a-z][a-z0-9._-]{2,23}$/.test(n)||/[._-]{2}|[._-]$/.test(n)||reserved.test(n)||/^p-[0-9a-f]{16}$/.test(n))return null;
 return n
}
class Registry{
 constructor(){this.accounts=new Map([["demo-player","demo_player"],["demo-other","demo_taken"]]);this.names=new Map([...this.accounts].map(([id,n])=>[n,id]))}
 change(id,raw,confirmed){
  if(confirmed!==true||!this.accounts.has(id))return "unauthorized";
  const n=normalize(raw);if(!n)return "invalid";
  const owner=this.names.get(n);if(owner&&owner!==id)return "duplicate";
  const previous=this.accounts.get(id);if(previous===n)return "unchanged";
  this.names.delete(previous);this.names.set(n,id);this.accounts.set(id,n);return "success";
 }
}
const api={normalize,Registry};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else root.LeagueUsernameDemo=api;
})(typeof globalThis!=="undefined"?globalThis:this);
