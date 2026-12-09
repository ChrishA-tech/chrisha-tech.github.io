/* Shared FX engine for Chrish's portfolio demo pages:
   WebGL 3D animated background · full "symbiote" theme morph · Lenis smooth scroll + magnetic CTAs.
   Theme-aware via document.documentElement.dataset.theme (same system as the portfolio). */
(function(){
  "use strict";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- inject DOM: canvases + goo filter ---- */
  function el(tag, id){ var e=document.createElement(tag); if(id) e.id=id; e.setAttribute("aria-hidden","true"); return e; }
  var bg3d = el("canvas","bg3d"), symb = el("canvas","symb");
  document.body.insertBefore(symb, document.body.firstChild);
  document.body.insertBefore(bg3d, document.body.firstChild);
  var svgNS="http://www.w3.org/2000/svg";
  var svg=document.createElementNS(svgNS,"svg"); svg.setAttribute("width","0"); svg.setAttribute("height","0"); svg.style.position="absolute"; svg.setAttribute("aria-hidden","true");
  svg.innerHTML='<defs><filter id="goo"><feGaussianBlur in="SourceGraphic" stdDeviation="8" result="b"/><feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" result="g"/><feComposite in="SourceGraphic" in2="g" operator="atop"/></filter></defs>';
  document.body.appendChild(svg);

  /* ---- WebGL 3D background ---- */
  (function(){
    var gl; try{ gl=bg3d.getContext("webgl",{antialias:false,alpha:false,depth:false,powerPreference:"low-power"}); }catch(e){}
    if(!gl){ bg3d.style.display="none"; return; }
    var vs="attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    var fs=[
      "precision highp float;",
      "uniform vec2 u_res;uniform float u_t;uniform vec2 u_m;uniform float u_scroll;uniform float u_dark;",
      "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
      "float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=h(i),b=h(i+vec2(1,0)),c=h(i+vec2(0,1)),d=h(i+vec2(1,1));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}",
      "float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}",
      "void main(){",
      " vec2 uv=(gl_FragCoord.xy-.5*u_res)/u_res.y;",
      " uv+=u_m*.10; uv.y+=u_scroll*.00018;",
      " float t=u_t*.035;",
      " vec2 q=vec2(fbm(uv*1.3+t),fbm(uv*1.3+vec2(5.2,1.3)-t));",
      " vec2 r=vec2(fbm(uv*1.3+q*1.6+vec2(1.7,9.2)+t*.6),fbm(uv*1.3+q*1.6+vec2(8.3,2.8)-t*.6));",
      " float f=fbm(uv*1.3+r*1.4);",
      " float depth=smoothstep(.1,1.1,f+r.x*.4);",
      " vec3 dBase=vec3(.047,.047,.055), lBase=vec3(.956,.953,.937);",
      " vec3 base=mix(lBase,dBase,u_dark);",
      " vec3 a1=vec3(.30,.76,1.0), a2=vec3(.56,.40,1.0), a3=vec3(1.0,.42,.33);",
      " float amp=mix(.085,.16,u_dark);",
      " vec3 col=base;",
      " col+=a1*smoothstep(.40,.95,f)*amp;",
      " col+=a2*smoothstep(.48,1.0,r.x)*amp*.95;",
      " col+=a3*smoothstep(.66,1.05,q.y)*amp*.6;",
      " col-=(1.-depth)*mix(.03,.07,u_dark);",
      " float vig=smoothstep(1.35,.2,length(uv));",
      " col=mix(base,col,.55+.45*vig);",
      " gl_FragColor=vec4(col,1.);",
      "}"
    ].join("\n");
    function sh(ty,src){var s=gl.createShader(ty);gl.shaderSource(s,src);gl.compileShader(s);return s;}
    var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){bg3d.style.display="none";return;}
    gl.useProgram(pr);
    var buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    var loc=gl.getAttribLocation(pr,"p");gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    var U={res:gl.getUniformLocation(pr,"u_res"),t:gl.getUniformLocation(pr,"u_t"),m:gl.getUniformLocation(pr,"u_m"),scroll:gl.getUniformLocation(pr,"u_scroll"),dark:gl.getUniformLocation(pr,"u_dark")};
    var DPR=Math.min(innerWidth<760?1:1.25,devicePixelRatio||1);
    function size(){bg3d.width=Math.floor(innerWidth*DPR);bg3d.height=Math.floor(innerHeight*DPR);gl.viewport(0,0,bg3d.width,bg3d.height);}
    size();addEventListener("resize",size,{passive:true});
    requestAnimationFrame(function(){bg3d.classList.add("on");});
    var mx=0,my=0,tmx=0,tmy=0;
    if(!reduce) addEventListener("pointermove",function(e){tmx=(e.clientX/innerWidth-.5)*2;tmy=-(e.clientY/innerHeight-.5)*2;},{passive:true});
    var vis=true; document.addEventListener("visibilitychange",function(){vis=!document.hidden;});
    try{ new IntersectionObserver(function(es){es.forEach(function(e){vis=e.isIntersecting;});}).observe(bg3d); }catch(e){}
    var start=performance.now();
    (function frame(now){
      requestAnimationFrame(frame);
      if(!vis) return;
      mx+=(tmx-mx)*.04;my+=(tmy-my)*.04;
      gl.uniform2f(U.res,bg3d.width,bg3d.height);
      gl.uniform1f(U.t,reduce?0:(now-start)/1000);
      gl.uniform2f(U.m,mx,my);
      gl.uniform1f(U.scroll,scrollY);
      gl.uniform1f(U.dark,document.documentElement.dataset.theme==="light"?0:1);
      gl.drawArrays(gl.TRIANGLES,0,3);
    })(start);
  })();

  /* ---- full symbiote theme morph (only where a #themeBtn exists) ---- */
  (function(){
    var root=document.documentElement, obtn=document.getElementById("themeBtn");
    if(!obtn) return;
    // strip any existing theme handlers (onclick or addEventListener) by cloning
    var tb=obtn.cloneNode(true); obtn.parentNode.replaceChild(tb,obtn);
    function flip(){ var toLight=root.dataset.theme!=="light";
      root.classList.add("symb-swap");
      if(toLight) root.dataset.theme="light"; else delete root.dataset.theme;
      tb.textContent=toLight?"☾":"☀"; tb.setAttribute("aria-label",toLight?"Switch to dark mode":"Switch to light mode");
      try{localStorage.setItem("chrish-theme",toLight?"light":"dark");}catch(e){}
      requestAnimationFrame(function(){requestAnimationFrame(function(){root.classList.remove("symb-swap");});}); }
    var busy=false;
    tb.onclick=function(){
      if(busy) return;
      if(reduce||!symb.getContext){ flip(); return; }
      busy=true;
      var b=tb.getBoundingClientRect(), ox=b.left+b.width/2, oy=b.top+b.height/2;
      var x=symb.getContext("2d"), DPR=Math.min(2,devicePixelRatio||1), W=innerWidth, H=innerHeight;
      symb.width=W*DPR;symb.height=H*DPR;x.setTransform(DPR,0,0,DPR,0,0);
      symb.classList.add("on");
      var maxR=Math.hypot(Math.max(ox,W-ox),Math.max(oy,H-oy)), i;
      var TN=32, tends=[]; for(i=0;i<TN;i++){ var ta=i/TN*6.2832+(Math.random()-.5)*.3; tends.push({a:ta,sp:.82+Math.random()*1.08,wob:.22+Math.random()*.62,freq:2.6+Math.random()*5.2,ph:Math.random()*6.2832,seg:18,w:5+Math.random()*12,br:Math.random()<.5?{at:.4+Math.random()*.3,da:(Math.random()-.5)*1.5}:null}); }
      var dur=1300, reachEnd=.34, swapAt=.58, t0=performance.now(), swapped=false;
      x.strokeStyle="#08080a"; x.lineCap="round"; x.lineJoin="round";
      function strand(sx,sy,ang0,R,w,seg,freq,ph,wob,now,k){ var px=sx,py=sy; for(var i=1;i<=seg;i++){ var s=i/seg, d=s*R, ang=ang0+Math.sin(s*freq+ph+now*.005)*wob*(s*1.25), nx=sx+Math.cos(ang)*d, ny=sy+Math.sin(ang)*d; x.lineWidth=Math.max(1,w*2*(1-s*.9)*k); x.beginPath(); x.moveTo(px,py); x.lineTo(nx,ny); x.stroke(); px=nx; py=ny; } }
      (function run(now){
        var p=Math.min(1,(now-t0)/dur);
        x.clearRect(0,0,W,H); x.fillStyle="#08080a";
        var reachF=maxR*1.32, core=0, drip=0, k=1;
        if(p<=reachEnd){ var g=p/reachEnd; reachF*=Math.pow(g,.55); core=maxR*.12*g; }
        else if(p<=swapAt){ var g3=(p-reachEnd)/(swapAt-reachEnd); core=maxR*(.12+.98*g3*g3); }
        else { if(!swapped){swapped=true;flip();} var g2=(p-swapAt)/(1-swapAt), e=g2*g2*(3-2*g2); k=1-e; drip=e*H*1.25; core=maxR*1.08*k; }
        tends.forEach(function(td){ var R=reachF*td.sp, sy=oy+drip*td.sp;
          strand(ox,sy,td.a,R,td.w,td.seg,td.freq,td.ph,td.wob,now,k);
          if(td.br){ var bs=td.br.at, bang=td.a+Math.sin(bs*td.freq+td.ph+now*.005)*td.wob*(bs*1.25), bx=ox+Math.cos(bang)*(R*bs), by=sy+Math.sin(bang)*(R*bs);
            strand(bx,by,bang+td.br.da,R*(1-bs),td.w*.6,(td.seg*.6)|0,td.freq*1.3,td.ph+1.6,td.wob*1.4,now,k); }
        });
        if(core>0){ x.beginPath(); x.arc(ox,oy+drip*.5,core,0,6.2832); x.fill(); }
        if(p<1){requestAnimationFrame(run);}
        else{symb.classList.remove("on");x.clearRect(0,0,W,H);busy=false;}
      })(t0);
    };
  })();

  /* ---- apple-grade smoothness: lenis (dynamically loaded) + magnetic ---- */
  function magnetic(){
    document.querySelectorAll(".btn,a.btn,.pill").forEach(function(e){
      e.addEventListener("pointermove",function(ev){var r=e.getBoundingClientRect();e.style.transform="translate("+((ev.clientX-r.left-r.width/2)*.22)+"px,"+((ev.clientY-r.top-r.height/2)*.3)+"px)";});
      e.addEventListener("pointerleave",function(){e.style.transform="";});
    });
  }
  if(!reduce){
    magnetic();
    var s=document.createElement("script");
    s.src="https://cdn.jsdelivr.net/npm/lenis@1.1.14/dist/lenis.min.js";
    s.onload=function(){ if(!window.Lenis) return;
      var lenis=new Lenis({duration:1.15,easing:function(t){return 1-Math.pow(1-t,3.2);},smoothWheel:true,wheelMultiplier:.95});
      (function raf(t){lenis.raf(t);requestAnimationFrame(raf);})(0);
      document.querySelectorAll('a[href^="#"]').forEach(function(a){a.addEventListener("click",function(e){var id=a.getAttribute("href");if(id.length>1){var t=document.querySelector(id);if(t){e.preventDefault();lenis.scrollTo(t,{offset:-10});}}});});
    };
    document.head.appendChild(s);
  }
})();
