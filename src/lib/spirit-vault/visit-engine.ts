// Adapt the existing bottle engine rather than introducing a second catalog UI.
// Only public bottle choices are sent; the server derives the visit from its
// HttpOnly cookie and resolves bottle metadata in the configured restaurant.
export function visitEngineScript(expiresAt: string, favorites: string[], ref = "") {
  const safe = (v: unknown) => JSON.stringify(v).replaceAll("<", "\\u003c");
  return `<script>(()=>{
    const favorites=new Set(${safe(favorites)}), expires=${safe(expiresAt)}, ref=${safe(ref)};
    const bar=document.createElement('aside');bar.style.cssText='padding:12px;text-align:center;background:#1c1714;color:#ece1cb;font:14px system-ui';
    const save=document.createElement('a');save.href='/vault/join';save.textContent='Save this visit with your email →';save.style.color='#D9A35E';bar.append(save);document.body.prepend(bar);
    async function record(value){try{const r=await fetch('/vault/visit/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),keepalive:true});return r.ok}catch{return false}}
    const original=renderDetail;
    renderDetail=function(i){original(i);const bottle=BOTTLES[i];if(!bottle)return;record({kind:'view',slug:bottle.id});
      const button=document.createElement('button');button.style.cssText='margin:12px auto;padding:12px;display:block;background:#1c1714;color:#D9A35E;border:1px solid #7A5526;border-radius:8px';
      const label=()=>{button.textContent=favorites.has(bottle.id)?'♥ Saved to favorites':'♡ Save to favorites';button.setAttribute('aria-pressed',String(favorites.has(bottle.id)))};label();
      button.onclick=async()=>{button.disabled=true;const selected=!favorites.has(bottle.id);if(await record({kind:'favorite',slug:bottle.id,selected})){if(selected)favorites.add(bottle.id);else favorites.delete(bottle.id);label()}else button.textContent='Could not save — try again';button.disabled=false};
      const hero=document.querySelector('#detailBody .hero');if(hero)hero.append(button);
    };
    const remaining=document.createElement('div');remaining.style.marginTop='6px';bar.append(remaining);
    function clock(){const minutes=Math.ceil((Date.parse(expires)-Date.now())/60000);remaining.textContent=Math.max(0,minutes)+' minutes left in your visit'+(ref?'. Visit code '+ref+' (show your bartender for an extra hour)':'');if(minutes<=0)location.replace('/vault?gate=visit-expired')};clock();setInterval(clock,30000);
  })();</script>`;
}
