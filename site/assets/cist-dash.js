/* CIST at a glance: data dashboard. Built only from CISTDATA (projects, villages) and CIST (survey data).
   Every number is calculated from those files, so it stays correct when faculty publish changes. */
(function () {
  var D = window.CISTDATA, anchor = document.getElementById('impact');
  if (!D || !anchor) return;
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var N = function (n) { return Number(n).toLocaleString('en-IN'); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  var css = '#dash{background:linear-gradient(160deg,#25093d,#431268 60%,#2d0b49);color:#fff;position:relative;overflow:hidden}#dash h2,#dash h3{color:#fff}#dash .mu{color:#d9c6ee}' +
    '#dash:before{content:"";position:absolute;inset:-30%;background:radial-gradient(circle at 20% 15%,rgba(241,159,38,.18),transparent 40%),radial-gradient(circle at 85% 80%,rgba(197,138,230,.22),transparent 45%);pointer-events:none}' +
    '#dash .w{position:relative}.dz-k{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:30px 0 26px}' +
    '.dz-k>div{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:18px 16px}.dz-k b{display:block;font:600 2.3rem/1.1 Fraunces,Georgia,serif;color:#f6b94a}.dz-k span{font-size:.88rem;color:#e6d8f4}' +
    '.dz-g{display:grid;grid-template-columns:repeat(2,1fr);gap:18px;perspective:1100px}.dz-c{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:22px 22px 18px;transition:transform .25s ease,box-shadow .25s ease,background .25s;transform-style:preserve-3d;will-change:transform}' +
    '.dz-c:hover{background:rgba(255,255,255,.11);box-shadow:0 22px 50px rgba(0,0,0,.35)}.dz-c.zwide{grid-column:1/-1}.dz-c h3{font-size:1.25rem;margin-bottom:4px}.dz-c .zq{font-size:.9rem;color:#d9c6ee;margin-bottom:16px}.dz-c .zsrc{font-size:.78rem;color:#bda6d6;margin-top:14px}' +
    '.zbr{display:grid;grid-template-columns:minmax(96px,150px) 1fr 44px;gap:10px;align-items:center;margin:9px 0;font-size:.9rem}.zbr>span:first-child{color:#f0e6f9;line-height:1.25}.zbt{height:16px;background:rgba(255,255,255,.1);border-radius:99px;overflow:hidden}.zbf{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#c58ae6,#f19f26);transition:width 1.1s cubic-bezier(.2,.8,.2,1);transition-delay:calc(var(--i,0)*70ms)}.zgo .zbf{width:var(--w)}.zbr b{font-weight:700;text-align:right}' +
    '.zbf.zg2{background:#8f6bb3}.zpair .zbt{height:11px;margin:3px 0}.zpair .zbr{align-items:start}.zpair .zbs{display:flex;flex-direction:column;gap:2px}.zpair .znv{display:flex;flex-direction:column;gap:2px;text-align:right;font-size:.78rem;line-height:17px}.zlg{display:flex;gap:16px;flex-wrap:wrap;font-size:.82rem;color:#e6d8f4;margin-bottom:8px}.zlg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}' +
    '.zdn{display:flex;gap:22px;align-items:center;flex-wrap:wrap}.zdn svg{width:170px;height:170px;flex:none}.zar{fill:none;stroke-width:13;stroke-dasharray:0 100;transition:stroke-dasharray 1.3s cubic-bezier(.2,.8,.2,1)}.zgo .zar{stroke-dasharray:var(--d) 100}.zdn ul{list-style:none;padding:0;font-size:.95rem}.zdn li{margin:6px 0}.zdn li b{font:600 1.5rem Fraunces,Georgia,serif;display:block;color:#fff}' +
    '.zchips{display:flex;flex-wrap:wrap;gap:8px}.zchip{font-size:.85rem;padding:6px 13px;border-radius:99px;border:1.5px solid rgba(255,255,255,.35);color:#f0e6f9}.zchip.zok{background:#e3f6ea;color:#12713f;border-color:#e3f6ea;font-weight:700}.dz-n{margin-top:22px;font-size:.88rem;color:#d9c6ee;max-width:60rem}' +
    '@media(max-width:820px){.dz-k{grid-template-columns:repeat(2,1fr)}.dz-g{grid-template-columns:1fr}.zbr{grid-template-columns:100px 1fr 38px}}@media(prefers-reduced-motion:reduce){.zbf,.zar{transition:none}.dz-c{transition:none}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---- numbers from the data ---- */
  var P = D.projects || [], places = {};
  P.forEach(function (p) { places[p.village] = (places[p.village] || 0) + 1; });
  var placeRows = Object.keys(places).map(function (k) { return [k, places[k]]; }).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
  var TH = [['Agriculture and post-harvest', /agri|harvest|crop/i], ['Solar and clean energy', /solar|energy/i], ['Livelihood', /livelihood|dairy/i], ['Environment and waste', /environment|waste|recycl/i], ['Digital technology', /digital/i]];
  var themeRows = TH.map(function (t) { return [t[0], P.filter(function (p) { return t[1].test(p.category || ''); }).length]; }).filter(function (r) { return r[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; });
  var distRows = (D.districts || []).map(function (d) { return [d.name, D.villages.filter(function (v) { return v.district === d.id; }).length]; });
  var S = (window.CIST && window.CIST.villages) || [];
  var pop = S.reduce(function (a, v) { return a + (v.census2011 ? v.census2011.population : 0); }, 0);
  var male = S.reduce(function (a, v) { return a + (v.census2011 ? v.census2011.male : 0); }, 0), fem = S.reduce(function (a, v) { return a + (v.census2011 ? v.census2011.female : 0); }, 0);
  var hh = S.reduce(function (a, v) { return a + (v.census2011 ? v.census2011.households : 0); }, 0);
  var done = S.filter(function (v) { return v.status === 'surveyed'; }).length;

  function bars(rows, unit) {
    var m = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
    return rows.map(function (r, i) { return '<div class="zbr"><span>' + esc(r[0]) + '</span><span class="zbt"><span class="zbf" style="--w:' + (r[1] / m * 100).toFixed(1) + '%;--i:' + i + '"></span></span><b>' + r[1] + '</b></div>'; }).join('');
  }
  function card(cls, h, q, body, src) { return '<article class="dz-c ' + cls + '"><h3>' + h + '</h3><p class="zq">' + q + '</p>' + body + (src ? '<p class="zsrc">' + src + '</p>' : '') + '</article>'; }

  var cards = '';
  cards += card('', 'Where the projects are working', P.length + ' deployed projects across ' + placeRows.length + ' locations.', bars(placeRows), 'Source: CIST project records.');
  cards += card('', 'What kind of work they do', 'Number of projects in each area of work.', bars(themeRows), 'A project can belong to more than one area, so the bars add up to more than ' + P.length + '.');
  cards += card('', 'Our village network by district', D.villages.length + ' partner villages in ' + distRows.length + ' districts.', bars(distRows), 'Source: CIST village network list.');
  if (S.length) {
    var mp = (male / (male + fem) * 100), fp = 100 - mp;
    cards += card('', 'Women and men in the studied villages', 'Census of India 2011, ' + S.length + ' villages together.',
      '<div class="zdn"><svg viewBox="0 0 100 100" role="img" aria-label="Male ' + mp.toFixed(1) + ' percent, female ' + fp.toFixed(1) + ' percent"><circle class="zar" cx="50" cy="50" r="38" pathLength="100" transform="rotate(-90 50 50)" style="--d:' + mp.toFixed(2) + ';stroke:#c58ae6"/><circle class="zar" cx="50" cy="50" r="38" pathLength="100" transform="rotate(-90 50 50)" stroke-dashoffset="-' + mp.toFixed(2) + '" style="--d:' + fp.toFixed(2) + ';stroke:#f19f26"/></svg><ul><li><b>' + N(male) + '</b><i style="color:#c58ae6">&#9632;</i> Men (' + mp.toFixed(1) + '%)</li><li><b>' + N(fem) + '</b><i style="color:#f19f26">&#9632;</i> Women (' + fp.toFixed(1) + '%)</li><li>' + Math.round(fem / male * 1000) + ' women for every 1,000 men</li></ul></div>', 'Source: Census of India 2011.');
    var rows = S.filter(function (v) { return v.census2011 && v.estimate2026; }).sort(function (a, b) { return b.estimate2026.base - a.estimate2026.base; });
    var mx = Math.max.apply(null, rows.map(function (v) { return v.estimate2026.base; }));
    cards += card('zwide zpair', 'People living in each studied village', 'Census 2011 count compared with our approximate 2026 estimate.',
      '<div class="zlg"><span><i style="background:#8f6bb3"></i>Census 2011</span><span><i style="background:linear-gradient(90deg,#c58ae6,#f19f26)"></i>Approximate 2026 (estimate)</span></div>' +
      rows.map(function (v, i) { return '<div class="zbr"><span>' + esc(v.name) + '</span><span class="zbs"><span class="zbt"><span class="zbf zg2" style="--w:' + (v.census2011.population / mx * 100).toFixed(1) + '%;--i:' + i + '"></span></span><span class="zbt"><span class="zbf" style="--w:' + (v.estimate2026.base / mx * 100).toFixed(1) + '%;--i:' + i + '"></span></span></span><span class="znv"><b>' + N(v.census2011.population) + '</b><b>~' + N(v.estimate2026.base) + '</b></span></div>'; }).join(''),
      'Sources: Census of India 2011 and CIST estimate (a range, shown here at its middle value). 2026 figures are approximate, not a count.');
    cards += card('zwide', 'Survey progress', done + ' of ' + S.length + ' studied villages have a completed student survey. The rest have census figures only.',
      '<div class="zchips">' + S.map(function (v) { return '<span class="zchip ' + (v.status === 'surveyed' ? 'zok' : '') + '">' + esc(v.name) + (v.status === 'surveyed' ? ' \u2713 surveyed' : ' \u2022 survey pending') + '</span>'; }).join('') + '</div>', 'Open the Village data page for full details on each village.');
  }

  var kp = [[P.length, 'projects deployed'], [placeRows.length, 'project locations'], [D.villages.length, 'network villages in ' + distRows.length + ' districts']];
  if (S.length) kp.push([pop, 'people in ' + S.length + ' studied villages (Census 2011)']);
  var html = '<div class="w"><h2>CIST at a glance</h2><p class="mu" style="max-width:44rem">Our work in numbers: where projects are, what they do and who lives in the villages. Every figure comes from CIST records, the Census of India 2011 and student surveys.</p>' +
    '<div class="dz-k">' + kp.map(function (k) { return '<div><b data-z="' + k[0] + '">' + (rm ? N(k[0]) : '0') + '</b><span>' + k[1] + '</span></div>'; }).join('') + '</div>' +
    '<div class="dz-g">' + cards + '</div><p class="dz-n">' + (S.length ? 'Population is from Census of India 2011. 2026 numbers are estimates. ' : '') + 'The village network list and the surveyed villages are two different lists, so they are shown separately.</p></div>';
  var sec = document.createElement('section'); sec.id = 'dash'; sec.setAttribute('aria-label', 'CIST data at a glance'); sec.innerHTML = html;
  anchor.parentNode.insertBefore(sec, anchor);

  function count(el) { var to = +el.getAttribute('data-z'), t0 = performance.now(); (function f(t) { var p = Math.min(1, (t - t0) / 1300), e = 1 - Math.pow(1 - p, 3); el.textContent = N(Math.round(to * e)); if (p < 1) requestAnimationFrame(f); })(t0); }
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { sec.classList.add('zgo'); if (!rm) [].forEach.call(sec.querySelectorAll('[data-z]'), count); io.disconnect(); } }); }, { threshold: .12 });
  io.observe(sec);
  if (rm) sec.classList.add('zgo');
  /* gentle 3D tilt on cards (mouse only) */
  if (!rm && matchMedia('(hover:hover)').matches) [].forEach.call(sec.querySelectorAll('.dz-c'), function (c) {
    c.addEventListener('mousemove', function (e) { var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.transform = 'rotateX(' + (-y * 3.5).toFixed(2) + 'deg) rotateY(' + (x * 3.5).toFixed(2) + 'deg) translateZ(6px)'; });
    c.addEventListener('mouseleave', function () { c.style.transform = ''; });
  });
})();
