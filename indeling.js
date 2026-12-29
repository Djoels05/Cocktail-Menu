/* ================= Indeling van de familiegraaf =================
   Zoekt posities waarbij lijnen elkaar zo weinig mogelijk kruisen en takken die weinig
   met elkaar te maken hebben ver uit elkaar liggen. Eerst een ruwe indeling volgens de
   afstand in de graaf, daarna veel kleine verschuivingen die alleen behouden blijven als
   het beeld er (meestal) rustiger van wordt. Vaste toevalsgenerator: elke keer hetzelfde.

   ontwar(aantal, lijnen, verhouding)
     lijnen:     [[i, j, gelijkenis], …]
     verhouding: hoogte / breedte van het tekenvlak
   geeft [{x, y}, …] terug. */
function ontwar(n, links, aspect){
  if(n === 1) return [{ x:0, y:0 }];
  let state = 7;
  const rand = ()=> (state = (state*48271) % 2147483647) / 2147483647;

  const adj = Array.from({ length:n }, ()=>[]);
  const E = links.map(([a,b,s], e)=>{
    adj[a].push(e); adj[b].push(e);
    return { a, b, len: 85 + 55*(1-s) };
  });
  const other = (e, v)=> E[e].a===v ? E[e].b : E[e].a;

  // Afstand in aantal stappen tussen elk paar.
  const hops = Array.from({ length:n }, (_, start)=>{
    const d = new Array(n).fill(n); d[start] = 0;
    for(let q=[start], k=0; k<q.length; k++){
      adj[q[k]].forEach(e=>{
        const u = other(e, q[k]);
        if(d[u] > d[q[k]]+1){ d[u] = d[q[k]]+1; q.push(u); }
      });
    }
    return d;
  });

  // Gewenste omtrek: een rechthoek in de vorm van het scherm.
  const halfW = 62*Math.sqrt(n/aspect), halfH = 62*Math.sqrt(n*aspect);

  const P = Array.from({ length:n }, (_, i)=>({
    x: (rand()-0.5)*2*halfW, y: (rand()-0.5)*2*halfH
  }));
  for(let it=0; it<200; it++){
    for(let i=0;i<n;i++){
      let x=0, y=0, sum=0;
      for(let j=0;j<n;j++){
        if(i===j) continue;
        const want = 90*hops[i][j], w = 1/(want*want);
        const dx = P[i].x-P[j].x, dy = P[i].y-P[j].y, d = Math.hypot(dx,dy) || 1;
        x += w*(P[j].x + dx/d*want); y += w*(P[j].y + dy/d*want); sum += w;
      }
      P[i] = { x:x/sum, y:y/sum };
    }
  }

  /* ---------- Strafpunten ---------- */
  const side = (a,b,c)=> (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
  function crosses(e, f){
    const A=E[e], B=E[f];
    if(A.a===B.a || A.a===B.b || A.b===B.a || A.b===B.b) return false;
    const p=P[A.a], q=P[A.b], r=P[B.a], s=P[B.b];
    return side(p,q,r)*side(p,q,s) < 0 && side(r,s,p)*side(r,s,q) < 0;
  }
  // Knoop vlak bij een lijn waar hij niet aan hangt.
  function near(v, e){
    const { a, b } = E[e];
    if(v===a || v===b) return 0;
    const p=P[v], r=P[a], s=P[b], dx=s.x-r.x, dy=s.y-r.y;
    const t = Math.max(0, Math.min(1, ((p.x-r.x)*dx + (p.y-r.y)*dy) / (dx*dx+dy*dy || 1)));
    const gap = 58 - Math.hypot(p.x-r.x-t*dx, p.y-r.y-t*dy);
    return gap > 0 ? 3*gap*gap : 0;
  }
  function pair(i, j){
    const d = Math.hypot(P[i].x-P[j].x, P[i].y-P[j].y), h = hops[i][j];
    let cost = 0;
    if(d < 95) cost += 2*(95-d)*(95-d);
    // Hoe verder verwant, hoe meer ruimte ertussen.
    const room = h < 2 ? 0 : h === 2 ? 115 : h === 3 ? 160 : 200;
    if(d < room) cost += 0.35*(room-d)*(room-d);
    return cost;
  }
  function stretch(e){
    const { a, b, len } = E[e];
    const d = Math.hypot(P[a].x-P[b].x, P[a].y-P[b].y) - len;
    return 0.35*d*d;
  }
  function outside(v){
    const x = Math.max(0, Math.abs(P[v].x)-halfW), y = Math.max(0, Math.abs(P[v].y)-halfH);
    return 0.6*(x*x + y*y);
  }
  const CROSS = 4000;

  // Alle strafpunten waarin knoop v meespeelt.
  function local(v){
    let cost = outside(v);
    for(let u=0;u<n;u++) if(u!==v) cost += pair(v,u);
    for(let e=0;e<E.length;e++) cost += near(v,e);
    for(const e of adj[v]){
      cost += stretch(e);
      for(let f=0;f<E.length;f++) if(crosses(e,f)) cost += CROSS;
      for(let u=0;u<n;u++) if(u!==v) cost += near(u,e);
    }
    return cost;
  }

  /* ---------- Verschuiven ---------- */
  const steps = 1200*n;
  let best = null, bestScore = Infinity, score = 0;
  for(let it=0; it<steps; it++){
    const cool = 1 - it/steps;
    const v = Math.floor(rand()*n), old = P[v], before = local(v);
    // Af en toe een grote sprong tot naast een buur, om uit een knoop te raken.
    if(rand() < 0.08 && adj[v].length){
      const u = P[other(adj[v][Math.floor(rand()*adj[v].length)], v)], a = rand()*2*Math.PI;
      P[v] = { x:u.x + 110*Math.cos(a), y:u.y + 110*Math.sin(a) };
    } else {
      const reach = 6 + 160*cool*cool;
      P[v] = { x:old.x + (rand()-0.5)*2*reach, y:old.y + (rand()-0.5)*2*reach };
    }
    const delta = local(v) - before;
    if(delta < 0 || rand() < Math.exp(-delta / (1 + 1500*cool*cool*cool))) score += delta;
    else P[v] = old;
    if(score < bestScore){ bestScore = score; best = P.slice(); }
  }
  return best || P;
}
