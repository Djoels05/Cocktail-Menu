/* ================= Spelletjes: Cocktaildle =================
   Raad de geheime cocktail in vijf beurten. Gebruikt de gegevens en functies uit
   index.html en de ingrediëntnamen uit graaf.js (canonIngredient). */
(function(){
  const TURNS = 5;
  const KEY = 'hbar-cocktaildle-2';
  const GLASSES = { martini:'Martini', coupe:'Coupe', rocks:'Rocks', highball:'Highball', wine:'Wijnglas', mug:'Mule' };
  const LABELS = {
    'whiskey':'Whiskey / bourbon / rye', 'sinaasappellikeur':'Triple sec / sinaasappellikeur',
    'suiker':'Suiker(siroop)', 'spuitwater':'Spuitwater / soda'
  };
  const root = document.getElementById('spelRoot');
  const label = k => LABELS[k] || k.charAt(0).toUpperCase() + k.slice(1);
  const ingredientsOf = c => [...new Set(c.specs.map(s=>canonIngredient(s.i)))];
  const byName = name => cocktails.find(c=>c.name===name);

  let game = null;                       // { target, guesses:[naam, …], won, played, wins, recent }
  let pick = '';                         // aangetikte, nog niet gegokte cocktail
  let query = '';                        // zoekveld

  function load(){
    try{ game = JSON.parse(localStorage.getItem(KEY)); }catch(e){}
    if(!game || !byName(game.target) || !game.guesses.every(byName)) newGame(game);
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
    pick = query = '';
    save();
  }

  const over = ()=> game.won || game.guesses.length >= TURNS;

  function submit(){
    if(over() || !pick) return;
    game.guesses.push(pick);
    game.won = pick === game.target;
    if(over()){ game.played++; if(game.won) game.wins++; }
    pick = query = '';
    save();
    render();
    const rows = root.querySelectorAll('.spel-guess');
    (over() ? root.querySelector('.spel-end') : rows[rows.length-1])
      .scrollIntoView({ behavior:'smooth', block:'center' });
  }

  const icon = c => glassIconSVG(c.glass, c.color||'#cccccc', c.foam, c.float, c.crema);
  const tag = (text, ok, extra='')=>
    `<span class="spel-tag ${ok?'goed':'fout'}">${extra}${escapeHtml(text)} ${ok?'✓':'✗'}</span>`;

  // Elke gok toont welke elementen van die cocktail ook in het antwoord zitten.
  function guessRow(name, n){
    const c = byName(name), target = byName(game.target), want = ingredientsOf(target);
    const hits = ingredientsOf(c).filter(i=>want.includes(i)).length;
    return `<div class="spel-guess">
      <div class="spel-guess-head"><b>${n+1}. ${escapeHtml(c.name)}</b><span>${hits} van ${want.length} ingrediënten</span></div>
      <div class="spel-tags">
        ${tag(GLASSES[c.glass], c.glass===target.glass, glassIconSVG(c.glass, '#d9ccae'))}
        ${ingredientsOf(c).map(i=>tag(label(i), want.includes(i))).join('')}
      </div>
    </div>`;
  }

  // Alles wat al juist bleek, op één plek.
  function found(){
    const target = byName(game.target), want = ingredientsOf(target);
    const guessed = game.guesses.map(byName);
    const glass = guessed.some(c=>c.glass===target.glass) ? GLASSES[target.glass] : '?';
    const ings = want.filter(i=>guessed.some(c=>ingredientsOf(c).includes(i)));
    const list = [...ings.map(label), ...Array(want.length-ings.length).fill('?')];
    return `<div class="spel-found"><b>Glas:</b> ${glass}<br><b>Ingrediënten:</b> ${escapeHtml(list.join(' · '))}</div>`;
  }

  function picker(){
    return `
      <div class="spel-picker">
        <div class="spel-label">Gok ${game.guesses.length+1} van ${TURNS}</div>
        <input type="search" class="spel-search" placeholder="Zoek een cocktail…" aria-label="Zoek een cocktail" autocomplete="off" value="${escapeAttr(query)}">
        <div class="spel-list"></div>
        <div class="spel-bar"><span class="spel-chosen"></span><button type="button" class="spel-go">Gok</button></div>
      </div>`;
  }

  // Alleen de lijst opnieuw opbouwen, zodat het toetsenbord open blijft tijdens het typen.
  function list(){
    const el = root.querySelector('.spel-list');
    if(!el) return;
    const q = query.trim().toLowerCase();
    const hits = cocktails
      .filter(c=>!game.guesses.includes(c.name) && c.name.toLowerCase().includes(q))
      .sort((a,b)=>a.name.localeCompare(b.name));
    el.innerHTML = hits.map(c=>
      `<button type="button" class="spel-option" data-name="${escapeAttr(c.name)}" aria-pressed="${pick===c.name}">${icon(c)}<span>${escapeHtml(c.name)}</span></button>`
    ).join('') || '<div class="spel-none">Geen cocktail gevonden.</div>';
    refresh();
  }

  function refresh(){
    root.querySelectorAll('.spel-option').forEach(b=> b.setAttribute('aria-pressed', b.dataset.name===pick));
    const go = root.querySelector('.spel-go');
    if(!go) return;
    root.querySelector('.spel-chosen').textContent = pick || 'Tik op een cocktail';
    go.disabled = !pick;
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

  function render(){
    const count = ingredientsOf(byName(game.target)).length;
    root.innerHTML = `
      <p class="spel-intro">Raad de geheime cocktail in ${TURNS} beurten. Na elke gok zie je wat die cocktail gemeen heeft met het antwoord.
        Het antwoord heeft <b>${count} ingrediënten</b>.</p>
      ${game.guesses.map(guessRow).join('')}
      ${over() ? ending() : (game.guesses.length ? found() : '') + picker()}`;
    list();
  }

  root.addEventListener('click', e=>{
    const b = e.target.closest('button');
    if(!b) return;
    if(b.dataset.name){ pick = b.dataset.name; refresh(); }
    else if(b.classList.contains('spel-go')) submit();
    else if(b.classList.contains('spel-new')){ newGame(game); render(); window.scrollTo({ top:0, behavior:'smooth' }); }
    else if(b.classList.contains('spel-order')) bestelCocktail(game.target, b);
  });
  root.addEventListener('input', e=>{
    if(!e.target.classList.contains('spel-search')) return;
    query = e.target.value;
    // Een keuze die uit beeld verdwijnt, gok je niet per ongeluk.
    if(!pick.toLowerCase().includes(query.trim().toLowerCase())) pick = '';
    list();
  });

  document.querySelector('.drawer-link[data-view="spelletjes"]').addEventListener('click', ()=>{
    load();
    render();
  });
})();
