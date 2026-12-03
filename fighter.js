/* ===== DEADLOCK v4 skeletal fighter rig ===== */
const FIGHT = (function(){
  const SS=(a,b,x)=>clamp((x-a)/(b-a),0,1);
  const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
  const bell=(x,c,w)=>Math.exp(-((x-c)*(x-c))/(2*w*w));
  function base(){
    return {bx:0,lean:0,crouch:0,bob:0,flash:0,alpha:1,rot:0,shield:0,glow:0,ext:0.3,
      trailOn:false,ring:0,ringT:0,dead:false,head:0,tip:null,
      a1:0.25,a2:-0.75,b1:0.55,b2:-0.5, lf:0.5,lk:-0.7,lb:-0.45,lk2:-0.5};
  }
  /* angle helper: 0 = straight down, + toward facing dir, PI = straight up */
  function pose(act,tt,t,side,dir){
    const P=base();
    if(act==="idle"){
      P.bob=Math.sin(t*1.7+side)*2.4;
      const br=Math.sin(t*0.9+side)*0.05;
      P.a1=0.42+br; P.a2=-0.18+br*0.5; P.b1=0.55; P.b2=-0.5;
      P.lf=0.5+Math.sin(t*0.6+side)*0.04; P.lb=-0.45-Math.sin(t*0.6+side)*0.04;
      P.bob=Math.sin(t*1.7+side)*2.4; P.lean=0.08;
      P.lean=0.06;
    }
    else if(act==="STRIKE"){
      if(tt<0.30){ const w=ease(SS(0,0.30,tt));
        P.a1=0.25-1.75*w; P.a2=-0.75-0.45*w; P.lean=-0.22*w; P.crouch=0.12*w;
        P.glow=0.25*w; P.ext=0.2*w; P.lf=0.5-0.2*w; }
      else if(tt<0.52){ const w=ease(SS(0.30,0.52,tt));
        P.a1=-1.5+3.1*w; P.a2=-1.2+1.15*w; P.lean=-0.22+0.5*w; P.ext=0.2+0.9*w;
        P.glow=0.25+0.35*w; P.bx=12*w; P.lf=0.5+0.3*w; P.lb=-0.45-0.25*w; P.trailOn=true; }
      else if(tt<0.80){ P.a1=1.6; P.a2=-0.05; P.lean=0.28; P.ext=1.1; P.glow=0.6;
        P.bx=12; P.lf=0.8; P.lb=-0.7; P.trailOn=true; }
      else { const r=ease(SS(0.80,1.35,tt));
        P.a1=1.6-1.35*r; P.a2=-0.05-0.7*r; P.lean=0.28*(1-r); P.ext=1.1-0.8*r;
        P.glow=0.6*(1-r); P.bx=12*(1-r); P.lf=0.8-0.3*r; P.lb=-0.7+0.25*r; }
    }
    else if(act==="LUNGE"){
      if(tt<0.22){ const w=ease(SS(0,0.22,tt));
        P.crouch=0.5*w; P.a1=0.25-0.85*w; P.a2=-0.75-0.55*w; P.lean=0.08*w; P.glow=0.2*w;
        P.lf=0.5-0.25*w; P.lb=-0.45; }
      else if(tt<0.52){ const w=ease(SS(0.22,0.52,tt));
        P.bx=140*w; P.crouch=0.5-0.28*w; P.lean=0.08+0.42*w;
        P.a1=-0.6+2.1*w; P.a2=-1.3+1.3*w; P.ext=0.2+1.05*w; P.glow=0.2+0.4*w;
        P.lf=0.25+0.6*w; P.lb=-0.45-0.5*w; P.trailOn=true; }
      else { const r=ease(SS(0.52,1.5,tt));
        P.bx=140*(1-r); P.crouch=0.22*(1-r); P.lean=0.5*(1-r);
        P.a1=1.5-1.25*r; P.a2=0-0.7*r; P.ext=1.25-0.95*r; P.glow=0.6*(1-r);
        P.lf=0.85-0.35*r; P.lb=-0.95+0.5*r; }
    }
    else if(act==="GUARD"){
      const on=tt>0.08?1:0;
      P.crouch=0.24; P.lean=0.05; P.shield=on;
      P.a1=0.25+0.9*ease(SS(0,0.22,tt)); P.a2=-0.75+2.6*ease(SS(0,0.22,tt));
      P.b1=0.35; P.b2=-0.8; P.glow=0.3+0.15*Math.sin(tt*22);
      P.lf=0.55; P.lb=-0.5;
    }
    else if(act==="FEINT"){
      if(tt<0.28){ const w=ease(SS(0,0.28,tt));
        P.bx=28*w; P.lean=0.3*w; P.a1=0.25+1.25*w; P.a2=-0.75+0.6*w; P.lf=0.5+0.3*w; }
      else if(tt<0.5){ const w=ease(SS(0.28,0.5,tt));
        P.bx=28-52*w; P.lean=0.3-0.55*w; P.a1=1.5-0.7*w; P.head=-0.15*w; P.lf=0.8-0.4*w; }
      else { const r=ease(SS(0.5,1.1,tt));
        P.bx=-24*(1-r); P.lean=-0.25*(1-r); P.a1=0.8-0.55*r; P.head=-0.15*(1-r); }
    }
    else if(act==="DASH"){
      const w=bell(tt,0.45,0.22);
      P.bx=-120*w; P.alpha=1-0.35*w; P.lean=-0.32*w;
      P.a1=0.25-0.5*w; P.a2=-0.75-0.2*w; P.b1=0.55+0.4*w;
      P.lf=0.5-0.75*w; P.lk=-0.7+0.35*w; P.lb=-0.45+1.0*w; P.lk2=-0.5-0.4*w;
    }
    else if(act==="BREAK"){
      if(tt<0.28){ const w=ease(SS(0,0.28,tt));
        P.a1=0.25-2.9*w; P.a2=-0.75+0.35*w; P.crouch=-0.15*w; P.lean=-0.15*w;
        P.glow=0.3*w; P.ext=0.2+0.5*w; }
      else if(tt<0.52){ const w=ease(SS(0.28,0.52,tt));
        P.a1=-2.65+4.0*w; P.a2=-0.4+0.7*w; P.crouch=-0.15+0.75*w; P.lean=-0.15+0.4*w;
        P.glow=0.3+0.55*w; P.lf=0.5+0.35*w; P.lb=-0.45-0.35*w; P.trailOn=true; }
      else { const r=ease(SS(0.52,1.4,tt));
        P.a1=1.35-1.1*r; P.a2=0.3-1.05*r; P.crouch=0.6*(1-r); P.lean=0.25*(1-r);
        P.glow=0.85*(1-r); P.lf=0.85-0.35*r; P.lb=-0.8+0.35*r; P.ring=1; P.ringT=tt; }
    }
    else if(act==="THRUST"){
      if(tt<0.24){ const w=ease(SS(0,0.24,tt));
        P.a1=0.25+0.4*w; P.a2=-0.75-0.6*w; P.lean=-0.1*w; P.crouch=0.18*w; P.glow=0.25*w; }
      else if(tt<0.52){ const w=ease(SS(0.24,0.52,tt));
        P.bx=70*w; P.lean=-0.1+0.6*w; P.a1=0.65+0.95*w; P.a2=-1.35+1.45*w;
        P.ext=0.2+1.1*w; P.glow=0.25+0.45*w; P.lf=0.5+0.5*w; P.lb=-0.45-0.6*w; P.trailOn=true; }
      else { const r=ease(SS(0.52,1.4,tt));
        P.bx=70*(1-r); P.lean=0.5*(1-r); P.a1=1.6-1.35*r; P.a2=0.1-0.85*r;
        P.ext=1.3-1.0*r; P.glow=0.7*(1-r); P.lf=1.0-0.5*r; P.lb=-1.05+0.6*r; }
    }
    else if(act==="CLEAVE"){
      if(tt<0.32){ const w=ease(SS(0,0.32,tt));
        P.a1=0.25-2.3*w; P.a2=-0.75-0.5*w; P.lean=-0.2*w; P.glow=0.3*w; P.crouch=0.1*w; }
      else if(tt<0.58){ const w=ease(SS(0.32,0.58,tt));
        P.a1=-2.05+4.1*w; P.a2=-1.25+1.35*w; P.lean=-0.2+0.55*w; P.bx=18*w;
        P.glow=0.3+0.4*w; P.ext=0.2+0.9*w; P.trailOn=true; }
      else { const r=ease(SS(0.58,1.4,tt));
        P.a1=2.05-1.8*r; P.a2=0.1-0.85*r; P.lean=0.35*(1-r); P.bx=18*(1-r);
        P.glow=0.7*(1-r); P.ext=1.1-0.8*r; }
    }
    else if(act==="MIRROR"){
      P.a1=0.25+0.35*ease(SS(0,0.3,tt)); P.a2=-0.75+3.35*ease(SS(0,0.3,tt));
      P.glow=0.35+0.25*Math.sin(t*7); P.lean=0.03; P.bob=Math.sin(t*1.4)*1.6;
      P.lf=0.5; P.lb=-0.45;
    }
    else if(act==="BLADE_STORM"){
      const spin=Math.sin(tt*26);
      P.a1=1.3+spin*0.6*ease(SS(0,0.18,tt)); P.a2=-0.35;
      P.glow=0.5+0.25*Math.abs(spin); P.lean=0.12+spin*0.08;
      P.bx=Math.sin(tt*13)*8; P.trailOn=true; P.ext=0.95;
      P.lf=0.62; P.lb=-0.55; P.crouch=0.08;
    }
    else if(act==="hurt"){
      const w=ease(SS(0,0.15,tt)), r=ease(SS(0.3,0.9,tt));
      P.bx=-32*w*(1-0.6*r); P.lean=-0.5*w*(1-r); P.head=-0.4*w*(1-r);
      P.flash=Math.max(0,0.7*(1-SS(0,0.45,tt))); P.crouch=0.2*w*(1-r);
      P.a1=0.25-1.1*w*(1-r); P.a2=-0.75+1.0*w*(1-r);
    }
    else if(act==="recoil"){
      const w=ease(SS(0,0.12,tt)), r=ease(SS(0.25,0.7,tt));
      P.bx=-15*w*(1-r); P.lean=-0.25*w*(1-r); P.head=-0.2*w*(1-r);
    }
    else if(act==="ko"){
      const w=ease(SS(0,0.6,tt));
      P.rot=dir*-1.5*w; P.crouch=0.55*w; P.alpha=1-0.3*SS(0.7,1.6,tt);
      P.lean=-0.4*w; P.dead=true; P.a1=0.25+1.0*w; P.a2=-0.75+0.4*w;
      P.head=-0.5*w; P.lf=0.5-0.4*w; P.lb=-0.45+0.3*w;
    }
    else if(act==="victory"){
      const w=ease(SS(0,0.5,tt));
      P.a1=0.25-2.85*w; P.a2=-0.75+0.55*w; P.ext=0.2+0.95*w;
      P.glow=0.45+0.3*Math.sin(t*5); P.bob=Math.sin(t*2.2)*3; P.lean=-0.08*w;
      P.lf=0.35; P.lb=-0.35;
    }
    return P;
  }
  function limb(c,ox,oy,a,dir,len,wid,colr){
    const ex=ox+dir*Math.sin(a)*len, ey=oy+Math.cos(a)*len;
    c.strokeStyle=colr; c.lineWidth=wid;
    c.beginPath(); c.moveTo(ox,oy); c.lineTo(ex,ey); c.stroke();
    return [ex,ey];
  }
  function bone(c,x1,y1,x2,y2,w,rim){
    if(rim){ c.globalAlpha=0.30; c.strokeStyle=rim; c.lineWidth=w+2.4; c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke(); c.globalAlpha=1; }
    c.strokeStyle=dark0; c.lineWidth=w; c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke();
  }
  let dark0="#0b090a";
  function draw(c,x,gy,dir,s,P,side,col,eyeC,full){
    const t=R.t;
    const dark="#0b090a", dark2="#121012", backC="#171213";
    const hipY=-(46-16*P.crouch)*s;
    c.save(); c.translate(x,gy-P.bob*s*0.4);
    c.lineCap="round"; c.lineJoin="round";
    /* skeleton points */
    const tl=31*s;
    const sx=dir*Math.sin(P.lean)*tl, sy=hipY-Math.cos(P.lean)*tl;
    /* back leg */
    const kx=dir*Math.sin(P.lb)*24*s, ky=Math.cos(P.lb)*24*s;
    const ax=kx+dir*Math.sin(P.lb+P.lk2)*24*s, ay=ky+Math.cos(P.lb+P.lk2)*24*s;
    dark0="#0b090a";
    c.strokeStyle=backC; c.lineWidth=6*s;
    c.beginPath(); c.moveTo(0,hipY); c.lineTo(kx,hipY+ky); c.lineTo(ax,hipY+ay); c.stroke();
    if(full){ c.globalAlpha=0.22; c.strokeStyle=col; c.lineWidth=8.4*s;
      c.beginPath(); c.moveTo(0,hipY); c.lineTo(kx,hipY+ky); c.lineTo(ax,hipY+ay); c.stroke(); c.globalAlpha=1; }
    c.lineWidth=4*s;
    c.beginPath(); c.moveTo(ax-dir*5*s,hipY+ay); c.lineTo(ax+dir*5*s,hipY+ay); c.stroke();
    /* back arm */
    const bsx=sx-dir*4*s, bsy=sy+5*s;
    const bex=bsx+dir*Math.sin(P.b1)*10*s, bey=bsy+Math.cos(P.b1)*10*s;
    const bhx=bex+dir*Math.sin(P.b1+P.b2)*10*s, bhy=bey+Math.cos(P.b1+P.b2)*10*s;
    c.lineWidth=4.6*s;
    c.beginPath(); c.moveTo(bsx,bsy); c.lineTo(bex,bey); c.lineTo(bhx,bhy); c.stroke();
    /* cape */
    const sway=Math.sin(t*1.3+side)*5*s + P.bx*dir*-0.22*s + P.lean*dir*-10*s;
    c.fillStyle="#080607";
    c.beginPath();
    c.moveTo(dir*8*s, hipY-30*s);
    c.quadraticCurveTo(-dir*(30+Math.abs(sway)), hipY-8*s, -dir*(34+Math.abs(sway*1.6)), hipY+34*s);
    c.lineTo(-dir*(20+Math.abs(sway)), hipY+40*s);
    c.quadraticCurveTo(-dir*(16+Math.abs(sway*0.5)), hipY+8*s, dir*2*s, hipY-16*s);
    c.closePath(); c.fill();
    /* front leg */
    const fkx=dir*Math.sin(P.lf)*24*s, fky=Math.cos(P.lf)*24*s;
    const fax=fkx+dir*Math.sin(P.lf+P.lk)*24*s, fay=fky+Math.cos(P.lf+P.lk)*24*s;
    c.strokeStyle=dark; c.lineWidth=6.5*s;
    c.beginPath(); c.moveTo(0,hipY); c.lineTo(fkx,hipY+fky); c.lineTo(fax,hipY+fay); c.stroke();
    if(full){ c.globalAlpha=0.26; c.strokeStyle=col; c.lineWidth=8.9*s;
      c.beginPath(); c.moveTo(0,hipY); c.lineTo(fkx,hipY+fky); c.lineTo(fax,hipY+fay); c.stroke(); c.globalAlpha=1; }
    c.lineWidth=4*s;
    c.beginPath(); c.moveTo(fax-dir*5*s,hipY+fay); c.lineTo(fax+dir*6*s,hipY+fay); c.stroke();
    /* torso */
    c.strokeStyle=dark; c.lineWidth=11.5*s;
    c.beginPath(); c.moveTo(0,hipY); c.lineTo(sx,sy); c.stroke();
    if(full){ c.globalAlpha=0.30; c.strokeStyle=col; c.lineWidth=14*s;
      c.beginPath(); c.moveTo(0,hipY); c.lineTo(sx,sy); c.stroke(); c.globalAlpha=1; }
    const px=dir*-Math.sin(P.lean)*0 + sx-dir*7*s, py=sy+4*s;
    c.fillStyle=dark2;
    c.beginPath();
    c.moveTo(px,py);
    c.lineTo(sx+dir*8*s,sy+5*s);
    c.lineTo(sx+dir*5*s,sy+15*s);
    c.lineTo(px-dir*1*s,py+11*s);
    c.closePath(); c.fill();
    if(full){ c.strokeStyle="rgba(255,120,60,0.28)"; c.lineWidth=1.1*s;
      c.beginPath(); c.moveTo(px,py); c.lineTo(sx+dir*8*s,sy+5*s); c.stroke(); }
    /* head */
    const hx=sx+dir*Math.sin(P.lean+P.head)*9*s, hy=sy-Math.cos(P.lean)*10*s;
    c.fillStyle="#070607";
    c.beginPath(); c.arc(hx,hy,8.5*s,0,6.29); c.fill();
    c.beginPath();
    c.moveTo(hx-dir*3*s,hy-8*s); c.lineTo(hx+dir*2*s,hy-14*s); c.lineTo(hx+dir*5*s,hy-7*s);
    c.closePath(); c.fill();
    if(full && !P.dead){ c.fillStyle=eyeC; c.shadowColor=eyeC; c.shadowBlur=8;
      c.fillRect(hx+dir*1.5*s-4*s,hy-1.5*s,7*s,2*s); c.shadowBlur=0; }
    /* sword arm */
    const shx=sx+dir*3*s, shy=sy+6*s;
    const exx=shx+dir*Math.sin(P.a1)*11.5*s, eyy=shy+Math.cos(P.a1)*11.5*s;
    const hx2=exx+dir*Math.sin(P.a1+P.a2)*13*s, hy2=eyy+Math.cos(P.a1+P.a2)*13*s;
    c.strokeStyle=dark; c.lineWidth=5.5*s;
    c.beginPath(); c.moveTo(shx,shy); c.lineTo(exx,eyy); c.lineTo(hx2,hy2); c.stroke();
    if(full){ c.globalAlpha=0.26; c.strokeStyle=col; c.lineWidth=7.8*s;
      c.beginPath(); c.moveTo(shx,shy); c.lineTo(exx,eyy); c.lineTo(hx2,hy2); c.stroke(); c.globalAlpha=1; }
    /* blade along forearm */
    const bl=(40+30*P.ext)*s, bA=P.a1+P.a2;
    const tipx=hx2+dir*Math.sin(bA)*bl, tipy=hy2+Math.cos(bA)*bl;
    if(full){
      c.save(); c.strokeStyle=col; c.lineWidth=2.8*s;
      c.shadowColor=col; c.shadowBlur=6+(P.glow||0)*20;
      c.beginPath(); c.moveTo(hx2-dir*Math.sin(bA)*6*s, hy2-Math.cos(bA)*6*s); c.lineTo(tipx,tipy); c.stroke();
      c.shadowBlur=0;
      c.lineWidth=2*s;
      const gx=dir*Math.sin(bA+1.57)*4.5*s, gyv=Math.cos(bA+1.57)*4.5*s;
      c.beginPath(); c.moveTo(hx2+gx,hy2+gyv); c.lineTo(hx2-gx,hy2-gyv); c.stroke();
      c.restore();
    }
    /* guard shield arc */
    if(P.shield){
      const sgx=hx+dir*15*s, sgy=hy+20*s, base=dir>0?0:Math.PI;
      c.strokeStyle=`rgba(255,157,77,${0.5+0.3*Math.sin(t*20)})`;
      c.lineWidth=3.2*s;
      c.beginPath(); c.arc(sgx,sgy,30*s,base-0.72,base+0.72); c.stroke();
      c.strokeStyle=`rgba(255,157,77,${0.18+0.12*Math.sin(t*20+1)})`;
      c.lineWidth=7*s;
      c.beginPath(); c.arc(sgx,sgy,30*s,base-0.6,base+0.6); c.stroke();
    }
    if(P.ring){
      const rp=clamp((P.ringT-0.52)/0.4,0,1);
      c.strokeStyle=`rgba(255,90,31,${1-rp})`; c.lineWidth=2.5*s;
      c.beginPath(); c.ellipse(0,0,130*rp*s,22*rp*s,0,0,6.29); c.stroke();
    }
    P.tip={x:x+tipx, y:gy-P.bob*s*0.4+tipy};
    c.restore();
  }
  return {pose, draw};
})();
