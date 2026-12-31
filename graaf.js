/* ================= Cocktailweb =================
   Graaf van alle cocktails. Gebruikt de gegevens en functies uit index.html
   (cocktails, glassIconSVG, formatAmount, bestelCocktail, FLAVORS, MOMENTS, CATS).
   Geen externe bibliotheken. */
(function(){
  const NS = 'http://www.w3.org/2000/svg';
  const R = 24, HUB_R = 40;

  const box = document.getElementById('graafBox');
  const svg = document.getElementById('graafSvg');
  const info = document.getElementById('graafInfo');
  const note = document.getElementById('graafNote');

  const world = make('g'), edgeLayer = make('g'), nodeLayer = make('g');
  world.append(edgeLayer, nodeLayer);
  svg.appendChild(world);

  let mode = 'familie';
  let nodes = [], edges = [];
  let selected = null;              // id van de aangetikte cocktail
  const picked = new Set();         // aangezette filterbollen
  let baseNote = '';
  let alpha = 0, frame = null;
  let cam = { x:0, y:0, k:1 }, autoFit = true;
  let openGroup = null, openValue = null;   // boom
  const saved = new Map();          // posities onthouden tussen weergaven
  let family = null;                // verwantschap, één keer berekend
  const layouts = {};               // familie-indeling per schermvorm
  const fixedLayout = ()=> mode==='familie' || mode==='boom';

  function make(tag, attrs){
    const el = document.createElementNS(NS, tag);
    for(const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  /* ---------- Verwantschap tussen cocktails ---------- */

  // Verschillende schrijfwijzen van hetzelfde ingrediënt samenvoegen.
  function canon(name){
    const s = name.toLowerCase().trim();
    if(/triple sec|cointreau|grand marnier|curaçao/.test(s)) return 'sinaasappellikeur';
    if(/\bgin\b/.test(s)) return 'gin';
    if(/donkere rum|blackstrap/.test(s)) return 'donkere rum';
    if(/(witte|lichte) rum/.test(s)) return 'lichte rum';
    if(/bourbon|\brye\b|whisk/.test(s)) return 'whiskey';
    if(/tequila/.test(s)) return 'tequila';
    if(/maraschino/.test(s)) return 'maraschino';
    if(/suiker/.test(s)) return 'suiker';
    if(/soda|spuitwater/.test(s)) return 'spuitwater';
    return s;
  }
  // Ingrediënten die weinig over het karakter zeggen tellen nauwelijks mee.
  const WEIGHT = { 'suiker':0.3, 'eiwit':0.25, 'spuitwater':0.2, 'water':0.1, 'saline':0.1, 'wijwater':0.1,
                   'limoensap':0.55, 'citroensap':0.55 };

  // Alcoholvrije cocktails vormen een eigen graaf: ze krijgen geen lijnen naar de rest.
  const isMocktail = c => (c.moments||[]).includes('Alcoholvrij');
  const apart = (i, j)=> isMocktail(cocktails[i]) !== isMocktail(cocktails[j]);
  let mockTitle = null;             // opschrift boven de alcoholvrije graaf

  function buildFamily(){
    const seen = {};
    const sets = cocktails.map(c=>{
      const m = new Map();
      c.specs.forEach(s=> m.set(canon(s.i), s.i));
      m.forEach((_, k)=> seen[k] = (seen[k]||0) + 1);
      return m;
    });
    // Zeldzame ingrediënten (Chartreuse, koffielikeur…) verbinden sterker dan alledaagse.
    const vectors = sets.map((set, i)=>{
      const v = new Map();
      set.forEach((_, k)=> v.set(k, (WEIGHT[k] ?? 1) * Math.log(1 + cocktails.length / seen[k])));
      if(set.has('limoensap') || set.has('citroensap')) v.set('~citrus', 0.8);
      (cocktails[i].flavors||[]).forEach(f=> v.set('~'+f, 0.45));
      return v;
    });
    const norm = vectors.map(v=> Math.hypot(...v.values()));
    const sim = cocktails.map(()=> new Array(cocktails.length).fill(0));
    for(let i=0;i<cocktails.length;i++){
      for(let j=i+1;j<cocktails.length;j++){
        let dot = 0;
        vectors[i].forEach((w, k)=> dot += w * (vectors[j].get(k)||0));
        sim[i][j] = sim[j][i] = dot / (norm[i]*norm[j]);
      }
    }
    const shared = (i, j)=> [...sets[i].keys()].filter(k=>sets[j].has(k));
    const best = i => cocktails.map((_, j)=>j)
      .filter(j=> j!==i && !apart(i,j) && shared(i,j).length)
      .sort((a,b)=> sim[i][b]-sim[i][a]);

    // Elke cocktail krijgt lijnen naar zijn twee naaste verwanten, plus alle zeer sterke paren.
    const pairs = new Map();
    const add = (i, j)=> pairs.set(Math.min(i,j)+'-'+Math.max(i,j), [i, j, sim[i][j]]);
    cocktails.forEach((_, i)=>{
      best(i).slice(0, 2).forEach(j=> add(i, j));
      best(i).filter(j=> sim[i][j] > 0.7).forEach(j=> add(i, j));
    });

    // Losse eilandjes via hun sterkste band aan de rest hangen.
    for(;;){
      const root = cocktails.map((_, i)=>i);
      const find = i => root[i]===i ? i : (root[i] = find(root[i]));
      pairs.forEach(([i,j])=> root[find(i)] = find(j));
      let top = null;
      for(let i=0;i<cocktails.length;i++) for(let j=i+1;j<cocktails.length;j++){
        if(!apart(i,j) && find(i)!==find(j) && (!top || sim[i][j]>top[2])) top = [i, j, sim[i][j]];
      }
      if(!top) break;
      add(top[0], top[1]);
    }

    return {
      pairs: [...pairs.values()],
      shared: (i, j)=> shared(i,j).map(k=> sets[i].get(k)),
      related: i => best(i).slice(0, 4)
    };
  }

  window.canonIngredient = canon;   // ook gebruikt door spel.js

  /* ---------- De filters als groepen ---------- */
  const GROUPS = {
    drank:     { label:'Type Drank', values:()=>CATS.slice(1),    has:c=>c.categories },
    smaak:     { label:'Smaak',      values:()=>FLAVORS.slice(1), has:c=>c.flavors||[] },
    categorie: { label:'Categorie',  values:()=>MOMENTS.slice(1), has:c=>c.moments||[] }
  };

  /* ---------- Knopen en lijnen per weergave ---------- */
  function cocktailNode(c, i){
    const id = 'c'+i;
    const p = saved.get(id) || seed(i);
    return { id, type:'cocktail', i, label:c.name, r:R, x:p.x, y:p.y, vx:0, vy:0 };
  }
  // Vaste beginposities (spiraal), zodat de graaf er elke keer hetzelfde uitziet.
  function seed(i){
    const a = i * 2.39996, d = 28 * Math.sqrt(i+1);
    return { x: d*Math.cos(a), y: d*Math.sin(a) };
  }

  // Het uitrekenen duurt even, dus bewaren we het resultaat tot de cocktaillijst verandert.
  function remembered(n, links, aspect){
    // Korte vingerafdruk van de lijnen: verandert die, dan klopt een bewaarde indeling niet meer.
    const text = JSON.stringify([n, aspect, links.map(([i,j,s])=>[i, j, +s.toFixed(3)])]);
    let h = 0;
    for(let i=0;i<text.length;i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
    const stamp = n + '-' + aspect + '-' + (h>>>0).toString(36);
    if(window.INDELING && INDELING[stamp]) return INDELING[stamp];
    const key = 'hbar-zeshoek-' + (aspect > 1 ? 'hoog-' : 'breed-') + n;
    try{
      const old = JSON.parse(localStorage.getItem(key));
      if(old && old.stamp === stamp) return old.layout;
    }catch(e){}
    const layout = ontwar(n, links, aspect);
    try{ localStorage.setItem(key, JSON.stringify({ stamp, layout })); }catch(e){}
    return layout;
  }

  // Vaste plaatsen voor de familiegraaf; de alcoholvrije komt er als geheel onder.
  function familyPlaces(){
    const tall = box.clientHeight > box.clientWidth;
    const key = tall ? 'hoog' : 'breed';
    if(layouts[key]) return layouts[key];
    const places = [], lines = [];
    let floor = null;
    [false, true].forEach(mock=>{
      const ids = cocktails.map((_, i)=>i).filter(i=>isMocktail(cocktails[i])===mock);
      if(!ids.length) return;
      const pairs = family.pairs.filter(([i])=> ids.includes(i));
      const links = pairs.map(([i,j,s])=>[ids.indexOf(i), ids.indexOf(j), s]);
      const found = remembered(ids.length, links, tall ? 1.6 : 0.65);
      const shift = floor===null ? 0 : floor + 150 - Math.min(...found.places.map(p=>p.y));
      found.places.forEach((p, n)=> places[ids[n]] = { x:p.x, y:p.y+shift });
      found.routes.forEach((route, e)=>{
        if(route) lines.push({ pair:pairs[e], bends:route.map(p=>({ x:p.x, y:p.y+shift })) });
      });
      floor = Math.max(...ids.map(i=>places[i].y));
    });
    return layouts[key] = { places, lines };
  }

  function buildWeb(){
    nodes = []; edges = [];
    if(mode === 'familie'){
      const { places, lines } = familyPlaces();
      nodes = cocktails.map((c, i)=> Object.assign(cocktailNode(c, i),
        { mock:isMocktail(c), tx:places[i].x, ty:places[i].y }));
      edges = lines.map(({ pair:[i,j,s], bends })=>({ a:nodes[i], b:nodes[j], bends, w: 1.2 + 3.5*s }));
      note.textContent = 'Hoe dikker de lijn, hoe meer twee cocktails op elkaar lijken. Tik op een glas.';
      return;
    }
    const group = GROUPS[mode];
    const used = group.values().filter(v=>cocktails.some(c=>group.has(c).includes(v)));
    const tall = Math.min(1.7, Math.max(0.65, Math.sqrt(box.clientHeight / box.clientWidth)));
    const radius = used.length > 8 ? 360 : 300;
    const hubs = used.map((v, n)=>{
      const a = n/used.length*2*Math.PI - Math.PI/2;
      return { id:'h'+mode+v, type:'hub', value:v, label:v, r:HUB_R, fixed:true,
               x:radius/tall*Math.cos(a), y:radius*tall*Math.sin(a), vx:0, vy:0 };
    });
    let skipped = 0;
    cocktails.forEach((c, i)=>{
      const mine = hubs.filter(h=>group.has(c).includes(h.value));
      if(!mine.length){ skipped++; return; }
      const node = cocktailNode(c, i);
      nodes.push(node);
      mine.forEach(h=> edges.push({ a:node, b:h, len:40, k:0.09/mine.length, w:1 }));
    });
    nodes.push(...hubs);
    note.textContent = `Cocktails hangen tussen de bollen van ${group.label.toLowerCase()} waar ze bij horen.`
      + (skipped ? ` ${skipped} zonder ${group.label.toLowerCase()} ${skipped===1?'staat':'staan'} er niet bij.` : '');
  }

  function buildTree(){
    nodes = []; edges = [];
    const node = (id, type, x, y, extra)=>{
      const old = saved.get('t'+id);
      const n = Object.assign({ id, type, tx:x, ty:y, x:old?old.x:x-40, y:old?old.y:y, vx:0, vy:0 }, extra);
      nodes.push(n);
      return n;
    };
    const link = (a, b, w)=> edges.push({ a, b, w, curve:true });
    const root = node('root', 'root', 0, 0, { r:28, label:'ħ' });
    const keys = Object.keys(GROUPS);
    keys.forEach((key, gi)=>{
      const group = GROUPS[key];
      const g = node('g'+key, 'branch', 125, (gi-1)*130, { r:30, label:group.label, key, open: key===openGroup });
      link(root, g, 3);
      if(key !== openGroup) return;
      const values = group.values().filter(v=>cocktails.some(c=>group.has(c).includes(v)));
      values.forEach((v, vi)=>{
        const count = cocktails.filter(c=>group.has(c).includes(v)).length;
        const vn = node('v'+key+v, 'value', 285, g.ty + (vi-(values.length-1)/2)*48,
                        { r:30, label:`${v} (${count})`, value:v, open: v===openValue });
        link(g, vn, 2);
        if(v !== openValue) return;
        const list = cocktails.map((c,i)=>[c,i]).filter(([c])=>group.has(c).includes(v));
        list.forEach(([c,i], ci)=>{
          const leaf = node('c'+i, 'cocktail', 420, vn.ty + (ci-(list.length-1)/2)*54, { r:R, i, label:c.name, leaf:true });
          link(vn, leaf, 1);
        });
      });
    });
    note.textContent = openValue ? 'Sleep om door de takken te bladeren. Tik op een glas.'
      : openGroup ? 'Kies een tak om de cocktails te zien.' : 'Tik op een tak om de boom te laten groeien.';
  }

  /* ---------- Tekenen ---------- */
  function draw(){
    baseNote = note.textContent;
    edgeLayer.textContent = ''; nodeLayer.textContent = '';
    edges.forEach(e=>{
      e.el = make(e.curve || e.bends?.length ? 'path' : 'line', { class:'g-edge', 'stroke-width':e.w });
      edgeLayer.appendChild(e.el);
    });
    nodes.forEach(n=>{
      const g = make('g', { class:'g-node g-'+n.type + (n.open?' open':''), tabindex:0, role:'button', 'aria-label':n.label });
      if(n.type === 'cocktail'){
        const c = cocktails[n.i];
        // Rand in de kleur van het label op het kaartje.
        if(c.favorite) g.classList.add('g-fav');
        if(c.original) g.classList.add('g-orig');
        g.appendChild(make('circle', { r:R }));
        const icon = make('g', { transform:'translate(-18,-18)' });
        icon.innerHTML = glassIconSVG(c.glass, c.color||'#cccccc', c.foam, c.float, c.crema);
        g.appendChild(icon);
        const t = make('text', n.leaf ? { x:R+9, y:4, class:'side' } : { y:R+13 });
        t.textContent = n.label;
        g.appendChild(t);
      } else if(n.type === 'hub' || n.type === 'root'){
        g.appendChild(make('circle', { r:n.r }));
        const t = make('text', { y:n.type==='root'?9:4 });
        t.textContent = n.label;
        if(n.label.length > 11) t.style.fontSize = '10px';
        g.appendChild(t);
      } else {
        const w = Math.max(78, n.label.length*7.4 + 18);
        g.appendChild(make('rect', { x:-w/2, y:-17, width:w, height:34, rx:17 }));
        const t = make('text', { y:4 });
        t.textContent = n.label;
        g.appendChild(t);
      }
      n.el = g;
      g.__node = n;
      nodeLayer.appendChild(g);
    });
    mockTitle = null;
    if(nodes.some(n=>n.mock)){
      mockTitle = make('text', { class:'g-title' });
      mockTitle.textContent = 'Alcoholvrij';
      nodeLayer.appendChild(mockTitle);
    }
    highlight();
    place();
  }

  function place(){
    edges.forEach(e=>{
      const { a, b } = e;
      if(e.curve){
        const mx = (a.x+b.x)/2;
        e.el.setAttribute('d', `M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`);
      } else if(e.bends?.length){
        e.el.setAttribute('d', 'M' + [a, ...e.bends, b].map(p=>p.x+','+p.y).join(' L'));
      } else {
        e.el.setAttribute('x1', a.x); e.el.setAttribute('y1', a.y);
        e.el.setAttribute('x2', b.x); e.el.setAttribute('y2', b.y);
      }
    });
    nodes.forEach(n=>{
      n.el.setAttribute('transform', `translate(${n.x},${n.y})`);
      saved.set((mode==='boom'?'t':'')+n.id, { x:n.x, y:n.y });
    });
    if(mockTitle){
      const mocks = nodes.filter(n=>n.mock);
      mockTitle.setAttribute('x', mocks.reduce((sum,n)=>sum+n.x, 0) / mocks.length);
      mockTitle.setAttribute('y', Math.min(...mocks.map(n=>n.y)) - R - 20);
    }
  }

  /* ---------- Krachtsimulatie ---------- */
  function step(){
    if(fixedLayout()){
      nodes.forEach(n=>{ if(n !== drag.node){ n.x += (n.tx-n.x)*0.22; n.y += (n.ty-n.y)*0.22; } });
    } else {
      // Op een smal scherm trekt de zwaartekracht vooral horizontaal, zodat de graaf hoog wordt.
      const aspect = Math.min(1.8, Math.max(0.55, box.clientWidth / box.clientHeight));
      for(let i=0;i<nodes.length;i++){
        const a = nodes[i];
        for(let j=i+1;j<nodes.length;j++){
          const b = nodes[j];
          let dx = b.x-a.x, dy = b.y-a.y, d = Math.hypot(dx, dy) || 0.1;
          let f = 1500/(d*d) * alpha;
          const min = a.r + b.r + 14;
          if(d < min) f += (min-d) * 0.08;
          f = Math.min(f, 12);
          dx /= d; dy /= d;
          a.vx -= dx*f; a.vy -= dy*f; b.vx += dx*f; b.vy += dy*f;
        }
        const g = 0.002;
        a.vx -= a.x * g / aspect * alpha;
        a.vy -= a.y * g * aspect * alpha;
      }
      edges.forEach(e=>{
        const dx = e.b.x-e.a.x, dy = e.b.y-e.a.y, d = Math.hypot(dx, dy) || 0.1;
        const f = (d-e.len)/d * e.k * alpha;
        e.a.vx += dx*f; e.a.vy += dy*f; e.b.vx -= dx*f; e.b.vy -= dy*f;
      });
      nodes.forEach(n=>{
        n.vx *= 0.65; n.vy *= 0.65;
        if(n !== drag.node && !n.fixed){ n.x += n.vx; n.y += n.vy; }
      });
    }
    alpha *= 0.985;
  }

  function tick(){
    step();
    place();
    if(autoFit) fit(0.15);
    frame = (alpha > 0.02 || drag.node) ? requestAnimationFrame(tick) : null;
  }
  function wake(a){
    alpha = Math.max(alpha, a);
    if(!frame) frame = requestAnimationFrame(tick);
  }

  /* ---------- Camera ---------- */
  function applyCam(){
    world.setAttribute('transform', `translate(${cam.x},${cam.y}) scale(${cam.k})`);
    svg.classList.toggle('far', cam.k < 0.75);
    svg.style.setProperty('--lab', Math.min(24, Math.max(10, 11/cam.k)) + 'px');
  }
  // ease = 1 springt meteen, kleiner schuift er vloeiend naartoe.
  function fit(ease){
    const W = box.clientWidth, H = box.clientHeight;
    if(!W || !nodes.length) return;
    let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity, k, cy;
    nodes.forEach(n=>{
      const x = mode==='boom' ? n.tx : n.x, y = mode==='boom' ? n.ty : n.y;
      x0 = Math.min(x0, x-n.r); x1 = Math.max(x1, x+n.r + (n.leaf?150:0));
      y0 = Math.min(y0, y-n.r); y1 = Math.max(y1, y+n.r+14);
    });
    if(mode === 'boom'){
      // Vooral de breedte passend maken; in een lange tak sleep je verder.
      k = Math.min(1.15, (W-16)/(x1-x0), Math.max(0.75, (H-16)/(y1-y0)));
      const focus = nodes.find(n=>n.type==='value' && n.open);
      cy = (focus && (y1-y0)*k > H) ? focus.ty : (y0+y1)/2;
    } else {
      k = Math.min(1.3, (W-24)/(x1-x0), (H-24)/(y1-y0));
      cy = (y0+y1)/2;
    }
    const tx = W/2 - (x0+x1)/2*k, ty = H/2 - cy*k;
    cam.k += (k-cam.k)*ease; cam.x += (tx-cam.x)*ease; cam.y += (ty-cam.y)*ease;
    applyCam();
  }
  function zoomAt(px, py, factor){
    const k = Math.min(2.5, Math.max(0.2, cam.k*factor));
    cam.x = px - (px-cam.x)*k/cam.k;
    cam.y = py - (py-cam.y)*k/cam.k;
    cam.k = k;
    autoFit = false;
    applyCam();
  }
  // Schuift de gekozen cocktail en zijn buren in de ruimte boven de infokaart.
  function focusOn(n){
    autoFit = false;
    const around = [n];
    edges.forEach(e=>{
      if(e.a===n) around.push(e.b);
      if(e.b===n) around.push(e.a);
    });
    const xs = around.map(m=>m.x), ys = around.map(m=>m.y);
    const x0 = Math.min(...xs)-55, x1 = Math.max(...xs)+55, y0 = Math.min(...ys)-35, y1 = Math.max(...ys)+45;
    const W = box.clientWidth, H = box.clientHeight - info.offsetHeight - 12;
    const k = Math.max(0.55, Math.min(1.1, (W-50)/(x1-x0), H/(y1-y0)));
    // Past niet alles, dan staat de gekozen cocktail zelf in het midden.
    const cx = (x1-x0)*k > W ? n.x : (x0+x1)/2, cy = (y1-y0)*k > H ? n.y : (y0+y1)/2;
    glide({ k, x: W/2 - cx*k, y: H/2 + 4 - cy*k });
  }
  let gliding = null;
  function glide(to){
    cancelAnimationFrame(gliding);
    const from = { ...cam }, t0 = performance.now();
    (function move(t){
      const u = Math.min(1, Math.max(0, (t-t0)/350)), e = 1 - Math.pow(1-u, 3);
      for(const key in to) cam[key] = from[key] + (to[key]-from[key])*e;
      applyCam();
      if(u < 1) gliding = requestAnimationFrame(move);
    })(t0);
  }

  /* ---------- Selectie en infokaart ---------- */
  // Zelfde logica als de filters in het menu: bij Categorie volstaat één van de
  // aangezette bollen, bij Type Drank en Smaak moet een cocktail ze allemaal hebben.
  function matches(){
    const group = GROUPS[mode];
    const values = nodes.filter(n=>picked.has(n.id)).map(n=>n.value);
    const test = mode==='categorie' ? 'some' : 'every';
    return nodes.filter(n=> n.type==='cocktail' && values[test](v=>group.has(cocktails[n.i]).includes(v)));
  }

  function highlight(){
    const on = new Set();
    let lit = () => false;            // welke lijnen oplichten
    if(selected){
      on.add(selected);
      edges.forEach(e=>{
        if(e.a.id===selected) on.add(e.b.id);
        if(e.b.id===selected) on.add(e.a.id);
      });
      lit = e => e.a.id===selected || e.b.id===selected;
    } else if(picked.size){
      picked.forEach(id=>on.add(id));
      matches().forEach(n=>on.add(n.id));
      lit = e => picked.has(e.b.id) && on.has(e.a.id);
    }
    const dim = mode!=='boom' && (picked.size>0 || nodes.some(n=>n.id===selected));
    svg.classList.toggle('dimming', dim);
    nodes.forEach(n=>{
      n.el.classList.toggle('on', on.has(n.id));
      n.el.classList.toggle('sel', n.id===selected || picked.has(n.id));
      if(n.type==='hub') n.el.setAttribute('aria-pressed', picked.has(n.id));
    });
    edges.forEach(e=> e.el.classList.toggle('on', lit(e)));

    if(picked.size){
      const names = nodes.filter(n=>picked.has(n.id)).map(n=>n.value);
      const count = matches().length;
      note.textContent = names.join(mode==='categorie' ? ' of ' : ' + ') + ': '
        + (count ? `${count} ${count===1?'cocktail':'cocktails'}` : 'geen cocktails')
        + '. Tik naast de bollen om alles uit te zetten.';
    } else {
      note.textContent = baseNote;
    }
  }

  function select(id){
    selected = id;
    highlight();
    const n = nodes.find(n=>n.id===id);
    if(!n){ info.hidden = true; return; }
    showInfo(n.i);
    if(mode !== 'boom') focusOn(n);
  }

  function showInfo(i){
    const c = cocktails[i];
    const related = family.related(i).map(j=>{
      const both = family.shared(i, j).join(', ');
      return `<button type="button" class="g-rel" data-i="${j}"><b>${escapeHtml(cocktails[j].name)}</b><span>${escapeHtml(both)}</span></button>`;
    }).join('');
    info.innerHTML = `
      <button type="button" class="g-close" aria-label="Sluiten">×</button>
      <div class="g-head">
        <div class="glass-icon">${glassIconSVG(c.glass, c.color||'#cccccc', c.foam, c.float, c.crema)}</div>
        <h3>${escapeHtml(c.name)}</h3>
        <button type="button" class="g-order" aria-label="Bestel ${escapeAttr(c.name)}" title="Bestel">+</button>
      </div>
      <p>${escapeHtml(c.desc)}</p>
      <div class="g-ings">${c.specs.map(s=>`${escapeHtml(formatAmount(s.a))} ${escapeHtml(s.i)}`.trim()).join(' · ')}</div>
      ${related ? `<div class="g-sub">Familie van</div><div class="g-rels">${related}</div>` : ''}`;
    info.hidden = false;
    info.scrollTop = 0;
    info.querySelector('.g-close').onclick = ()=> select(null);
    info.querySelector('.g-order').onclick = e => bestelCocktail(c.name, e.currentTarget);
    info.querySelectorAll('.g-rel').forEach(b=> b.onclick = ()=>{
      const j = +b.dataset.i;
      const n = nodes.find(n=>n.id==='c'+j);
      if(n){ select(n.id); }
      else { selected = null; highlight(); showInfo(j); }
    });
  }

  function tap(n){
    if(!n){
      // Eerst het kaartje sluiten, een tweede tik zet de bollen uit.
      if(info.hidden) picked.clear();
      select(null);
      return;
    }
    if(n.type === 'branch'){
      openGroup = openGroup===n.key ? null : n.key;
      openValue = null;
      rebuild();
    } else if(n.type === 'value'){
      openValue = openValue===n.value ? null : n.value;
      rebuild();
    } else if(n.type === 'root'){
      openGroup = openValue = null;
      rebuild();
    } else if(n.type === 'hub'){
      if(!picked.delete(n.id)) picked.add(n.id);
      select(null);
    } else {
      select(selected===n.id ? null : n.id);
    }
  }

  /* ---------- Slepen, knijpen, scrollen ---------- */
  const pointers = new Map();
  const drag = { node:null, hit:null, moved:false, pinch:0 };
  const local = e => { const r = svg.getBoundingClientRect(); return { x:e.clientX-r.left, y:e.clientY-r.top }; };

  svg.addEventListener('pointerdown', e=>{
    cancelAnimationFrame(gliding);
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if(pointers.size === 1){
      const el = e.target.closest('.g-node');
      drag.hit = el ? el.__node : null;
      drag.moved = false;
    } else {
      drag.hit = drag.node = null;
      drag.moved = true;
      drag.pinch = 0;
    }
  });
  svg.addEventListener('pointermove', e=>{
    if(!pointers.has(e.pointerId)) return;
    const p = local(e), old = pointers.get(e.pointerId);
    if(pointers.size === 2){
      pointers.set(e.pointerId, p);
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x-b.x, a.y-b.y);
      if(drag.pinch) zoomAt((a.x+b.x)/2, (a.y+b.y)/2, d/drag.pinch);
      drag.pinch = d;
      return;
    }
    // Kleine trillingen van een vinger tellen nog als tik.
    if(!drag.moved && Math.hypot(p.x-old.x, p.y-old.y) < 6) return;
    drag.moved = true;
    autoFit = false;
    pointers.set(e.pointerId, p);
    if(drag.hit && !fixedLayout()){
      drag.node = drag.hit;
      drag.node.x = (p.x-cam.x)/cam.k;
      drag.node.y = (p.y-cam.y)/cam.k;
      wake(0.3);
    } else {
      cam.x += p.x-old.x; cam.y += p.y-old.y;
      applyCam();
    }
  });
  function release(e){
    if(!pointers.delete(e.pointerId)) return;
    drag.pinch = 0;
    if(pointers.size) return;
    if(!drag.moved && e.type==='pointerup') tap(drag.hit);
    drag.node = drag.hit = null;
  }
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', release);
  svg.addEventListener('wheel', e=>{
    e.preventDefault();
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY*0.0015));
  }, { passive:false });
  svg.addEventListener('keydown', e=>{
    const el = e.target.closest('.g-node');
    if(el && (e.key==='Enter' || e.key===' ')){
      e.preventDefault();
      const id = el.__node.id;
      tap(el.__node);
      const again = nodes.find(n=>n.id===id);
      if(again) again.el.focus();
    }
  });

  document.getElementById('graafIn').onclick = ()=> zoomAt(box.clientWidth/2, box.clientHeight/2, 1.3);
  document.getElementById('graafOut').onclick = ()=> zoomAt(box.clientWidth/2, box.clientHeight/2, 1/1.3);
  document.getElementById('graafFit').onclick = ()=>{ autoFit = true; wake(0.1); };

  /* ---------- Weergave wisselen ---------- */
  function rebuild(){
    selected = null;
    picked.clear();
    info.hidden = true;
    autoFit = true;
    if(mode === 'boom') buildTree(); else buildWeb();
    draw();
    wake(mode==='boom' ? 0.6 : 0.8);
  }

  let started = false, opening = false;
  // Eerst de melding laten verschijnen, dan pas rekenen.
  function open(){
    if(started){ start(); return; }
    if(opening) return;
    opening = true;
    note.textContent = 'De graaf wordt getekend…';
    requestAnimationFrame(()=> setTimeout(start, 0));
  }
  function start(){
    if(!started){
      started = true;
      family = buildFamily();
      // Koos je intussen al een andere weergave, dan is die al opgebouwd.
      if(mode !== 'familie'){ rebuild(); return; }
      buildWeb();
      // Een stuk vooruitrekenen zodat de graaf meteen leesbaar verschijnt.
      alpha = 1;
      nodes.forEach(n=>{ n.x = n.tx; n.y = n.ty; });
      draw();
    }
    fit(1);
    wake(0.15);
  }

  document.querySelectorAll('#graafModes .chip').forEach(b=> b.onclick = ()=>{
    mode = b.dataset.mode;
    document.querySelectorAll('#graafModes .chip').forEach(o=>o.classList.toggle('active', o===b));
    rebuild();
  });
  document.querySelector('.drawer-link[data-view="graaf"]').addEventListener('click', open);
  window.addEventListener('resize', ()=>{ if(started && box.clientWidth){ autoFit = true; wake(0.2); } });
})();
