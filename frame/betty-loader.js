// Betty • deterministic Canvas 2D loader. All artwork is generated at runtime.
(function(root){
'use strict';
const {sin,cos,PI,pow,min,max,abs}=Math,T=2*PI;
const clamp=x=>max(0,min(1,x)), smooth=(a,b,t)=>{let x=clamp((t-a)/(b-a));return x*x*(3-2*x)};
const config={"fadeStart":0.16,"crest":0.3,"curvature":0.425,"cap":0.65,"morphAt":0.42,"morphTime":0.45,"release":0.56,"shrink":0.141,"starDust":460,"transfer":0.94,"finish":"Metal","starOn":"On","share":0.57,"swirl":2.4,"spin0":0.61,"spin1":1.19,"ramp":0.35,"rampTime":0.78,"gatherTime":0.76,"formSpread":0.15,"contrast":0.7,"flicker":0.63,"life":0.4,"ignition":0.35,"interior":0.3,"jitter":9.4,"densityAt":0.2833333333333333,"densityMax":0.88,"entry":"Copper","count":2350,"launch":0.15,"stagger":0.62,"grouping":0.69,"waveAngle":58,"curl":2.04,"pull":7,"coast":7,"settle":1,"intro":0.6,"idle":1,"reveal":1.32,"flash":0.9,"star":0.854,"bloom":1,"range":1,"flare":1,"core":1,"tint":"#fff5d8","aspect":1,"rotation":0,"pulse":0.3,"beats":1,"rise":0.22,"pop":0.12,"start":0,"travel":202.4,"tail":1,"size":1,"power":1.49,"radius":149.6,"turns":-1,"spread":24,"warp":1,"halo":1.12,"gather":0.1,"flying":650,"throw":1,"length":1,"weight":1,"spark":0.76,"shatter":86,"logo":0.825,"zoom":0,"form":0.325,"delay":0.325,"fillTime":0.13,"fire":1.29,"outline":0.12,"stroke":1.25,"edge":"#ffae79","dark":"#965338","copper":"#c37c55","shine":"#ffdaac","reflection":1,"roughness":0.48,"lip":1,"ambient":1,"grain":0.85,"angle":29,"band":133,"sweep":0.396,"duration":0.22,"bevel":1,"glint":1,"rim":0.57,"rimStart":0.61,"light":0.75,"scale":1,"x":0,"y":0,"bg":"#020101","seed":7,"warm":"#ff9148","trail":"#ff984b","hotspot":"#ffe1a3","metalExtra":0.14,"minOrbit":0.54};
function renderer(canvas,P=config,make=()=>document.createElement('canvas')){
 const g=canvas.getContext('2d');
 let seed=P.seed;
 const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
 const surface=(w,h=w)=>{let c=make();c.width=w;c.height=h;return c};
 function gradient(z,stops){stops.forEach(([p,c])=>z.addColorStop(p,c));return z}
 function sprite(stops,size=48){
  let c=surface(size),q=c.getContext('2d');q.scale(size/192,size/192);
  q.fillStyle=gradient(q.createRadialGradient(96,96,0,96,96,96),stops);
  q.fillRect(0,0,192,192);return c
 }
 const haze=sprite([[0,'#ffb16d'],[.12,P.warm+'aa'],[.37,P.warm+'48'],[.7,'#ad45211a'],[1,'#993e1800']],128),
 hot=sprite([[0,P.hotspot],[.14,'#ffdeb0ed'],[.35,P.trail+'90'],[.64,P.warm+'33'],[1,'#ff643000']]),
 speck=sprite([[0,P.hotspot],[.32,'#ffeacc'],[.66,P.trail+'ae'],[1,'#ff723600']],16);
 function glow(im,x,y,w,h,k){
  if(k<.004||w<=0||h<=0)return;
  g.globalAlpha=min(1,k);g.drawImage(im,x-w,y-h,w*2,h*2)
 }
 // Original 253 x 320 alpha crop, losslessly run-length encoded.
 const mask=surface(253,320),mc=mask.getContext('2d'),pixels=mc.createImageData(253,320);
 const data=atob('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AZlQ/wGZDgBr/wHMAWYwAFL/AWYLAAEzAZls/wHMAZkvAAGZUf8BmQsAATNv/wFmLgABzFL/CgABM3D/AcwBMy0AAWZS/wEzCQABM3H/AZkBMywAAcxS/wGZCQABmXL/AZksAAHMU/8BMwgAAcxy/wHMAWYrAAGZU/8BZgcAAWYBzHT/ATMqAAHMVP8HAAFmdv8BMykAAZlT/wHMATMGAAHMdf8BzAGZKQABmVT/ATMFAAEzAcx2/wHMATMoAAGZAcxT/wFmBQABmXj/AcwBMycAAZlV/wUAev8BZicAAWZV/wEzBAABzHn/AcwnAAGZVf8BZgQAfP8mAAHMVf8BZgQAAcx7/wFmJQABZlX/AZkBMwIAATN9/yUAAZlV/wGZATMCAAEzfv8kAAHMVf8BmQIAATMBzH7/ATMjAAHMVf8BzAMAAZl//yMAAZlW/wEzAgABzH7/AcwjAAHMVv8BzAGZAcx//wHMAWYiAAGZV/8BzIH/AcwiAAFm2v8BmSEAAczb/wEzIAABzNv/AZkgAAHM2/8BmR8AATMBmdv/AcwBMx8AAZnc/wEzHwABmdz/AcweAAEzAZnc/wHMHwABZt3/ATMeAAGZ3f8BzB4AAZne/x4AAZne/wGZHQABzN//HAABMwGZ3/8dAN//AcwBMxwA4P8dAAHM3/8BmRwAAZnf/wGZHAABzN//AcwcAAHM4P8cAAGZ4P8cAAHM4P8BmRsAAWbg/wHMGwABmeD/AZkBMxoAAZnh/xsAAszf/wHMATMaAAGZ4f8bAAFm4f8BMxoAAczg/wHMATMaAAHM4f8BMxoAAszg/wFmGgABmeH/AZkaAAGZ4f8bAAGZ4f8BmRoAAWbh/wEzGgABZuH/ATMaAAFm4P8BzAFmGgABzOH/ATMaAAFm4f8BZhoAAczh/wEzGgABzOH/ATMaAAGZ4P8BzAEzGgABmeH/GwABmeD/AZkbAAGZ4P8BmRsAAczg/wGZGwABzOD/ATMbAAHM4P8BMxsAAczf/wHMHAABmd//AcwcAAHM3/8BzBwAAczf/wFmHAABZt//ATMcAAFm3/8dAAGZ3/8dAAFm3v8BmR0AAcze/wEzHQABzN3/AcweAAFm3f8BzB4AAczd/wFmHgABmd3/ATMeAAGZ3P8BZh8AAczc/wFmHwABmdv/AcwgAAGZ2/8BmSAAAcza/wHMAWYgAAGZ2v8BzCEAAcza/wFmIQABmdr/IgABmdn/AjMhAAGZ2P8BzCMAAczY/wEzIwABZtf/AZkkAAHM1/8lAAEz1v8BzCUAATPW/wEzJQABZtX/AZkmAAFm1P8BzAGZJgABZtT/AWYnAAEz0/8BzAEzJwABZtP/ATMoAAFm0f8BzCoAATPS/yoAATMBzM//AcwBMyoAAczQ/ywAAZnP/wFmLAABmc7/AcwtAAHMzf8BzAEzLQABzMz/AcwvAAHMzP8BMy4AAWYBzMr/AcwBZi8AATPL/wFmMAABM8n/AZkyAAHMyf8BAAEzMAABZgHMx/8BzAEzMgABZsj/ATMzAAGZxv8BzAFmMwABM8b/Acw1AAHMxv82AMX/NgABM8T/Acw3AAHMw/8BZjYAATMBzMP/AWYBMzUAATMBzML/AcwBMzQAATMBAAHMw/8BZjUAATMCzML/AZk1AAEzAWYCzMD/AcwBmTQAATMBZgLMwv8BmTQAAWYBmcP/AswBAAEzMgABZgHMw/8BzAGZATMyAAEzAWbE/wHMAWYCMzMAAWbD/wHMAZkBZgEzNAACzMD/AZkCMzgAv/8DZjsAuv8DzAEzPwCz/wLMAv8BzAJmQwABzAP/AcwF/wHMAv8BzAL/AcwB/wTMAf8CzAL/AswC/wHMAf8CzAH/AcwB/wHMAf8BzAH/AcwB/wPMA/8FzAH/AcwB/wHMAf8BzAH/ApkCzAH/AcwB/wrMAf8BzAL/AcwD/wGZAcwBmQH/BMwD/wHMApkBzAL/AcwB/wHMAf8BzAH/AcwD/wGZAcwBmQHMAZkBzAGZAcwBmQHMAZkB/wLMApkBzAGZAf8DmQHMAv8CzAKZAcwB/wGZAcwDmQFmAcwDmQLMBJkBZgKZAcwCmQZmATMBmQFmATMCZgEzAWYBM0gAAWYDMwFmATMCAAFmATMCAAEzAQACMwEAATMBAAEzAQABMwFmAQABMwEAATMBAAczAWYBAAEzAQABMwIAATMBAAUzAgABMwEAAzMBAAEzBAACMwEAATMEAAMzAQABMwEAAjMBAAEzAgABMwYAATMKAAEzAwABMwQAAjMCAAEzAwABMwEAATMFAAEzCAABMx8AATNUAA==');
 for(let i=0,j=3;i<data.length;i+=2){
   let n=data.charCodeAt(i),v=data.charCodeAt(i+1);
   while(n--){pixels.data[j]=v;j+=4}
 }
 mc.putImageData(pixels,0,0);
 const unit=P.logo,rx=34,ry=34,logo=new Path2D(),star=new Path2D(),inner=[],edge=[];
 // Delta-coded original contour in sixteenths of a pixel.
 const trace=atob('inqNfY9/kICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICPf45+jH6KfoqAioKMgo6Cj4GQgJCAkICPf45+jH6KfoqAioKMgo6Cj4GQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICPf45+jH6KfoqAioKMgo6Cj4GQgJCAkICPgY6CjYOMhI2DjoKPgY+BjoKNg4yEjYONg42DjYOLhYuFi4WLhY2DjYONg42Di4WLhYuFi4WMhIyEjISLhYuFi4WKhouFioaJh4qGiYeKhouFioaLhYuFioaLhYqGiYeJh4iIiYeJh4qGioaJh4mHiIiIiIiIiIiIiImHiYeJh4mHiIiIiIiIiIiIiIiIiIiIiIeJh4mHiYaKh4mHiYeJiIiIiIeJhoqGioWLhoqHiYeJiIiHiYeJhoqFi4aKhYuFi4aKhYuFi4aKhYuFi4aKhYuFi4aKhYuFi4WLhIyEjISMhIyDjYONg42DjYSMg42DjYONg42EjIONgo6CjoKOg42EjIONgo6Bj4CQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJCAkICQgJB/j36OfY18jH2NfY19jX2NfIx9jX6Ofo5+jn2NfIx8jHyMfIx7i3uLe4t7i3yMfIx8jHuLe4t7i3qKe4t7i3qKe4t7i3qKe4t7i3qKe4t6inmJeYl4iHmJeYl6inuLeop7i3qKeYl5iXiIeIh4iHmJeYl6inqKeYl5iXiIeIh4iHiId4d3h3aGdoZ3h3mJeYl5iXeHd4d3h3eHeIh4iHiId4d3h3aGdYV2hnWFdoZ3h3aGd4d2hnWFdoZ1hXWFdoZ1hXWFdoZ1hXWFdoZ1hXWFdYV0hHSEdIR0hHSEdIR0hHWFdYV1hXWFc4NygnKCcoJzg3SEc4NygnKCcoJzg3SEc4NygnGBcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBxf3J+c310fHN9cn5yfnJ+c310fHR8dHx0fHR8dHx0fHR8dXt1e3V7dnp1e3V7dnp1e3V7dnp1e3Z6d3l2end5dnp2end5d3l4eHh4eHh3eXd5d3l3eXl3eXd5d3d5dnp2end5eXd6dnp2eXd6dnp2e3V8dHt1enZ5d3h4eXd5d3p2e3V6dnt1e3V7dXx0fHR8dHt1e3V7dXt1fXN+cn5yfnJ9c3x0fHR8dHx0fHR9c35yf3GAcIBwf3F+cnx0enh5e3iAeYV6iHyMfo5/j4CQf49+jn2NfIx9jX6Of49/j36OfY18jHyMfIx8jHyMfIx8jHyMe4t7i3uLe4t8jHyMe4t6inmJeIh5iXmJeop7i3qKe4t6inmJeop5iXqKeop5iXmJeIh4iHiIeIh4iHiId4d3h3aGdoZ3h3eHeIh3h3eHdoZ2hneHdoZ3h3aGdoZ3h3aGd4d2hnWFdYV0hHSEdIR1hXWFdYV1hXODc4Nzg3ODdIRzg3KCcoJygnODdIRzg3KCcYFwgHGBcoJ0hHiGe4eAiISIhoiIhoiEiIKIgImBioKMgo6Cj4GPgY6CjYOMhI2DjYONg42DjISMhIyEjISMhIyEjISMhIuFi4WLhYqGi4WLhYqGi4WKhomHioaJh4qGioaJh4qGiYeKhoqGiYeJh4iIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIeJh4mGioWLhoqFi4aKh4mHiYiIh4mHiYaKhYuGioWLhYuFi4SMhIyEjISMhIyEjISMhIyDjYONg42DjYSMg42DjYONg42EjIONgo6CjoONhoqJhYqAinuGd4V1hHSEdINzgnKBcYBwgXGCcoNzhXWFdYV1hXWDc4Nzg3ODc4V1hXWFdYZ2hXWFdYZ2hXWGdod3hnaGdoV1hHSFdYZ2h3eIeIh4iHiIeIh4iHiIeId3h3eGdoZ2h3eHd4h4iHiJeYl5inqKeol5iXmIeIl5iXmKeop6iXmKeop6i3uMfIt7inqKeol5inqLe4t7jHyMfIx8jHyMfIx8jHyMfI19jX2NfY19jHyNfY5+j3+QgJCAj3+Ofo19i32LfoqBiYKJgIiAiYGKgoyCjoKOgI5+jH6KfoqAioKMgo6Cj4GQgI+BjoKNg4yEjYOOgo+Bj4GOgo2DjISNg42DjYONg4yEjISMhIyEjISMhIyEjISMhIyEjISMhIuFi4WLhYqGi4WLhYuFjISMhIyEi4WLhYqGiYeKhomHioaKhomHioaJh4qGi4WKhouFioaJh4mHiIiJh4mHiYeJh4iIiIiJh4mHiYeKhomHiYeJh4eJh4mHiYeJiIiIiIiIiIiJh4mHiYeJh4eJh4mHiYeJiIiHiYeJhoqGioeJh4mIiIeJh4mGioWLhoqFi4aKh4mGioeJhoqGioeJhoqHiYaKhYuFi4SMhIyFi4aKhoqHiYaKhYuFi4ONg42DjYONhIyEjISMhIyFi4WLhYuFi4ONgo6CjoKOg42EjIONgo6CjoKOg42EjIONgo6Bj4CQgJCAkICQgY+CjoKMgoqBiYCIgIiAiH+Jfop+jH6Of4+AkICQgJCAkICQgJB/j36OfY18jH2Nfo5+jn6OfY18jH2Nfo5+jn6OfY18jHyMfIx8jHuLe4t7i3uLfY19jX2NfY17i3uLe4t6inuLe4t6inuLe4t6inuLe4t6inuLe4t7i3yMe4t6inmJeIh5iXmJeYl6inmJeop6inmJeYl4iHmJeYl6inqKeYl5iXiIeIh4iHiIeIh4iHiIeIh4iHiIeIh4iHiIeIh4iHiIeIh4iHiIeIh3h3eHdoZ2hneHdoZ3h3aGdoZ3h3eHeIh3h3eHdoZ2hneHdoZ3h3aGdYV2hnWFdYV2hnWFdYV2hnWFdYV1hXSEdIR1hXaGdoZ2hnSEc4Nzg3ODdIRzg3ODc4Nzg3WFdYV1hXWFc4NygnKCcoJzg3SEc4NygnGBcIBwgHCAcYFygnSCdoJ2gHZ+dH5yfnF/cIBxgXKCc4N0hHODcoJygHJ+dH52fnaAdoJ0gnKCcYFwgHCAcIBwgHF/cn50fnZ+doB2gnSCcoJxgXCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHF/c312enp2fXOAcoNzhXWIeIl5iXmKeol5inqLe4p6i3uLe4t7jHyMfIx8jHyMfIx8i3uKeop6iXmKeot7inqLe4p6iXmJeYh4iHiIeIh4h3eHd4Z2hXWGdoV1hXWFdYR0hHSEdIR0g3OCcoFxgHCAcIBwgXGCcoNzhHSDc4JygXGAcIBwgHCAcH9xfnJ+dH52f3eAeH93fnZ+dH5yf3GAcIBwgHCAcIBwgHCAcIFxgnKCdIJ2gHZ/d392gXaCd4B3gHiAd4J3gXZ+dX11fXN+cn9xgHCAcIBwgHCAcIBwgHCBcYJygnSCdoF3gHiBd4J2gnV/dH50fHR9c35yf3GBcYJygnSCdoB2fnZ+dH9zgXOCdIJ2gHZ+dn50fnJ/cYBwgHCAcIBwgHCAcIBwgXGCcoJ0gnaAdn52fnR+cn9xgHCBcYJygnSCdoB2fnZ+dH5yf3GBcYJygnSCdoB2f3d/doF2gXeAdn52fnR+cn9xgHCAcIFxgnKCdIJ2gHZ+dn50fnJ/cYBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgXGCcoNzg3WCdX51fnZ+dYF2gXeAdn52fnR/c4FzgnSCdoB2fnZ+dH5yf3GAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCBcYJyg3OEdIJ0gHR+dHx0fXN+cn9xgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgHCAcIBwgXGCcoJ0gnaAdn52fnWAdIJ1gnaAdn52fnR+cn9xgHB/cX5yfXN8dH1zfXN9c31ze3V7dXp2eXd6dnl3enZ6dnl3d3l2enZ6d3l2end5dnp1e3Z6dXt1e3Z6dXt1e3Z6dXt1e3V7dHx0fHR8dHx0fHR8dXt2end5eHh4eHl3enZ8dH9zgnQ=');
 let px=2042,py=1514;
 for(let i=0;i<=trace.length;i+=2){
  if(i){px+=trace.charCodeAt(i-2)-128;py+=trace.charCodeAt(i-1)-128}
  const x=(px/16-240.5)*.65,y=(py/16-243.5)*.65;
  const inside=i>=944&&i<=1768,point=[x,y,inside];
  if(i)logo.lineTo(x,y);else logo.moveTo(x,y);
  if(inside){if(!inner.length)star.moveTo(x,y);else star.lineTo(x,y);inner.push(point)}
  edge.push(point)
 }
 logo.closePath();star.closePath();
 // One continuous quadrant repeated by exact quarter turns. Match each tip
 // separately so contour points never travel across the center.
 const smoothStar=new Path2D(),ideal=[],slots=[0,103,207,310,inner.length-1];
 const quarter=(x,y,n)=>[[x,y],[y,-x],[-x,-y],[-y,x]][n];
 const R=33.4,h=P.cap,d=P.curvature*R;
 smoothStar.moveTo(R,0);
 for(let n=0;n<4;n++){
  const start=slots[n],end=slots[n+1];
  const arcs=[
   [R,0,R,-h*.64,R-h*.46,-h,R-h,-h],
   [R-h,-h,d,-h,h,-d,h,h-R],
   [h,h-R,h,h*.46-R,h*.64,-R,0,-R]
  ];
  for(const a of arcs)smoothStar.bezierCurveTo(...quarter(a[2],a[3],n),...quarter(a[4],a[5],n),...quarter(a[6],a[7],n));
  for(let i=start;i<=end;i++){
   const u=(i-start)/(end-start),cap=h/(2*R),j=u<cap?0:u>1-cap?2:1;
   let t=j===0?u/cap:j===2?(u-1+cap)/cap:(u-cap)/(1-2*cap),v=1-t,A=arcs[j];
   const at=k=>v*v*v*A[k]+3*v*v*t*A[k+2]+3*v*t*t*A[k+4]+t*t*t*A[k+6];
   ideal[i]=quarter(at(0),at(1),n)
  }
 }
 smoothStar.closePath();
 function profile(o){
  const u=clamp((o/P.form-P.morphAt)/P.morphTime);
  if(u===0)return [smoothStar,ideal];
  if(u===1)return [star,inner];
  const f=u*u*u*(10-15*u+6*u*u),path=new Path2D();
  const points=ideal.map(([x,y],i)=>{
    x+=(inner[i][0]-x)*f;y+=(inner[i][1]-y)*f;
    if(i)path.lineTo(x,y);else path.moveTo(x,y);
    return [x,y]
  });
  path.closePath();return [path,points]
 }
 const face=surface(640,640),fg=face.getContext('2d');
 fg.translate(320,320);fg.scale(2.6,2.6);
 fg.fillStyle=gradient(fg.createLinearGradient(-18,-110,16,112),
    [[0,P.copper],[.45,P.dark],[.84,P.dark],[1,P.copper]]);
 fg.fillRect(-125,-125,250,250);
 fg.globalCompositeOperation='destination-in';
 fg.drawImage(mask,-114.5*.65,-150.5*.65,253*.65,320*.65);
 // Preserve the deterministic sequence without rendering unused scenery.
 for(let i=0;i<38*3+17*(1+90*3)+1600*2;i++)rand();
 // Satin finish. Combine broad changes in brushing direction with fine tool marks.
 const grain=surface(600),m=grain.getContext('2d');
 let noiseSeed=5913;
 const noise=()=> (noiseSeed=Math.imul(noiseSeed,1664525)+1013904223>>>0)/4294967296;
 m.translate(300,300);
 // Spread the one-time texture work over successive frames.
 let cursor=0;
 function prepare(target){
  while(cursor<target){
   const i=cursor++;
   if(i<1600){
    m.rotate(.037);m.fillStyle=i%2?'#ffebc4':'#420f05';
    m.globalAlpha=noise()*.015*P.grain;m.fillRect(0,0,410,noise()*3)
   }else if(i<1940){
    m.rotate(noise()*6.28);m.beginPath();m.moveTo(0,0);m.lineTo(460,0);
    m.lineTo(460,noise()*60);m.closePath();m.globalAlpha=noise()*.031*P.grain;
    m.fillStyle=i%2?'#ffe9c3':'#400f03';m.fill()
   }else{
    m.globalAlpha=noise()*.075*P.grain;m.fillStyle=i%2?'#fff5cd':'#230e03';
    m.fillRect(noise()*600-300,noise()*600-300,1,1)
   }
  }
 }
 const particles=Array.from({length:P.count},(_,i)=>({
  a:T*rand(),r:rand(),q:rand(),z:rand(),v:rand(),p:rand(),unused:rand()
 }));
 // Each launch point retains its index through the orbit and landing.
 edge.forEach((point,i)=>point[3]=i);
 const polar=edge.slice().sort((a,b)=>Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0]));
 let key='',dest=[];
 // Six bytes per fitted spark: angular bin, radial offset, energy, width, length.
 const packed=atob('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');
 const fitted=Array.from({length:packed.length/6},(_,i)=>{
   const byte=j=>packed.charCodeAt(6*i+j);
   return {a:(byte(0)+256*byte(1))*T/2048,r:byte(2)-50,k:byte(3)/248,w:byte(4)/100,l:byte(5)}
 });
 // A tapered trail with a compact incandescent tip. Precompute falloff once.
 const peaks=fitted.map(sample=>{
  const band=sample.r*P.spread/24;
  const peak=(angle,rad,span)=>Math.exp(-((sample.a-angle)**2)/(span*span)-((band-rad)**2)/54);
  return peak(3.69,-1,.17)+peak(.17,-2,.26)+peak(.008,-22,.1)+peak(1.13,20,.075)
 });
 function brush(){
  const c=surface(128,48),b=c.getContext('2d'),im=b.createImageData(128,48);
  const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const tail=rgb(P.trail),warm=rgb(P.warm),tip=rgb(P.hotspot);
  for(let y=0;y<48;y++)for(let x=0;x<128;x++){
   const h=(y-23.5)/2.6,u=(x-106)/100;
   const body=Math.exp(-.74*h*h-3.5*u*u)*(u>0?Math.exp(-u*130):1);
   const pin=Math.exp(-.19*h*h-4900*u*u);
   const halo=P.halo*((.085*Math.exp(-.028*h*h-9*(u+.24)**2)+.085*Math.exp(-.07*h*h-80*u*u))*clamp((.205-u)*7));
   let j=(y*128+x)*4;
   for(let c=0;c<3;c++)im.data[j+c]=tail[c]*body*.86+tip[c]*pin*.93+warm[c]*halo;
   im.data[j+3]=255
  }
  b.putImageData(im,0,0);return c
 }
 const stroke=brush();
 function fire(x,y,angle,len,w,k){
  if(k<.005)return;
  g.save();g.translate(x,y);g.rotate(angle);g.globalAlpha=clamp(k);
  g.drawImage(stroke,-1.06*len,-9.23*w,1.28*len,18.46*w);g.restore()
 }
 // Sample the original B alpha independently of the orbit random stream.
 const embers=[];
 function insideB(x,y){
  const u=Math.floor(x/.65+114.5),v=Math.floor(y/.65+150.5);
  return u>=0&&u<253&&v>=0&&v<320&&pixels.data[(v*253+u)*4+3]>205
 }
 function ember(i){
  if(embers[i])return embers[i];
  let seed=Math.imul(i+1,2654435761)>>>0;
  seed=Math.imul(seed^(seed>>>16),0x7feb352d);seed=Math.imul(seed^(seed>>>15),0x846ca68b);seed^=seed>>>16;
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let n=0;n<48;n++){
   const x=-74+next()*164,y=-97+next()*206,dx=(next()-.5)*17,dy=-5-next()*13;
   if(insideB(x,y)&&insideB(x+dx*.5,y+dy*.5)&&insideB(x+dx,y+dy)&&
      insideB(x-2,y)&&insideB(x+2,y)&&insideB(x,y-2)&&insideB(x,y+2))
    return embers[i]=[x,y,dx,dy]
  }
  return embers[i]=[-52,31,3,-10]
 }
 function copper(t,o,cycle,exit,zoom){
  const n=P.count,main=Math.round(n*P.share),end=o>0?((exit-P.intro)/P.idle)%1:cycle;
  const speed=-P.turns,phase=T*speed*end,collapse=max(0,o/P.form);
  // The orbit never brakes. Only the detached part of a trail settles.
  const omega=T*speed*P.form*P.reveal/(.65*P.idle);
  const arc=Math.sign(omega)*min(P.curl*.52,abs(omega)*.39);
  const rotation=collapse*omega;
  const tail=.125*P.settle;
  const drift=1-smooth(0,1,t),arrival=smooth(.56,.96,t);
  const ramp=smooth(P.ramp,P.ramp+P.rampTime,t);
  const pre=T*(t-1)*(P.spin0+(P.intro/P.idle-P.spin0)*ramp);
  const density=clamp((t-P.densityAt)/(1-P.densityAt))*P.densityMax;
  const solid=P.finish==='Metal';
  if(!n||(solid&&o>P.form+tail+.05))return;
  if(o>0){
   const id=[n,main,phase,arc].join('/');
   if(id!==key){
    key=id;
    let order=Array.from({length:n},(_,i)=>{
     const a=(i<main?fitted[i%1340].a:particles[i].a)+phase+arc*.87;
     return {i,a:Math.atan2(sin(a),cos(a))}
    }).sort((a,b)=>a.a-b.a);
    order.forEach(({i},j)=>dest[i]=polar[Math.floor((j+.5)*polar.length/n)])
   }
  }
  const clock=t<1?t-1:end+max(0,o)*P.reveal/.65/P.idle;
  for(let i=0;i<n;i++){
   let {a,r,q,z,v,p}=particles[i],sample=fitted[i%1340],core=i<main;
   let birth=P.start+P.launch*p,age=clamp((t-birth)/(1-birth));
   if(age<=0)continue;
   let lock=smooth(min(.999,P.gather+P.formSpread*(v-.5)),min(1,P.gather+P.gatherTime+P.formSpread*(v-.5)),t);
   let theta=(core?sample.a:a)+(t<1?pre:phase);
   let swirl=P.swirl*(1-lock)*(.55+q*.75);
   theta-=swirl*speed;
   const flight=clamp(age*1.35);
   const band=core?sample.r*P.spread/24:(r-.5)*58;
   let R=P.radius+band*440/1080+P.warp*sin(T*clock*2+a)*1.12;
   R=R*lock+(1-lock)*(P.travel*(.12+.78*r)*flight);
   let w=(core?sample.w:.85+q)*P.weight*.405;
   let len=(core?sample.l*.89:12)*P.length;
   let k=core?sample.k*P.spark*(.19+.39*P.contrast*sample.k**2):.05*P.spark;
   const flick=1+P.flicker*.56*sin(T*(o>0?end:clock)*(2+i%4)+p*T);
   k*=flick;
   let heading=theta+Math.sign(speed)*PI/2;
   let u=(p+clock*Math.max(1,Math.round(P.idle/P.life))+10)%1;
   if(!core){
    const shed=i-main<P.flying;
    if(o>0){
     const rate=Math.max(1,Math.round(P.idle/P.life));
     const launch=(p+end*rate+10)%1;
     u=launch // Keep the same radius and light instead of ending the shed lifetime.
    }
    R+=(shed?1:-.45)*u*u*P.throw*(12+q*80);
    heading-=Math.sign(speed)*u*(shed?.84:-.32);
    k=(shed?.27:.1)*(.08+.92*z**4)*sin(PI*u)**2*P.spark;
    len*=.4+v*1.8;w*=.23+.82*z*z;
   }
   const head=theta+Math.sign(speed)*min(1,age*2.7)*1.2;
   heading=head+(heading-head)*lock;
   len=len*lock+(1-lock)*P.tail*(1+11*z)*flight;
   const reveal=smooth(.01,.22,age)*(1-lock);
   let born=clamp((density-p)*25),startLight=(.08+.72*z**4)*P.power*reveal;
   k=(startLight*1.35+k*lock)*(.07+.93*born);
   w=w*lock+(.28+q*.76)*P.size*(1-lock);
   // Keep even the dimmest live embers visible during their wait.
   if(o>0)k=max(k,P.spark*(.066+.062*z)*smooth(0,.034,collapse));
   // Offset neighboring landing points together, leaving the global clock intact.
   let delay=0,run=0,tau=0,f=0;
   if(o>0){
    const [gx,gy]=dest[i],angle=P.waveAngle*PI/180;
    const axis=(gx*cos(angle)+gy*sin(angle))/Math.hypot(83*cos(angle),105*sin(angle));
    const ripple=.092*sin(.066*gx+.033*gy)+.053*cos(.11*gy-.05*gx);
    const group=smooth(-1,1,axis+ripple);
    // Mix loose individual releases into the sweep so the last orbiters
    // are distributed around the circle instead of occupying a single arc.
    const rank=P.grouping*group+(1-P.grouping)*p;
    delay=min(.78,P.stagger*(v<.18?.84+.35*p:v<.35?p:rank));
    run=max(0,collapse-delay)/(1-delay);
    const local=clamp(run);
    const lead=.95*(1-rank)+.25*r;
    const u=local+lead*local*(1-local)**2;
    f=u*u*u*(10-15*u+6*u*u);
    tau=run+.26*local*(1-local);
   }
   const decay=1-f,bend=4*f*decay;
   if(o>0){
    const spin=rotation;
    theta+=spin;heading+=spin;
    R+=bend*(z-.5)*P.shatter*.22
   }
   let x=cos(theta)*R,y=sin(theta)*R;
   if(f>0){
    const [tx,ty,inset,index]=dest[i];
    // Travel a short distance along the original alpha contour, with no
    // preferred direction. Each particle has its own drag and release time.
    const drag=Math.exp(-max(0,tau-.44)*(2.7+1.6*q)/P.settle);
    const shift=P.coast*(2*v-1)*drag*(inset?.56:1)/.52;
    const pos=(index+shift+edge.length)%edge.length,j=Math.floor(pos),frac=pos-j;
    const A=edge[j],B=edge[(j+1)%edge.length];
    let X=A[0]+frac*(B[0]-A[0]),Y=A[1]+frac*(B[1]-A[1]);
    const free=!inset&&q<P.interior;
    if(free){
     const [sx,sy,dx,dy]=ember(i);
     const drift=clamp((o-P.form+.048)/(.135+.048*p));
     X=sx+dx*drift+1.35*sin(PI*drift)*cos(a);
     Y=sy+dy*drift;
    }
    const jitter=(inset?.14:1)*P.jitter*(.14+v**3)*.405*(.035+1.4*drag);
    X=X*zoom+jitter*cos(a+o*3);Y=Y*zoom+jitter*sin(a+o*3);
    // Keep the moving source in Cartesian coordinates to avoid angle
    // wrap and reverse sweeps. Ease onto a radial path near the outline.
    const align=smooth(.12,.79,f),rad=Math.hypot(tx,ty)||1;
    const dx=R*tx/rad,dy=R*ty/rad;
    const ax=x+(dx-x)*align,ay=y+(dy-y)*align;
    const diff=Math.atan2(Y-ay,X-ax)-heading;
    heading+=Math.atan2(sin(diff),cos(diff))*smooth(.04,.57,f);
    x=ax+(X-ax)*f;y=ay+(Y-ay)*f;
    const glow=P.fire*(.14+.78*v**3)*(.74+.26*sin(a+o*19));
    
    const fade=solid?1-smooth(P.form+.012*z,P.form+tail*(.68+.32*p)+.04*z,o):1;
    k=(k*decay+glow*f+P.spark*.083*bend)*fade;
    if(free){
     const dim=1-smooth(P.form-.026+.024*v,P.form+.047+.061*p,o);
     k*=1-f+f*dim*(.77+.23*sin(a+o*45));
    }
    const velocity=bend;
    len=len*decay+velocity*P.pull+f*(.95+.85*drag);
    w=w*decay+f*(.28+z*.44)
   }
   fire(x,y,heading,len,w,k);
   if(core&&k>.02)glow(haze,x,y,18,18,k*.053*P.halo);
   if(core&&lock>.2&&f<.99){
    const spike=peaks[i]*(1-f)*lock;
    if(spike>.04){
     g.save();g.translate(x,y);g.rotate(heading);
     glow(speck,-6,0,14,1.22,spike*.14*P.spark);glow(hot,-6,0,19,4,spike*.045*P.halo);g.restore()
    }
   }
   if(f>.15)glow(hot,x,y,5,5,k*f*.41)
  }
  if(t<.45)glow(haze,0,0,48,48,P.ignition*sin(PI*t/.45)**2)
 }
 function monogram(o){
  if(o<=0)return;
  let form=smooth(0,P.form,o),fill=smooth(P.delay,P.delay+P.fillTime,o),rim=smooth(P.rimStart,P.rimStart+.2,o)*P.rim;
  g.save();g.lineJoin='round';
  g.globalAlpha=P.outline*(['Copper','Linked'].includes(P.entry)?smooth(P.form*.76,P.form,o):form)*(1-fill*.94);g.strokeStyle=P.edge;g.lineWidth=P.stroke;
  if(P.entry==='Trace')g.setLineDash([Math.max(.001,form*1200),1500]);
  g.stroke(logo);g.setLineDash([]);
  if(fill){
   prepare(38940);
   g.globalCompositeOperation='source-over';g.globalAlpha=fill;
   const progress=smooth(P.sweep,P.sweep+P.duration,o),angle=P.angle*PI/180,
    dx=cos(angle),dy=sin(angle),s=(progress-.5)*410,
    width=P.band*(.36+.56*P.roughness),shine=fill*P.reflection;
   // Soft studio illumination and a moving strip reflection on the face.
   g.drawImage(face,-320/2.6,-320/2.6,640/2.6,640/2.6);
   g.save();g.clip(logo);
   function pool(x,y,r,color,intensity){
    g.globalAlpha=clamp(intensity*fill);
    g.fillStyle=gradient(g.createRadialGradient(x,y,0,x,y,r),[[0,color],[1,color+'00']]);
    g.fillRect(-120,-120,240,240)
   }
   pool(-56,75,120,'#ffc794',.28*P.ambient);
   pool(61,-67,132,'#ffb878',.23*P.ambient);
   pool(72,38,100,'#501e12',.22);
   pool(-59,-39,75,'#53200f',.21);
   g.globalAlpha=fill;g.drawImage(grain,-120,-120,240,240);
   g.globalCompositeOperation='lighter';
   function softbox(pos,r,f){
    g.globalAlpha=clamp(f);
    g.fillStyle=gradient(g.createLinearGradient((pos-r)*dx,(pos-r)*dy,(pos+r)*dx,(pos+r)*dy),
      [[0,P.shine+'00'],[.16,P.shine+'14'],[.33,P.shine+'84'],[.46,P.shine+'e6'],[.55,P.shine+'f6'],[.69,P.shine+'95'],[.83,P.shine+'2b'],[1,P.shine+'00']]);
    g.fillRect(-120,-120,240,240)
   }
   softbox(s,width,.445*shine);
   softbox(s-28,width*1.52,.095*shine);
   softbox(s+width*.29,width*.18,.06*shine*(1-P.roughness));
   g.restore();
   // Rounded lip with a shadow on the return edge and selective grazing reflections.
   const lip=P.stroke*P.lip;
   g.save();g.clip(logo);g.globalCompositeOperation='source-over';
   g.lineWidth=lip*3.4;g.globalAlpha=.16*fill*P.bevel;g.strokeStyle='#591d0e';g.stroke(logo);
   g.lineWidth=lip*1.85;g.globalAlpha=.68*fill*P.bevel;
   g.strokeStyle=gradient(g.createLinearGradient(-72,-97.65,80,107),[[0,'#ffdfb8'],[.19,'#9b5535'],[.4,'#ffcca0'],[.61,'#79351e'],[.79,'#df8a54'],[1,'#74341c']]);
   g.stroke(logo);g.restore();
   g.globalCompositeOperation='lighter';
   function catchLight(x,y,r,k){
    g.strokeStyle=gradient(g.createRadialGradient(x,y,0,x,y,r),[[0,'#fff2d6'],[.32,'#ffdaa7ad'],[.68,'#ffae7250'],[1,'#ff9b5000']]);
    g.globalAlpha=clamp(k*fill*P.bevel);g.lineWidth=lip*1.09;g.stroke(logo)
   }
   const shift=progress*2-1;
   catchLight(18+shift*31,-97.65,102,.9);
   catchLight(-46+shift*24,109.5,97,.94);
   catchLight(-61,75,75,.39);
   catchLight(89,49+shift*30,40,.75);
   catchLight(80,-88+shift*15,39,.33);
   catchLight(-30,-4,45,.8);
   catchLight(9,-37,32,.48);
   catchLight(20,10,39,.63);catchLight(5,34,32,.31);
   function pin(x,y,rotation,size,k){
    g.save();g.translate(x,y);g.rotate(rotation);
    let b=k*P.glint*fill;
    glow(haze,0,0,63*size,26*size,.52*b);
    glow(hot,0,0,43*size,6*size,.68*b);
    glow(speck,0,0,28*size,1.8*size,.93*b);g.restore()
   }
   // Keep the diffuse halo, but contain the narrow top reflection inside the curved lip.
   const topX=9+shift*23;
   glow(haze,topX,-97.65,63*1.1,26*1.1,.52*P.glint*fill);
   g.save();g.clip(logo);
   glow(hot,topX,-97.65,43*1.1,6*1.1,.68*P.glint*fill);
   glow(speck,topX,-97.65,28*1.1,1.8*1.1,.93*P.glint*fill);
   g.restore();
   pin(-35+shift*20,109.5,0,1,.95);
   pin(-rx*.72,0,0,.44,.47);
   const side=edge.filter(([x,y])=>x>77&&y>20&&y<95);
   if(side.length){
    const idx=Math.round((.5+.28*shift)*(side.length-1));
    const [x,y]=side[idx],[x0,y0]=side[Math.max(0,idx-5)],[x1,y1]=side[Math.min(side.length-1,idx+5)];
    pin(x,y,Math.atan2(y1-y0,x1-x0),.49,.42)
   }
   pin(0,-ry*.74,PI/2,.31,.16);
   if(rim){
    glow(haze,0,0,272,272,rim*.44);
    for(let i=0;i<edge.length;i+=7){
     let [x,y]=edge[i];
     glow(haze,x,y,66,66,rim*.1);glow(hot,x,y,17,17,rim*.32)
    }
    g.globalAlpha=min(1,rim);g.lineWidth=2.3;g.strokeStyle='#ffebbb';g.stroke(logo)
   }
  }
  g.restore()
 }
 function draw(time,exit=P.intro+P.minOrbit){
  const t=min(1,time/P.intro),cycle=time<P.intro?t:((time-P.intro)/P.idle)%1;
  // Preserve the particle trajectory through the B outline, then ease the metal sweep.
  const elapsed=time-exit, formation=P.reveal*.5, metal=formation+P.metalExtra;
  const u=clamp((elapsed-formation)/metal);
  const outro=clamp((elapsed-P.reveal-P.metalExtra)/P.flash);
  const o=elapsed<=formation ? elapsed/P.reveal*.65 :
    .325+.325*u+min(.31,.65*P.metalExtra/P.reveal)*u*(1-u)+.35*outro;
  if(canvas.style)canvas.style.opacity=String(1-smooth(P.fadeStart,1,outro));
  let W=canvas.width,H=canvas.height,S=min(W,H)*P.scale/440;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);
  if(o>=1)return;
  if(time>0&&cursor<38940)prepare(min(38940,cursor+(cursor<1940?194:880)));
  g.save();g.translate(W/2,H/2);g.scale(S,S);
  let w=W/S,h=H/S;
  g.fillStyle=P.bg;g.fillRect(-w/2,-h/2,w,h);
  glow(haze,0,0,320,320,.036);g.globalCompositeOperation='lighter';
  g.save();g.translate(P.x,P.y);g.rotate(P.rotation*PI/180);const zoom=P.logo*(1+(P.starOn==="On"?0:P.zoom)*(1-smooth(0,P.form,o)));
  copper(t,o,cycle,exit,zoom);
  // Only the initial ignition changes size. During the handoff the fill
  // breaks into points that travel to their own location on the shared lip.
  let rise=smooth(0,P.rise,t),pulse=1+P.pulse*sin(T*cycle*P.beats)+P.pop*Math.exp(-((t-.35)**2)/.03)*(1-smooth(.6,.9,t));
  const dissolve=P.form*P.release,amount=smooth(dissolve,dissolve+P.shrink,o);
  const [silhouette,landing]=profile(o);
  const lit=P.starOn==='On'&&rise>0;
  if(lit&&amount<1){
   g.save();g.scale(rise*P.star*P.aspect,rise*P.star);
   let gain=1-amount;
   g.save();g.scale(P.range,P.range);
   glow(haze,0,0,111,111,.33*pulse*P.bloom*gain);glow(hot,0,0,54,54,.53*pulse*P.bloom*gain);g.restore();
   glow(hot,0,0,60,8,.64*P.flare*gain);glow(hot,0,0,8,60,.64*P.flare*gain);
   g.restore();
   g.save();g.scale(unit*rise,unit*rise);
   g.globalAlpha=P.core*(1-smooth(0,.82,amount));g.fillStyle=P.tint;g.fill(silhouette);
   g.restore()
  }
  g.save();g.scale(zoom,zoom);if(P.finish==='Metal')monogram(o);g.restore();
  if(lit&&inner.length&&o>dissolve&&o<dissolve+P.shrink+.15){
   g.save();g.scale(unit,unit);
   const fade=1-smooth(dissolve+P.shrink,dissolve+P.shrink+.15,o);
   const strength=fade*P.transfer;
   const mix=smooth(0,.6,amount);
   g.lineJoin='round';g.lineWidth=1.06;g.strokeStyle=P.tint;
   g.globalAlpha=clamp(strength*mix*.82);g.stroke(silhouette);
   for(let i=0;i<P.starDust;i++){
    let {q,r,v,p,z}=particles[i],target=landing[Math.floor(q*landing.length)];
    let pull=smooth(p*.42,.63+.35*z,amount);
    let radius=Math.sqrt(r)*(1-pull)+pull;
    const x=target[0]*radius,y=target[1]*radius;
    const power=strength*smooth(0,.36,amount)*(.18+.82*v);
    glow(hot,x,y,4.2,4.2,power*.19);
    glow(speck,x,y,.46+.75*z,.46+.75*z,power*.93)
   }
   g.restore()
  }
  g.restore();
  // Local copper bloom. Begin uncovering the game before the glow crests.
  if(outro>0){
   const spread=smooth(0,.86,outro), R=145+150*spread;
   const light=P.light*smooth(0,P.crest,outro)*(1-smooth(P.crest,1,outro));
   glow(haze,0,0,R,R,light);
   glow(hot,0,0,R*.63,R*.63,light*.42);
  }
  g.restore()
 }
 return draw
}
function start(parent=document.body){
 const el=document.createElement('canvas');
 el.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:2147483647;display:block';
 el.setAttribute('role','status');el.setAttribute('aria-label','Loading game');parent.appendChild(el);
 function resize(){
  let w=el.clientWidth||1,h=el.clientHeight||1,d=min(devicePixelRatio||1,1080/min(w,h),1800/max(w,h));
  const W=Math.round(w*d),H=Math.round(h*d);if(el.width!==W)el.width=W;if(el.height!==H)el.height=H
 }
 resize();let observe=typeof ResizeObserver==="function"?new ResizeObserver(resize):null;if(observe)observe.observe(parent);else window.addEventListener("resize",resize);
 let draw;try{draw=renderer(el)}catch(e){if(observe)observe.disconnect();else window.removeEventListener('resize',resize);el.remove();throw e}let exit=Infinity,id,resolve,done=new Promise(r=>resolve=r),begin=performance.now();
 function destroy(){if(!draw)return;cancelAnimationFrame(id);if(observe)observe.disconnect();else window.removeEventListener("resize",resize);el.remove();el.width=el.height=1;draw=null;resolve()}
 function frame(now){
  if(!draw)return;
  let t=max(0,(now-begin)/1000);
  if(t+1e-9>=exit+config.reveal+config.metalExtra+config.flash)return destroy();
  draw(t,exit);id=requestAnimationFrame(frame)
 }
 frame(begin);
 return {ready(){exit=min(exit,max(config.intro+config.minOrbit,(performance.now()-begin)/1000));return done},done,destroy}
}
root.BettyLoader={start,renderer,config:Object.freeze(config)}
})(globalThis);
