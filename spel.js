/* ================= Spelletjes: Cocktaildle =================
   Raad de geheime cocktail in vijf beurten. Gebruikt de gegevens en functies uit
   index.html en de ingrediëntnamen uit graaf.js (canonIngredient). */
(function(){
  const TURNS = 5;
  const KEY = 'hbar-cocktaildle';
  const GLASSES = { martini:'Martini', coupe:'Coupe', rocks:'Rocks', highball:'Highball', wine:'Wijnglas', mug:'Mule' };
  const LABELS = {
    'whiskey':'Whiskey / bourbon / rye', 'sinaasappellikeur':'Triple sec / sinaasappellikeur',
    'suiker':'Suiker(siroop)', 'spuitwater':'Spuitwater / soda'
  };
  const GROUPS = [
    ['Sterke drank', /^(gin|vodka|lichte rum|donkere rum|whiskey|tequila|cognac|calvados)$/],
    ['Likeur & wijn', /campari|aperol|vermouth|porto|prosecco|wijn|chartreuse|maraschino|bénédictine|likeur/],
    ['Sap & zoet', /sap$|suiker|grenadine|orgeat/],
    ['Mixers & extra', /./]
  ];

  const root = document.getElementById('spelRoot');
  const label = k => LABELS[k] || k.charAt(0).toUpperCase() + k.slice(1);
  const ingredientsOf = c => [...new Set(c.specs.map(s=>canonIngredient(s.i)))];
  const byName = name => cocktails.find(c=>c.name===name);

  let game = null;                       // { target, guesses:[{glass, ings, name}], won, played, wins, recent }
  let pick = { glass:null, ings:new Set(), name:'' };

  function load(){
    try{ game = JSON.parse(localStorage.getItem(KEY)); }catch(e){}
    if(!game || !byName(game.target)) newGame(game);
  }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(game)); }catch(e){} }

  function newGame(old){
    const recent = (old && old.recent) || [];
    const pool = cocktails.filter(c=>!recent.includes(c.name));
    const list = pool.length ? pool : cocktails;
    const target = list[Math.floor(Math.random()*list.length)].name;
    game = { target, guesses:[], won:false,
             played:(old && old.played) || 0, wins:(old && old.wins) || 0,
             recent:[target, ...recent].slice(0, 20) };
    pick = { glass:null, ings:new Set(), name:'' };
    save();
  }

  const over = ()=> game.won || game.guesses.length >= TURNS;

  function submit(){
    if(over() || !pick.glass || !pick.ings.size) return;
    const target = byName(game.target), want = ingredientsOf(target);
    game.guesses.push({ glass:pick.glass, ings:[...pick.ings], name:pick.name });
    game.won = pick.glass===target.glass && pick.ings.size===want.length && want.every(i=>pick.ings.has(i));
    if(over()){ game.played++; if(game.won) game.wins++; }
    // De volgende gok start van deze, zodat je alleen hoeft aan te passen.
    pick.name = '';
    save();
    render();
    root.querySelector(over() ? '.spel-end' : '.spel-guess:last-of-type')
        ?.scrollIntoView({ behavior:'smooth', block:'center' });
  }

  // Wat we al weten uit eerdere gokken, om de knoppen te kleuren.
  function known(){
    const target = byName(game.target), want = ingredientsOf(target);
    const ings = {}, glasses = {};
    game.guesses.forEach(g=>{
      g.ings.forEach(i=> ings[i] = want.includes(i) ? 'goed' : 'fout');
      glasses[g.glass] = g.glass===target.glass ? 'goed' : 'fout';
    });
    return { ings, glasses };
  }

  const icon = (glass, color)=> glassIconSVG(glass, color || '#d9ccae');
  const mark = ok => ok ? '✓' : '✗';

  function guessRow(g, n){
    const target = byName(game.target), want = ingredientsOf(target);
    const glassOk = g.glass===target.glass;
    const hits = g.ings.filter(i=>want.includes(i)).length;
    return `<div class="spel-guess">
      <div class="spel-guess-head"><b>Gok ${n+1}${g.name ? ' · '+escapeHtml(g.name) : ''}</b><span>${hits} van ${want.length} ingrediënten</span></div>
      <div class="spel-tags">
        <span class="spel-tag ${glassOk?'goed':'fout'}">${icon(g.glass)}${GLASSES[g.glass]} ${mark(glassOk)}</span>
        ${g.ings.map(i=>`<span class="spel-tag ${want.includes(i)?'goed':'fout'}">${escapeHtml(label(i))} ${mark(want.includes(i))}</span>`).join('')}
      </div>
    </div>`;
  }

  function picker(){
    const { ings, glasses } = known();
    const all = [...new Set(cocktails.flatMap(ingredientsOf))].sort((a,b)=>label(a).localeCompare(label(b)));
    const groups = GROUPS.map(()=>[]);
    all.forEach(i=> groups[GROUPS.findIndex(([, re])=>re.test(i))].push(i));
    const names = cocktails.map(c=>c.name).sort((a,b)=>a.localeCompare(b));
    return `
      <div class="spel-picker">
        <div class="spel-label">Gok ${game.guesses.length+1} van ${TURNS}</div>
        <select class="spel-select" aria-label="Kies een cocktail">
          <option value="">Vul in met een cocktail van de kaart…</option>
          ${names.map(n=>`<option ${n===pick.name?'selected':''}>${escapeHtml(n)}</option>`).join('')}
        </select>
        <div class="spel-label">Glas</div>
        <div class="spel-glasses">
          ${Object.keys(GLASSES).map(g=>`<button type="button" class="spel-glass ${glasses[g]||''}" data-glass="${g}" aria-pressed="${pick.glass===g}">${icon(g)}<span>${GLASSES[g]}</span></button>`).join('')}
        </div>
        ${GROUPS.map(([title], n)=> groups[n].length ? `
          <div class="spel-label">${title}</div>
          <div class="spel-chips">
            ${groups[n].map(i=>`<button type="button" class="spel-chip ${ings[i]||''}" data-ing="${escapeAttr(i)}" aria-pressed="${pick.ings.has(i)}">${escapeHtml(label(i))}</button>`).join('')}
          </div>` : '').join('')}
        <div class="spel-bar"><span class="spel-chosen"></span><button type="button" class="spel-go">Gok</button></div>
      </div>`;
  }

  function ending(){
    const c = byName(game.target);
    return `<div class="spel-end">
      <div class="spel-label">${game.won ? `Geraden in ${game.guesses.length} ${game.guesses.length===1?'beurt':'beurten'}!` : 'Helaas, het was…'}</div>
      <div class="spel-answer">${glassIconSVG(c.glass, c.color||'#cccccc', c.foam, c.float, c.crema)}</div>
      <h3>${escapeHtml(c.name)}</h3>
      <p>${c.specs.map(s=>escapeHtml(`${formatAmount(s.a)} ${s.i}`.trim())).join('<br>')}</p>
      <div class="spel-actions">
        <button type="button" class="spel-order">Bestel deze</button>
        <button type="button" class="spel-new">Nieuwe cocktail</button>
      </div>
      <div class="spel-score">${game.wins} van ${game.played} gewonnen</div>
    </div>`;
  }

  // De onderbalk en de knoppen bijwerken zonder alles opnieuw op te bouwen.
  function refresh(){
    root.querySelectorAll('.spel-glass').forEach(b=> b.setAttribute('aria-pressed', b.dataset.glass===pick.glass));
    root.querySelectorAll('.spel-chip').forEach(b=> b.setAttribute('aria-pressed', pick.ings.has(b.dataset.ing)));
    const select = root.querySelector('.spel-select');
    if(!select) return;
    select.value = pick.name;
    const n = pick.ings.size;
    root.querySelector('.spel-chosen').textContent =
      (pick.glass ? GLASSES[pick.glass] : 'Kies een glas') + ' · ' + (n ? `${n} ${n===1?'ingrediënt':'ingrediënten'}` : 'kies ingrediënten');
    root.querySelector('.spel-go').disabled = !pick.glass || !n;
  }

  function render(){
    const count = ingredientsOf(byName(game.target)).length;
    root.innerHTML = `
      <p class="spel-intro">Raad de geheime cocktail in ${TURNS} beurten. Kies een glas en ingrediënten.
        Deze cocktail heeft <b>${count} ingrediënten</b>.</p>
      ${game.guesses.map(guessRow).join('')}
      ${over() ? ending() : picker()}`;
    refresh();
  }

  root.addEventListener('click', e=>{
    const b = e.target.closest('button');
    if(!b) return;
    if(b.dataset.glass){ pick.glass = b.dataset.glass; pick.name = ''; refresh(); }
    else if(b.dataset.ing){
      if(!pick.ings.delete(b.dataset.ing)) pick.ings.add(b.dataset.ing);
      pick.name = '';
      refresh();
    }
    else if(b.classList.contains('spel-go')) submit();
    else if(b.classList.contains('spel-new')){ newGame(game); render(); window.scrollTo({ top:0, behavior:'smooth' }); }
    else if(b.classList.contains('spel-order')) bestelCocktail(game.target, b);
  });
  root.addEventListener('change', e=>{
    if(!e.target.classList.contains('spel-select')) return;
    const c = byName(e.target.value);
    pick = c ? { glass:c.glass, ings:new Set(ingredientsOf(c)), name:c.name } : { glass:null, ings:new Set(), name:'' };
    refresh();
  });

  document.querySelector('.drawer-link[data-view="spelletjes"]').addEventListener('click', ()=>{
    load();
    render();
  });
})();
