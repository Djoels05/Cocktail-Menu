/* ================= Indeling van de familiegraaf =================
   Alle lijnen liggen in een van de drie richtingen van een zeshoek (veelvouden van 60°).
   Stap 1: een ruwe indeling die lijnen zo weinig mogelijk laat kruisen en takken die weinig
   met elkaar te maken hebben ver uit elkaar legt.
   Stap 2: alle knopen op een driehoeksrooster leggen en schuiven tot de lijnen recht lopen.
   Vaste toevalsgenerator: elke keer hetzelfde resultaat.

   ontwar(aantal, lijnen, verhouding)
     lijnen:     [[i, j, gelijkenis], …]
     verhouding: hoogte / breedte van het tekenvlak
   geeft { places:[{x,y}, …], routes:[per lijn: null (weglaten) of tussenpunten] }.
   Voor de huidige kaart staat het resultaat klaar in indeling-data.js, zodat gasten niet
   hoeven te wachten. Verandert de cocktaillijst, dan rekent de telefoon het zelf uit. */
const hyp = (x, y)=> Math.sqrt(x*x + y*y);
function ruweIndeling(n, links, aspect){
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
        const dx = P[i].x-P[j].x, dy = P[i].y-P[j].y, d = hyp(dx,dy) || 1;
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
    const gap = 58 - hyp(p.x-r.x-t*dx, p.y-r.y-t*dy);
    return gap > 0 ? 3*gap*gap : 0;
  }
  function pair(i, j){
    const d = hyp(P[i].x-P[j].x, P[i].y-P[j].y), h = hops[i][j];
    let cost = 0;
    if(d < 95) cost += 2*(95-d)*(95-d);
    // Hoe verder verwant, hoe meer ruimte ertussen.
    const room = h < 2 ? 0 : h === 2 ? 115 : h === 3 ? 160 : 200;
    if(d < room) cost += 0.35*(room-d)*(room-d);
    return cost;
  }
  function stretch(e){
    const { a, b, len } = E[e];
    const d = hyp(P[a].x-P[b].x, P[a].y-P[b].y) - len;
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

function ontwar(n, links, aspect, tries = 1){
  if(n === 1) return { places:[{ x:0, y:0 }], routes:[] };
  const STEP = 92, H = Math.sqrt(3)/2;
  // Op een staand scherm draait het rooster een kwartslag: dan lopen lijnen verticaal.
  const tall = aspect > 1;
  const xy = ([q, r])=>{ const u = q + r/2, v = r*H; return tall ? { x:v*STEP, y:u*STEP } : { x:u*STEP, y:v*STEP }; };
  const cell = ({ x, y })=>{
    const u = (tall ? y : x)/STEP, v = (tall ? x : y)/STEP, r = Math.round(v/H);
    return [Math.round(u - r/2), r];
  };
  const rough = ruweIndeling(n, links, aspect);
  let best = null;
  for(let seed=1; seed<=tries; seed++){
    const found = opRooster(n, links, rough.map(cell), seed*7919, Math.max(aspect, 1/aspect));
    if(!best || found.score < best.score) best = found;
  }
  return {
    places: best.P.map(xy),
    routes: best.routes.map(r=> r && r.map(xy))
  };
}

function opRooster(n, links, start, seed, ratio){
  let state = seed;
  const rand = ()=> (state = (state*48271) % 2147483647) / 2147483647;
  const DIRS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  const adj = Array.from({ length:n }, ()=>[]);
  links.forEach(([a,b], e)=>{ adj[a].push(e); adj[b].push(e); });
  const other = (e, v)=> links[e][0]===v ? links[e][1] : links[e][0];
  const hops = Array.from({ length:n }, (_, from)=>{
    const d = new Array(n).fill(n); d[from] = 0;
    for(let q=[from], k=0; k<q.length; k++) adj[q[k]].forEach(e=>{
      const u = other(e, q[k]);
      if(d[u] > d[q[k]]+1){ d[u] = d[q[k]]+1; q.push(u); }
    });
    return d;
  });

  let P = start.map(c=>c.slice());
  const X = c => c[0] + c[1]/2, Y = c => c[1]*Math.sqrt(3)/2;
  const dist = (a, b)=>{ const q=a[0]-b[0], r=a[1]-b[1]; return (Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2; };
  const straight = (a, b)=> a[0]===b[0] || a[1]===b[1] || a[0]+a[1]===b[0]+b[1];

  const side = (a,b,c)=> (X(b)-X(a))*(Y(c)-Y(a)) - (Y(b)-Y(a))*(X(c)-X(a));
  function crosses(e, f){
    const a = links[e][0], b = links[e][1], c = links[f][0], d = links[f][1];
    if(a===c || a===d || b===c || b===d) return false;
    return side(P[a],P[b],P[c])*side(P[a],P[b],P[d]) < -1e-9 && side(P[c],P[d],P[a])*side(P[c],P[d],P[b]) < -1e-9;
  }
  // Loopt lijn e door of rakelings langs knoop v?
  function through(v, e){
    const a = links[e][0], b = links[e][1];
    if(v===a || v===b) return false;
    // Snel afvallen: knoop ligt ruim boven of onder de lijn.
    const r = P[v][1], ra = P[a][1], rb = P[b][1];
    if((r < ra && r < rb) || (r > ra && r > rb)) return false;
    const px=X(P[v]), py=Y(P[v]), ax=X(P[a]), ay=Y(P[a]), dx=X(P[b])-ax, dy=Y(P[b])-ay;
    let t = ((px-ax)*dx + (py-ay)*dy) / (dx*dx+dy*dy || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px-ax-t*dx, ey = py-ay-t*dy;
    return ex*ex + ey*ey < 0.36;
  }
  function shape(e){
    const [a,b,s] = links[e], d = dist(P[a], P[b]);
    // Een scheve lijn kost veel, een sterke band het meest.
    return (straight(P[a], P[b]) ? 0 : 500 + 900*s) + 40*(d-1)*(d-1);
  }
  // Houdt het geheel compact, in de vorm van het scherm (u langs de lange kant).
  const long = Math.sqrt(2.8*n*ratio)/2, short = long/ratio;
  function outside(v){
    const u = Math.max(0, Math.abs(X(P[v]))-long), w = Math.max(0, Math.abs(Y(P[v]))-short);
    return 45*(u*u + w*w);
  }
  function pair(i, j){
    const d = dist(P[i], P[j]);
    if(d === 0) return 100000;
    const h = hops[i][j];
    if(h < 2) return 0;
    return d === 1 ? (h === 2 ? 25 : 160) : d === 2 && h > 3 ? 30 : 0;
  }
  const CROSS = 900, THROUGH = 1500;
  function local(v){
    let cost = outside(v);
    for(let u=0;u<n;u++) if(u!==v) cost += pair(v,u);
    for(let e=0;e<links.length;e++) if(through(v,e)) cost += THROUGH;
    for(const e of adj[v]){
      cost += shape(e);
      for(let f=0;f<links.length;f++) if(crosses(e,f)) cost += CROSS;
      for(let u=0;u<n;u++) if(u!==v && through(u,e)) cost += THROUGH;
    }
    return cost;
  }
  function total(){
    let cost = 0;
    for(let i=0;i<n;i++){
      cost += outside(i);
      for(let j=i+1;j<n;j++) cost += pair(i,j);
      for(let e=0;e<links.length;e++) if(through(i,e)) cost += THROUGH;
    }
    for(let e=0;e<links.length;e++){
      cost += shape(e);
      for(let f=e+1;f<links.length;f++) if(crosses(e,f)) cost += CROSS;
    }
    return cost;
  }

  // Takken die maar aan één lijn hangen, kunnen als geheel draaien of schuiven.
  const branches = [];
  links.forEach(([a,b], cut)=>{
    const seen = new Set([b]);
    for(const v of seen) adj[v].forEach(e=>{ if(e!==cut) seen.add(other(e, v)); });
    if(seen.has(a)) return;
    if(seen.size*2 <= n) branches.push({ hinge:a, nodes:[...seen] });
    else branches.push({ hinge:b, nodes:P.map((_,i)=>i).filter(i=>!seen.has(i)) });
  });

  const steps = 1400*n;
  let score = total(), best = score, bestP = P.map(c=>c.slice());
  for(let it=0; it<steps; it++){
    const cool = 1 - it/steps, heat = 1 + 500*cool*cool*cool;
    const accept = delta => delta < 0 || rand() < Math.exp(-delta/heat);
    if(branches.length && rand() < 0.04){
      const { hinge, nodes } = branches[Math.floor(rand()*branches.length)];
      const old = nodes.map(i=>P[i]), [hq, hr] = P[hinge];
      if(rand() < 0.5){
        const turns = 1 + Math.floor(rand()*5);
        nodes.forEach(i=>{
          let q = P[i][0]-hq, r = P[i][1]-hr;
          for(let k=0;k<turns;k++) [q, r] = [-r, q+r];
          P[i] = [hq+q, hr+r];
        });
      } else {
        const [dq, dr] = DIRS[Math.floor(rand()*6)];
        nodes.forEach(i=> P[i] = [P[i][0]+dq, P[i][1]+dr]);
      }
      const next = total();
      if(accept(next - score)) score = next;
      else nodes.forEach((i, k)=> P[i] = old[k]);
    } else {
      const v = Math.floor(rand()*n), old = P[v], before = local(v);
      const [dq, dr] = DIRS[Math.floor(rand()*6)];
      if(rand() < 0.45 && adj[v].length){
        // Recht naast een buur gaan liggen.
        const u = P[other(adj[v][Math.floor(rand()*adj[v].length)], v)], k = rand() < 0.75 ? 1 : 2;
        P[v] = [u[0]+k*dq, u[1]+k*dr];
      } else {
        const k = 1 + Math.floor(rand()*(1 + 2*cool));
        P[v] = [old[0]+k*dq, old[1]+k*dr];
      }
      const delta = local(v) - before;
      if(accept(delta)) score += delta; else P[v] = old;
    }
    if(score < best){ best = score; bestP = P.map(c=>c.slice()); }
  }
  P = bestP;

  // Wat nu nog scheef ligt of door iets heen loopt, laten we weg zolang alles verbonden blijft.
  const routes = links.map(()=>[]);
  const connected = ()=>{
    const seen = new Set([0]);
    for(const v of seen) adj[v].forEach(e=>{ if(routes[e]) seen.add(other(e, v)); });
    return seen.size === n;
  };
  const faults = e =>{
    const [a,b] = links[e];
    let bad = straight(P[a], P[b]) ? 0 : 10;
    for(let v=0;v<n;v++) if(through(v,e)) bad += 5;
    for(let f=0;f<links.length;f++) if(routes[f] && crosses(e,f)) bad += 1;
    return bad;
  };
  links.map((_, e)=>e)
    .sort((e,f)=> faults(f)-faults(e) || links[e][2]-links[f][2])
    .forEach(e=>{
      if(!faults(e)) return;
      routes[e] = null;
      if(connected()) return;
      // Onmisbare lijn: dan met een knik, in twee rechte stukken.
      const [a,b] = links[e];
      routes[e] = straight(P[a], P[b]) ? [] : [ elbow(P[a], P[b]) ];
    });
  function elbow(a, b){
    const q = b[0]-a[0], r = b[1]-a[1];
    if(q*r >= 0) return [a[0]+q, a[1]];
    return Math.abs(q) > Math.abs(r) ? [a[0]-r, b[1]] : [b[0], a[1]-q];
  }
  return { P, routes, score: best };
}
