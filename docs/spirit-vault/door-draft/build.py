import base64
u=lambda n:'data:image/webp;base64,'+base64.b64encode(open(n+'.webp','rb').read()).decode()
def eye(x,s):
    return f'''<g transform="translate({x} 56) scale({s} 1)"><g clip-path="url(#almond)"><rect x="-46" y="-26" width="92" height="52" fill="url(#white)"/>
<g class="iris"><circle cy="-1" r="18" fill="url(#irisg)"/><circle cy="-1" r="18" fill="none" stroke="#0c0603" stroke-width="3"/><circle cy="-1" r="8.6" fill="#030201"/><ellipse cx="-5" cy="-6.5" rx="4" ry="3" fill="#ffe9c4" opacity=".95"/><circle cx="6" cy="6" r="1.6" fill="#ffd9a0" opacity=".5"/></g>
<rect x="-46" y="-28" width="92" height="22" fill="url(#under)"/>
<g class="up"><path d="M-52 -80H52V2Q0 -20 -52 6Z" fill="url(#lid)"/><path d="M-52 6Q0 -20 52 2" fill="none" stroke="#140a05" stroke-width="4.5"/></g>
<g class="low"><path d="M-52 80H52V10Q0 24 -52 8Z" fill="url(#lid2)"/><path d="M-52 8Q0 24 52 10" fill="none" stroke="#3a2012" stroke-width="2"/></g></g>
<path d="M-43 5Q-20 -21 4 -21Q28 -20 42 3" fill="none" stroke="#120904" stroke-width="3" stroke-linecap="round"/><path d="M-40 -11Q-10 -33 40 -12" fill="none" stroke="#1d0f07" stroke-width="2.5" opacity=".7" filter="url(#b1)"/><path d="M-32 24Q0 36 32 22" fill="none" stroke="#1d0f07" stroke-width="3" opacity=".55" filter="url(#b1)"/></g>'''
import random
def brows():
    random.seed(3); o=''
    for cls,sg,cx in (('bl',1,0),('br',-1,340)):
        p=''
        for k in range(95):
            t=random.random(); x=40+t*94; base=33-15*(1-(2*t-1)**2)**.8+(-3 if t>.8 else 0); y=base+random.uniform(-5,5)*(1-.45*abs(2*t-1)); L=random.uniform(7,13); dy=-3.2+6*(1-t) if t<.6 else -5
            p+=f'M{cx+sg*x:.1f} {y:.1f}q{-sg*L/2:.1f} {-1 if t<.6 else -2:.1f} {-sg*L:.1f} {dy*.55:.1f}'
        o+=f'<g class="{cls}"><path d="{p}" fill="none" stroke="#070302" stroke-width="1.9" stroke-linecap="round" opacity=".9"/></g>'
    return o
face=f'''<svg id="face" viewBox="0 0 340 104" aria-hidden="true"><defs>
<clipPath id="almond"><path d="M-43 5Q-20 -21 4 -21Q28 -20 42 3Q20 19 -4 19Q-26 18 -43 5Z"/></clipPath>
<filter id="b1"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="b2"><feGaussianBlur stdDeviation="7"/></filter><filter id="b3"><feGaussianBlur stdDeviation="2.2"/></filter>
<linearGradient id="hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040202"/><stop offset=".2" stop-color="#040202" stop-opacity=".88"/><stop offset=".48" stop-color="#040202" stop-opacity=".12"/><stop offset=".72" stop-color="#040202" stop-opacity=".08"/><stop offset="1" stop-color="#040202" stop-opacity=".72"/></linearGradient>
<radialGradient id="side" cx=".5" cy=".55" r=".56"><stop offset=".45" stop-color="#040202" stop-opacity="0"/><stop offset="1" stop-color="#040202" stop-opacity=".85"/></radialGradient>
<filter id="grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="3" seed="4"/><feColorMatrix values=".5 .5 0 0 0 .5 .5 0 0 0 .5 .5 0 0 0 0 0 0 0 1"/></filter>
<linearGradient id="skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120805"/><stop offset=".5" stop-color="#4d2a17"/><stop offset="1" stop-color="#6b3d21"/></linearGradient>
<linearGradient id="white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2c20"/><stop offset=".6" stop-color="#b9a283"/><stop offset="1" stop-color="#85705a"/></linearGradient>
<radialGradient id="irisg" cy=".68"><stop offset="0" stop-color="#6e431b"/><stop offset=".6" stop-color="#351b09"/><stop offset="1" stop-color="#130904"/></radialGradient>
<linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120804" stop-opacity=".9"/><stop offset="1" stop-color="#120804" stop-opacity="0"/></linearGradient>
<linearGradient id="lid" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#1e0f07"/><stop offset="1" stop-color="#4a2915"/></linearGradient>
<linearGradient id="lid2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f3820"/><stop offset="1" stop-color="#4d2a17"/></linearGradient></defs>
<rect width="340" height="104" fill="url(#skin)"/>
<ellipse cx="92" cy="50" rx="56" ry="30" fill="#1e0f07" opacity=".72" filter="url(#b2)"/><ellipse cx="248" cy="50" rx="56" ry="30" fill="#1e0f07" opacity=".72" filter="url(#b2)"/>
<path d="M156 20Q150 70 144 110H196Q190 70 184 20Z" fill="#a5683a" opacity=".55" filter="url(#b2)"/><path d="M170 34V110" stroke="#d49457" stroke-width="7" opacity=".38" filter="url(#b3)"/>
{eye(92,1)}{eye(248,-1)}
{brows()}<rect width="340" height="104" fill="url(#hat)"/><rect width="340" height="104" fill="url(#side)"/><rect width="340" height="104" filter="url(#grain)" opacity=".28" style="mix-blend-mode:overlay"/></svg>'''
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Speakeasy door</title>
<meta name="claude:search" content="An interactive draft of a speakeasy entrance for a spirits menu. Knock on an old plank door, a brass slot slides open, a pair of eyes asks for the password, and the right answer opens the door onto a lit back bar full of bottles.">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0b0907">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Libre+Caslon+Text&display=swap" rel="stylesheet">
<style>
:root{{color-scheme:dark}}*{{box-sizing:border-box}}
body{{margin:0;height:100dvh;overflow:hidden;background:#070504;color:#f1e6d0;font:17px/1.4 "Libre Caslon Text",Georgia,serif}}
#view{{position:fixed;inset:0;overflow:clip;background:#070504}}
#stage{{position:absolute;left:50%;top:0;width:900px;height:1800px;transform-origin:0 0}}
#stage img{{position:absolute;display:block;user-select:none;-webkit-user-drag:none}}
#cam,#room,#doorbox{{position:absolute;inset:0}}
#cam{{transform-origin:450px 800px;transition:transform 2.2s cubic-bezier(.5,0,.3,1) .9s,opacity .9s}}
#room{{transform-origin:450px 800px;filter:brightness(.25);transition:filter 1.6s ease .4s,transform 2.2s cubic-bezier(.5,0,.3,1) .9s}}
#doorbox{{perspective:2400px;perspective-origin:450px 700px;clip-path:inset(220px 120px 0 120px)}}
#door{{position:absolute;left:120px;top:220px;width:660px;height:1580px;transform-origin:0 50%;transition:transform 1.9s cubic-bezier(.55,.02,.3,1),filter 1.9s}}
#hole{{position:absolute;left:158px;top:388px;width:344px;height:108px;overflow:hidden;background:#0a0503;border-radius:6px}}
#face{{position:absolute;inset:0;width:100%;height:100%}}
#shutter{{left:-6px;top:-6px;width:356px;height:120px;transition:transform .42s cubic-bezier(.5,0,.2,1)}}
#hole::after{{content:"";position:absolute;inset:0;border-radius:6px;box-shadow:inset 0 12px 20px #000c,inset 0 0 12px #000a;pointer-events:none}}
#ring{{left:220px;top:700px;transform-origin:110px 40px}}
#spill{{position:absolute;left:-40px;top:300px;width:740px;height:460px;background:radial-gradient(closest-side,#ffb45a66,#ffb45a00);opacity:0;transition:opacity .5s;mix-blend-mode:screen;pointer-events:none;-webkit-mask:linear-gradient(#0000 37%,#000 50%);mask:linear-gradient(#0000 37%,#000 50%)}}
.peek #spill{{opacity:1}}.peek #shutter{{transform:translateX(-345px)}}
#shade{{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 70% at 50% 34%,#0000 35%,#050302d9 100%);transition:opacity 1.6s}}
.in #door{{transform:rotateY(82deg);filter:brightness(.35)}}.in #room{{filter:brightness(1.12);transform:scale(1.12)}}.in #cam{{transform:scale(2.05)}}.in #shade{{opacity:.35}}.done #cam{{opacity:0;visibility:hidden}}
#hit{{position:absolute;left:300px;top:880px;width:300px;height:310px;border:0;background:none;cursor:pointer;border-radius:50%}}
.knock #ring{{animation:kn .92s linear}}.knock #door{{animation:jolt .92s linear}}
@keyframes kn{{0%{{transform:rotateX(0)}}12%{{transform:translateY(-13px) scaleY(.93)}}20%{{transform:none}}36%{{transform:none}}48%{{transform:translateY(-13px) scaleY(.93)}}56%{{transform:none}}70%{{transform:none}}82%{{transform:translateY(-16px) scaleY(.91)}}90%,100%{{transform:none}}}}
@keyframes jolt{{0%,19%,24%,55%,60%,89%,95%,100%{{transform:none}}21%,57%{{transform:translate(1.5px,2px)}}91%{{transform:translate(-2px,3px)}}}}
.iris{{transform:translate(var(--x,0px),var(--y,0px));transition:transform .28s cubic-bezier(.3,0,.2,1)}}
.up{{transform:translateY(var(--up,0px));transition:transform .13s}}.low{{transform:translateY(var(--lo,0px));transition:transform .2s}}
.bl,.br{{transform-box:fill-box;transition:transform .25s}}.bl{{transform-origin:0 50%}}.br{{transform-origin:100% 50%}}
.wary .bl{{transform:translateY(5px) rotate(9deg)}}.wary .br{{transform:translateY(5px) rotate(-9deg)}}.glad .bl{{transform:translateY(-4px) rotate(-5deg)}}.glad .br{{transform:translateY(-4px) rotate(5deg)}}
#say{{pointer-events:none;position:fixed;inset:auto 0 0;padding:70px 20px max(20px,env(safe-area-inset-bottom));text-align:center;background:linear-gradient(#0000,#070504e6 45%,#070504);transition:opacity .5s}}
#say>*{{max-width:420px;margin-inline:auto}}
#line{{font:400 31px/1.12 "Libre Caslon Display",Georgia,serif;margin:0 auto 6px;min-height:35px;text-wrap:balance}}#help{{margin:0 auto 14px;color:#cdbb9a;font-size:15px;min-height:21px}}
#opts{{display:grid;gap:8px;min-height:50px}}
button.b{{pointer-events:auto;font:inherit;color:#f1e6d0;background:#1d1510;border:1px solid #8a6535;border-radius:5px;min-height:50px;padding:10px 16px;cursor:pointer}}button.b.go{{background:#cfa25c;color:#1a1008;border-color:#cfa25c}}
button:focus-visible{{outline:3px solid #ffe2a8;outline-offset:3px}}
#bar{{position:fixed;inset:0 0 auto;display:flex;justify-content:space-between;padding:max(10px,env(safe-area-inset-top)) 12px 0}}#bar button{{font:inherit;font-size:14px;min-height:44px;padding:0 14px;color:#f1e6d0;background:#0b0805b8;border:1px solid #6b5132;border-radius:5px;cursor:pointer}}
.busy #opts{{visibility:hidden}}.done #say{{background:linear-gradient(#0000,#070504d9 35%,#070504f2)}}
@media(min-aspect-ratio:3/4){{#view{{-webkit-mask:linear-gradient(90deg,#0000 calc(50% - 38vh),#000 calc(50% - 24vh),#000 calc(50% + 24vh),#0000 calc(50% + 38vh));mask:linear-gradient(90deg,#0000 calc(50% - 38vh),#000 calc(50% - 24vh),#000 calc(50% + 24vh),#0000 calc(50% + 38vh))}}}}
@media(min-width:700px){{#opts.three{{grid-template-columns:repeat(3,1fr);max-width:560px}}}}
@media(prefers-reduced-motion:reduce){{*,*::before,*::after{{animation:none!important;transition:none!important}}}}
</style></head><body>
<div id="view"><div id="stage"><img id="roomimg" alt="" style="display:none"><div id="room"><img src="{u('room')}" alt="" width="900" height="1800"></div>
<div id="cam"><div id="doorbox"><div id="door"><div id="hole">{face}<img id="shutter" src="{u('shutter')}" alt=""></div><img src="{u('door')}" alt="" width="660" height="1580"><div id="spill"></div><img id="ring" src="{u('ring')}" alt="" width="220" height="230"></div></div><img src="{u('wall')}" alt="" width="900" height="1800" style="pointer-events:none"><button id="hit" aria-label="Knock on the door"></button></div></div><div id="shade"></div></div>
<div id="bar"><button id="again">Start over</button><button id="snd" aria-pressed="false">Sound is off</button></div>
<div id="say"><p id="line" role="status">Knock if you know the way.</p><p id="help">Tap the brass knocker.</p><div id="opts"></div></div>
<script>{{
const $=i=>document.getElementById(i),B=document.body,face=$('face'),PASS='Blind tiger',WORDS=['Giggle water','Blind tiger','Bathtub gin'];
let run=0,busy=false,misses=0,sound=false,ac=null;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function fit(){{const w=innerWidth,h=innerHeight,s=Math.min(Math.max(w/900,h/1560),h/1500),t=Math.min(0,(h-1800*s)*0);$('stage').style.transform=`translate(${{-450*s}}px,${{t-70*s}}px) scale(${{s}})`}}
addEventListener('resize',fit);fit();
const set=(k,v)=>face.style.setProperty(k,v),look=(x,y=0)=>{{face.querySelectorAll('.iris').forEach((e,i)=>e.style.setProperty('--x',(i?-x:x)+'px'));set('--y',y+'px')}},lids=(u,l)=>{{set('--up',u+'px');set('--lo',l+'px')}};
async function blink(u=0,l=0){{lids(27,-6);await wait(130);lids(u,l)}}
function noise(t,len,f,q,g,type='bandpass'){{if(!sound)return;const n=ac.sampleRate*len|0,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,type==='bandpass'?.6:3);const s=ac.createBufferSource(),k=ac.createBiquadFilter(),v=ac.createGain();s.buffer=b;k.type=type;k.frequency.value=f;k.Q.value=q;v.gain.value=g;s.connect(k).connect(v).connect(ac.destination);s.start(ac.currentTime+t)}}
function thud(t,f,g){{if(!sound)return;const o=ac.createOscillator(),v=ac.createGain(),a=ac.currentTime+t;o.frequency.setValueAtTime(f,a);o.frequency.exponentialRampToValueAtTime(f*.45,a+.13);v.gain.setValueAtTime(g,a);v.gain.exponentialRampToValueAtTime(.001,a+.2);o.connect(v).connect(ac.destination);o.start(a);o.stop(a+.22);noise(t,.05,1800,.8,g*.5,'lowpass')}}
function creak(t,len,g){{if(!sound)return;const r=ac.sampleRate,n=r*len|0,b=ac.createBuffer(1,n,r),d=b.getChannelData(0);let at=0;while(at<n){{const p=at/n,hz=(p<.62?46+62*Math.sin(p/.62*Math.PI):34+70*Math.sin((p-.62)/.38*Math.PI))*(.88+Math.random()*.24);d[at|0]=(.6+Math.random()*.4)*Math.sin(Math.min(1,p*1.02)*Math.PI)**.5;at+=r/hz}}
const s=ac.createBufferSource(),m=ac.createGain();s.buffer=b;m.gain.value=g;[[430,14,9],[790,18,8],[1370,16,5],[2300,12,2]].forEach(([f,q,v])=>{{const k=ac.createBiquadFilter(),e=ac.createGain(),a=ac.currentTime+t;k.type='bandpass';k.Q.value=q;k.frequency.setValueAtTime(f*.9,a);k.frequency.linearRampToValueAtTime(f*1.14,a+len*.45);k.frequency.linearRampToValueAtTime(f*.96,a+len);e.gain.value=v*3;s.connect(k).connect(e).connect(m)}});m.connect(ac.destination);s.start(ac.currentTime+t)}}
function say(a,b=''){{$('line').textContent=a;$('help').textContent=b}}
function opts(list){{const o=$('opts');o.className=list.length>2?'three':'';o.replaceChildren(...list.map(([t,f,go])=>{{const b=document.createElement('button');b.className='b'+(go?' go':'');b.textContent=t;b.onclick=f;return b}}))}}
function reset(){{run++;busy=false;misses=0;B.className='';lids(0,0);look(0);$('hit').hidden=false;say('Knock if you know the way.','Tap the brass knocker.');opts([['Knock',knock,true]])}}
async function knock(){{if(busy)return;busy=true;const me=run,ok=()=>me===run;$('hit').hidden=true;B.classList.add('knock','busy');say('','');[.18,.51,.83].forEach(t=>thud(t,150,.7));navigator.vibrate?.([0,170,30,300,30,290,45]);
await wait(1000);if(!ok())return;B.classList.remove('knock');await wait(750);if(!ok())return;lids(5,-3);look(-13);B.classList.add('peek');noise(0,.4,2600,1.2,.35);await wait(750);if(!ok())return;look(13,1);await wait(650);if(!ok())return;look(0,2);await blink(2,-1);if(!ok())return;await wait(300);if(!ok())return;ask('What’s the password?','For this draft, it’s “blind tiger.”');idle(me)}}
function ask(a,b){{busy=false;B.classList.remove('busy');say(a,b);opts(WORDS.map(w=>[w,()=>answer(w)]))}}
async function idle(me){{while(me===run&&B.classList.contains('peek')){{await wait(2400+Math.random()*2200);if(me!==run||busy)continue;if(Math.random()<.4){{look(Math.random()<.5?-9:9,1);await wait(700);if(me===run&&!busy)look(0,2)}}else if(!busy)blink(2,-1)}}}}
async function answer(w){{if(busy)return;busy=true;const me=run,ok=()=>me===run;B.classList.add('busy');
if(w!==PASS){{misses++;face.classList.add('wary');lids(9,-4);say(misses>1?'Read your card again, friend.':'Never heard of it.','');await wait(1500);if(!ok())return face.classList.remove('wary');face.classList.remove('wary');lids(2,-1);ask('Try me again.','For this draft, it’s “blind tiger.”');return}}
face.classList.add('glad');lids(4,-9);say('Good to see you. Come on in.','');await wait(1300);face.classList.remove('glad');if(!ok())return;B.classList.remove('peek');noise(0,.35,2200,1.2,.35);await wait(650);if(!ok())return;thud(0,90,.9);thud(.24,70,1);navigator.vibrate?.([40,200,60]);await wait(620);if(!ok())return;say('','');creak(.1,1.7,.5);B.classList.add('in');
await wait(2700);if(!ok())return;B.classList.remove('busy');B.classList.add('done');busy=false;say('Welcome to the Vault','');opts([['Step inside',()=>say('This is where the Vault opens.','Start over to see it again.'),true]])}}
$('hit').onclick=knock;$('again').onclick=reset;
$('snd').onclick=()=>{{sound=!sound;if(sound){{ac??=new (window.AudioContext||window.webkitAudioContext)();ac.resume()}}$('snd').textContent=sound?'Sound is on':'Sound is off';$('snd').setAttribute('aria-pressed',sound)}};
reset();
}}</script></body></html>'''
html=html.replace('<img id="roomimg" alt="" style="display:none">','')
open('index.html','w').write(html); print(len(html)//1024,'KB')
