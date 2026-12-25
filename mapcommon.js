// mapcommon.js — PC 지도 map.html(카카오)·Vmap.html(브이월드) 공통 코드 (2026-10-04 분리)
// 두 페이지 모두 <head> 의 첫 인라인 스크립트보다 먼저 <script src="mapcommon.js"> 로 불러온다.
//  - 여기 함수가 쓰는 페이지 변수(map/vmap, allItems, markers …)는 실행 시점에 찾으므로 페이지 쪽 선언이 뒤에 있어도 된다.
//  - 지도 API 가 다른 곳은 페이지마다 둔 어댑터(_mapReady·_mapRelayout·_setMapCursor)를 부른다.
//  - Github용 배포본은 페이지 안에서 _apiKeyError 를 덮어쓴다 → 이 파일이 반드시 먼저 실행돼야 한다.
// 배포: Github용_생성.py 가 Github용/ 에 같이 복사, 저장소 junty75/map 에 map.html·Vmap.html 과 함께 올린다.
// 고칠 땐 이 파일 하나만 — 두 페이지에 같은 이름 함수를 다시 만들지 말 것(나중 것이 덮어쓴다).

// 파일로 열면(file://) 카카오 SDK가 지도 본체(t1.kakaocdn.net)를 http로 받는데 기관 보안망이 차단 -> https로 강제 (2026-10-07)
(function(){if(location.protocol==='https:')return;var A='http://t1.kakaocdn.net',B='https://t1.kakaocdn.net';function f(s){return String(s).split(A).join(B);}var w=document.write;document.write=function(s){return w.call(document,f(s));};try{var d=Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype,'src');Object.defineProperty(HTMLScriptElement.prototype,'src',{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){d.set.call(this,f(v));}});}catch(e){}})();

function _askApiKey(storeKey, name, guide){
    // 1순위: 이 기기에 저장된 키 (사용자가 직접 입력했거나 URL 해시로 받은 키).
    //   api_keys.js 파일 키를 1순위로 쓰면 파일 키가 죽은 키일 때 정상 키를 입력해도
    //   매번 파일 키로 덮어써 계속 실패했음 -> 저장된 키 우선. (재입력: ?resetkey)
    var k = '';
    try { k = (localStorage.getItem(storeKey) || '').trim(); } catch(e){}
    if (k) return k;
    // 2순위: api_keys.js 의 키 (로딩 실패 이력이 있으면 건너뜀)
    try {
      if (window.JTY_API_KEYS && window.JTY_API_KEYS[storeKey]
          && !sessionStorage.getItem('badkey_' + storeKey)) {
        var fk = String(window.JTY_API_KEYS[storeKey]).trim();
        if (fk && fk !== localStorage.getItem('badfilekey_' + storeKey)) {
          try { localStorage.setItem(storeKey, fk); } catch(e){} return fk;
        }
      }
    } catch(e){}
    // 3순위: 직접 입력
    while (!k || !k.trim()) {
      k = prompt(name + ' API 키를 입력하세요. (최초 1회, 이 기기에 저장됨)\n\n' + guide);
      if (k === null) alert(name + ' 키가 없으면 지도를 표시할 수 없습니다.');
    }
    k = k.trim();
    localStorage.setItem(storeKey, k);
    return k;
  }

function _apiKeyError(storeKey, name){
    // 일시적 네트워크/차단 문제일 수 있으니 한 번은 조용히 재시도.
    // 그래도 실패하면 물어보되, [취소]하면 저장된 키를 지우지 않는다
    // (키가 정상인데도 실행할 때마다 키를 다시 입력하게 되던 문제 방지).
    try {
      if (!sessionStorage.getItem('sdkretry_' + storeKey)) {
        sessionStorage.setItem('sdkretry_' + storeKey, '1');
        location.reload();
        return;
      }
    } catch(e){}
    if (confirm(name + ' 로딩 실패 — 인터넷 연결 또는 키 문제일 수 있습니다.\n\n'
        + '[확인] 키를 다시 입력    [취소] 저장된 키 유지(그대로 진행)')) {
      try {
        var bad = localStorage.getItem(storeKey);
        if (bad) localStorage.setItem('badfilekey_' + storeKey, bad);  // 이 키는 다음 실행부터 자동사용 안 함
        sessionStorage.setItem('badkey_' + storeKey, '1');
      } catch(e){}
      localStorage.removeItem(storeKey);
      location.reload();
    }
  }

// 상위 행정구역 제거. 단 (광역시 아닌) 시·군 명칭은 유지.
//  · 도 → 제거, 그 아래 시·군은 유지
//  · 특별시/광역시/특별자치시 → 제거하고 그 아래 구도 제거
function trimRegion(parts) {
  let i = 0;
  if (/도$/.test(parts[0] || '')) {
    i++;
  } else if (/(특별시|광역시|특별자치시)$/.test(parts[0] || '')) {
    i++;
    if (/구$/.test(parts[i] || '')) i++;
  }
  return parts.slice(i);
}

// 산번지 붙여 쓰기 — 카카오·브이월드 모두 '… 노곡리 산 67-9' 로 주므로 '산67-9' 로 (휴대폰 뷰어와 같은 형식, 2026-11-18)
function sanJoin(s) {
  return String(s || '').replace(/(^|\s)산\s+(\d)/g, '$1산$2');
}

// 지번 주소가 없는 위치(바다·하천·미등록 토지 등) — 카카오 법정 행정구역(시도~리·동)으로 대신.
//  coord2Address 가 ZERO_RESULT 여도 coord2RegionCode 는 행정구역을 준다(실측).
//  cb(행정구역 전체 이름, 법정동코드 10자리)  — 못 찾으면 cb('', '')
function _kakaoRegionAddr(gc, lng, lat, cb) {
  if (!gc) { cb('', ''); return; }
  try {
    gc.coord2RegionCode(lng, lat, (r, st) => {
      if (st !== kakao.maps.services.Status.OK || !r || !r.length) { cb('', ''); return; }
      const b = r.find(x => x.region_type === 'B') || r[0];   // B = 법정동(리까지)
      cb((b && b.address_name) || '', (b && b.code) || '');
    });
  } catch(e) { cb('', ''); }
}

// ── Geohash 인코딩 (표준 base32, 기본 8자리 ≈ ±19m) ──
function geohashEncode(lat, lng, prec) {
  prec = prec || 8;
  const b32 = '0123456789bcdefghjkmnpqrstuvwxyz';
  let idx = 0, bit = 0, evenBit = true, gh = '';
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
  while (gh.length < prec) {
    if (evenBit) { const mid = (lngMin + lngMax) / 2; if (lng >= mid) { idx = idx * 2 + 1; lngMin = mid; } else { idx = idx * 2; lngMax = mid; } }
    else { const mid = (latMin + latMax) / 2; if (lat >= mid) { idx = idx * 2 + 1; latMin = mid; } else { idx = idx * 2; latMax = mid; } }
    evenBit = !evenBit;
    if (++bit === 5) { gh += b32[idx]; bit = 0; idx = 0; }
  }
  return gh;
}

function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

// 디스크 경로 없이 사진 데이터만 가진 사진(HTM 에서 불러온 사진 등) — 메모리 JPEG 의 EXIF 에 직접 쓴다(2026-11-19)
function _metaIsMemPhoto(item) {
  return !!(item && item.type === 'photo' && !item.path && typeof item.imgSrc === 'string'
            && item.imgSrc.startsWith('data:image/jpeg') && typeof piexif !== 'undefined');
}

function _metaIsEditablePhoto(item) {
  return !!(item && item.path && /\.(jpe?g|tiff?)$/i.test(item.path)) || _metaIsMemPhoto(item);
}

// 메모리 JPEG 의 XPTitle(40091)·XPComment(40092) 읽기 — 서버의 제목·설명과 같은 칸
function _memMetaRead(item) {
  const dec = a => {
    if (!a || !a.length) return '';
    let s = '';
    for (let i = 0; i + 1 < a.length; i += 2) { const c = a[i] | (a[i + 1] << 8); if (!c) break; s += String.fromCharCode(c); }
    return s.trim();
  };
  try {
    const z = piexif.load(item.imgSrc)['0th'] || {};
    return { title: dec(z[40091]), desc: dec(z[40092]) };
  } catch (e) { return { title: '', desc: '' }; }
}

function _memMetaWrite(item, title, desc) {
  const enc = s => { const b = []; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b.push(c & 0xff, (c >> 8) & 0xff); } b.push(0, 0); return b; };
  let exif;
  try { exif = piexif.load(item.imgSrc); } catch (e) { exif = null; }
  if (!exif) exif = { '0th': {}, 'Exif': {}, 'GPS': {}, '1st': {}, 'thumbnail': null };
  exif['0th'] = exif['0th'] || {};
  const z = exif['0th'];
  if (title) z[40091] = enc(title); else delete z[40091];
  if (desc)  z[40092] = enc(desc);  else delete z[40092];
  let bytes;
  try { bytes = piexif.dump(exif); }
  catch (e) {   // 옛 EXIF 에 piexif 가 못 쓰는 칸이 있으면 위치·방향·촬영일만 남기고 다시
    const o = exif, n = { '0th': {}, 'Exif': {}, 'GPS': o['GPS'] || {}, '1st': {}, 'thumbnail': null };
    [piexif.ImageIFD.Orientation, piexif.ImageIFD.DateTime, 40091, 40092].forEach(k => { if (o['0th'][k] !== undefined) n['0th'][k] = o['0th'][k]; });
    const dto = (o['Exif'] || {})[piexif.ExifIFD.DateTimeOriginal];
    if (dto !== undefined) n['Exif'][piexif.ExifIFD.DateTimeOriginal] = dto;
    bytes = piexif.dump(n);
  }
  let base = item.imgSrc;
  try { base = piexif.remove(item.imgSrc); } catch (e) {}
  item.imgSrc = piexif.insert(bytes, base);
  const mo = item.markerObj || item.mkObj;   // 카카오 markerObj / 브이월드 mkObj
  if (mo && 'imgSrc' in mo) mo.imgSrc = item.imgSrc;
}

// HTM 저장·불러오기용 — PHOTOS 6번째 값 = 설명. 저장 때 사진을 다시 압축해 EXIF 가 빠지므로 따로 싣는다.
function _htmPhotoDesc(item) { return _metaIsMemPhoto(item) ? _memMetaRead(item).desc : ''; }
function _htmPhotoDescApply(item, desc) {
  if (!desc || !_metaIsMemPhoto(item)) return;
  try { _memMetaWrite(item, _memMetaRead(item).title, String(desc)); } catch (e) { console.warn('HTM 설명 읽기 실패:', e); }
}

function updateMetaPanel(item) {
  _metaItem = item;
  _metaSm = null;
  // 사진은 item.path, KMZ에서 생성된 항목은 _srcKmz(KMZ 디스크 경로)로 메타 조회
  _metaReqPath = item ? (item.path || item._srcKmz || '') : '';
  const eb = document.getElementById('metaEditBtn');
  if (eb) eb.disabled = !_metaIsEditablePhoto(item);   // 사진만 수정 가능
  if (!_metaReqPath && _metaIsMemPhoto(item)) _metaSm = _memMetaRead(item);   // HTM 사진 — 자기 EXIF
  renderMeta(item, _metaSm);   // 우선 가진 정보로 즉시 표시
  if (_metaReqPath && window.__wsReady && window.__wsReady())
    window.__wsSend({ type: 'get_file_meta', path: _metaReqPath });
}

// 메타 수정 모달 열기 (현재 선택 사진의 제목·설명 입력)
function openMetaEdit() {
  if (!_metaIsEditablePhoto(_metaItem)) return;
  const m = document.getElementById('metaEditModal');
  const mem = !_metaItem.path;
  if (mem) _metaSm = _memMetaRead(_metaItem);
  // 저장된 제목이 있으면 그걸, 없으면 빈칸(사진 파일명을 기본값으로 넣지 않음).
  // HTM 사진은 파일명이 아니라 사용자가 붙인 이름이라 제목이 비었으면 이름을 채운다.
  document.getElementById('metaEditTitle').value = (_metaSm && _metaSm.title) || (mem ? (_metaItem.name || '') : '');
  document.getElementById('metaEditDesc').value  = (_metaSm && _metaSm.desc) || '';
  m._path = _metaItem.path || '';
  m._memItem = mem ? _metaItem : null;
  m.style.display = 'flex';
  setTimeout(() => document.getElementById('metaEditTitle').focus(), 30);
}

function saveMetaEdit() {
  const m = document.getElementById('metaEditModal');
  if (m._memItem) {   // 경로 없는 사진(HTM 등) — 서버 없이 메모리 사진에 기록, 내보내기(HTM·KMZ)에 그대로 들어감
    const it = m._memItem, title = document.getElementById('metaEditTitle').value.trim(),
          desc = document.getElementById('metaEditDesc').value.trim();
    try { _memMetaWrite(it, title, desc); }
    catch (e) { console.error('메타 기록 실패:', e); alert('메타정보를 기록하지 못했습니다: ' + (e && e.message || e)); return; }
    if (title && title !== it.name) {
      it.name = title;
      if (it.mkObj) it.mkObj.name = title;
      if (it.markerObj) {   // 카카오 — 이름 칸 고치기(map.html 의 이름 바꾸기와 같은 곳들)
        it.markerObj.name = title;
        try { const f = markers.find(x => x.marker === it.markerObj.marker); if (f) f.name = title; } catch (e) {}
        try { const c = it.markerObj.iw && it.markerObj.iw.getContent(); const t = c && (c.querySelector('span') || c.querySelector('div')); if (t) t.textContent = title; } catch (e) {}
      }
    }
    m._memItem = null;
    m.style.display = 'none';
    if (typeof renderList === 'function') renderList();
    if (_metaItem === it) { _metaSm = _memMetaRead(it); renderMeta(it, _metaSm); }
    showSaveStatus('💾 메타정보 반영됨 — 파일로 남기려면 HTM·KMZ 로 다시 저장하세요');
    return;
  }
  if (!m._path) return;
  // 서버(사진위치표시.py)로 전송. 미연결이면 조용히 닫지 말고 알림 + 모달 유지(입력 보존).
  const sent = window.__wsSend && window.__wsSend({
    type: 'save_photo_meta', path: m._path,
    title: document.getElementById('metaEditTitle').value,
    desc:  document.getElementById('metaEditDesc').value
  });
  if (!sent) {
    window.__setBadge && window.__setBadge(false, '❌ 서버 미연결 — 저장 못함(사진위치표시 실행 확인)');
    alert('서버에 연결되어 있지 않아 저장할 수 없습니다.\n사진위치표시(파이썬)가 실행 중인지 확인하세요.');
    return;
  }
  m.style.display = 'none';
  window.__setBadge && window.__setBadge(true, '💾 메타정보 저장 중…');
}

function renderMeta(item, sm) {
  const body = document.getElementById('metaBody');
  if (!body) return;
  if (!item) { body.innerHTML = '<span id="metaPlaceholder">항목을 선택하세요</span>'; return; }
  const rows = [];
  const add = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== '') rows.push([k, String(v)]); };
  // 제목 — 사진은 서버가 읽은 저장 제목. KMZ 파일은 파일명을 제목으로 쓰지 않음(저장 메타 없으면 공란).
  if (sm && 'title' in sm) add('제목', sm.title || '(제목 없음)');
  else if (item.type !== 'kmz') add('제목', item.name);
  // 트랙(선)이면 전체연장 표시 (사이드바에서 트랙 선택 시 하단 메타창에 나타남)
  if (item.type === 'track' && typeof getTrackTotalLength === 'function') { const L = getTrackTotalLength(item); if (L > 0) add('전체연장', fmtLen(L)); }
  add('촬영일시', (sm && sm.taken) || item.takenDate);
  if (sm) add('설명', sm.desc);
  // KMZ 엑셀로 따로 저장한 메타(헤더:값)
  if (sm && sm.excelMeta) for (const k in sm.excelMeta) add(k, sm.excelMeta[k]);
  body.innerHTML = rows.length
    ? '<table>' + rows.map(([k, v]) => `<tr><th>${escHtml(k)}</th><td>${escHtml(v)}</td></tr>`).join('') + '</table>'
    : '<span id="metaPlaceholder">표시할 메타정보 없음</span>';
}

// ── 저장 결과 토스트 ──
function showSaveStatus(msg, ok=true) {
  let el = document.getElementById('_saveToast');
  if (!el) {
    el = document.createElement('div');
    el.id = '_saveToast';
    el.style.cssText = 'position:fixed;bottom:54px;left:50%;transform:translateX(-50%);padding:7px 16px;border-radius:6px;font-size:13px;z-index:99999;pointer-events:none;opacity:0;transition:opacity .25s;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.background = ok ? 'rgba(39,174,96,.93)' : 'rgba(192,57,43,.93)';
  el.style.color = '#fff';
  el.style.opacity = '1';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = '0'; }, ok ? 2200 : 4000);
}

// ── 사진 이름 → EXIF 저장 (3가지 경로 우선순위) ──
//   1) 서버 연동 사진(item.path 있음): 서버가 원본 파일 EXIF만 갱신 (고화질 보존)
//   2) 드래그&드롭 사진(fileHandle 있음): 브라우저가 직접 파일 덮어쓰기
//   3) 둘 다 없음: 메모리 imgSrc EXIF만 갱신 (내보내기 시 포함)
async function savePhotoName(item, newName) {
  // (1) 서버 경로가 있으면 — 서버에 위임 (원본 고화질 그대로, 수정날짜 갱신됨)
  if (item.path && window.__wsSend) {
    const sent = window.__wsSend({ type:'update_name', path:item.path, name:newName });
    if (sent) {
      showSaveStatus('💾 저장 중… ' + item.path.split(/[\\/]/).pop());
      return; // 결과는 서버의 name_saved 메시지에서 표시
    }
    showSaveStatus('🔴 서버 연결 안됨 — 메타데이터 저장 실패', false);
    return;
  }

  // (2)/(3) 메모리 imgSrc(JPEG)에 EXIF 기록
  if (!(item.imgSrc && item.imgSrc.startsWith('data:image/jpeg'))) {
    showSaveStatus('ℹ️ JPEG가 아니어서 메타데이터 저장 안 함');
    return;
  }
  let exifBytes;
  try {
    let old = null;
    try { old = piexif.load(item.imgSrc); } catch(e) { console.warn('piexif.load 무시:', e); }
    const exif = {'0th':{}, 'Exif':{}, 'GPS':{}, '1st':{}, 'thumbnail':null};
    if (old) {
      if (old['GPS']) exif['GPS'] = old['GPS'];
      const ori = old['0th']?.[piexif.ImageIFD.Orientation];
      if (ori !== undefined) exif['0th'][piexif.ImageIFD.Orientation] = ori;
      const dto = old['Exif']?.[piexif.ExifIFD.DateTimeOriginal];
      if (dto !== undefined) exif['Exif'][piexif.ExifIFD.DateTimeOriginal] = dto;
      const dt = old['0th']?.[piexif.ImageIFD.DateTime];
      if (dt !== undefined) exif['0th'][piexif.ImageIFD.DateTime] = dt;
    }
    // ImageDescription은 ASCII 필드 — piexif.js가 한글을 하위바이트만 남겨 깨뜨림(꿀뷰 등에서 깨져 보임)
    // → ASCII일 때만 기록. 한글 이름은 XPTitle에 보존되고, 서버 연결 시엔 서버가 CP949로 기록.
    if (/^[\x00-\x7F]*$/.test(newName)) exif['0th'][piexif.ImageIFD.ImageDescription] = newName;
    const utf16le = [];
    for (let i = 0; i < newName.length; i++) { const c = newName.charCodeAt(i); utf16le.push(c & 0xff, (c >> 8) & 0xff); }
    utf16le.push(0, 0);
    exif['0th'][40091] = utf16le; // XPTitle
    try { exifBytes = piexif.dump(exif); }
    catch(e) { console.warn('dump 재시도(XPTitle 제외):', e); delete exif['0th'][40091]; exifBytes = piexif.dump(exif); }
    let base = item.imgSrc;
    try { base = piexif.remove(item.imgSrc); } catch(e) {}
    item.imgSrc = piexif.insert(exifBytes, base);
    const _mo = item.markerObj || item.mkObj;   // 카카오 판 markerObj / 브이월드 판 mkObj
    if (_mo && 'imgSrc' in _mo) _mo.imgSrc = item.imgSrc;   // 마커 말풍선 사진도 새 EXIF 로
  } catch(e) {
    console.error('EXIF 처리 실패 상세:', e);
    showSaveStatus('❌ EXIF 처리 실패: ' + (e && e.message ? e.message : e), false);
    return;
  }

  // 드래그&드롭 파일 핸들이 있으면 원본 파일에 직접 덮어쓰기
  const fh = item.fileHandle || (item.markerObj || item.mkObj)?.fileHandle;
  if (fh && fh.kind === 'file') {
    try {
      const b64 = item.imgSrc.split(',')[1];
      const bin = atob(b64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const writable = await fh.createWritable();
      await writable.write(new Blob([buf], {type:'image/jpeg'}));
      await writable.close();
      showSaveStatus('✅ 파일 저장됨 · 수정날짜 갱신됨 — ' + fh.name);
    } catch(ex) {
      console.error('파일 직접저장 실패:', ex);
      showSaveStatus('⚠️ 직접저장 실패: ' + ex.message + ' (내보내기로 저장하세요)', false);
    }
  } else {
    showSaveStatus('💾 메타데이터 반영됨 (파일저장: 내보내기로 저장하세요)');
  }
}

// 이름정리 대상 판별: 사용자가 직접 붙인 이름은 그대로 두고,
// 자동 생성된 기본 이름(붙여넣기_*, 사진 파일명, 트랙N/경로 N)만 바꾼다.
function isDefaultName(nm){
  nm = (nm || '').trim();
  if (!nm) return true;
  if (/^붙여넣기_/.test(nm)) return true;                                     // Ctrl+V 붙여넣기 기본명
  if (/\.(jpe?g|png|gif|bmp|webp|heic|heif|tiff?)$/i.test(nm)) return true;   // 사진 파일명
  if (/^트랙\s*\d+$/.test(nm)) return true;                                   // Vmap 기본 트랙명
  if (/^경로\s*\d+$/.test(nm)) return true;                                   // map 기본 트랙명
  return false;
}

function _colShown(k) { return (k === 'num' || k === 'name') ? true : colVis[k] !== false; }

function applyColHeaders() {
  let sum = 0; for (const k of _colOrder) if (_colShown(k)) sum += colW[k];
  if (!sum) sum = 1;
  for (const k of _colOrder) {
    const el = document.getElementById(_colThId[k]); if (!el) continue;
    if (_colShown(k)) { el.style.display = ''; el.style.width = (colW[k] / sum * 100).toFixed(2) + '%'; }
    else el.style.display = 'none';
  }
}

function applyColVis() { applyColHeaders(); renderList(); }

function saveColVis() { if (window.__saveUi) window.__saveUi('colvis', JSON.stringify(colVis)); }

function saveColW() { if (window.__saveUi) window.__saveUi('colw', JSON.stringify(colW)); }

// 지도 이동/확대 시 라이브 갱신 (선택은 객체 기준으로 유지)
function refreshViewFilterList(){
  if(!viewFilterOn)return;
  const sel=new Set([...selectedItems].map(i=>_lastFiltered[i]).filter(Boolean));
  renderList();
  selectedItems.clear();
  _lastFiltered.forEach((it,i)=>{if(sel.has(it))selectedItems.add(i);});
  document.querySelectorAll('#photoTbody tr').forEach((r,i)=>r.classList.toggle('selected',selectedItems.has(i)));
  if(typeof updateTrackHighlights==='function')updateTrackHighlights();
}

// 사진 이미지를 클립보드에 복사 (ClipboardItem 에 Promise 전달 → 사용자 제스처 유지, PNG 변환)
function copyPhotoImageToClipboard(item) {
  const src = item && item.imgSrc;
  if (!src) return;
  try {
    const blobPromise = (async () => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      return await new Promise(r => c.toBlob(r, 'image/png'));
    })();
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })])
      .then(() => window.__setBadge && window.__setBadge(true, '🖼 사진 복사됨 (클립보드)'))
      .catch(err => { console.warn('이미지 클립보드 복사 실패', err); window.__setBadge && window.__setBadge(true, '⚠️ 사진 복사 실패'); });
  } catch (e) { console.warn(e); }
}

// ── 드롭 사진 중복 방지 + 디스크경로 확보 ──
// 이미 영구 삽입된 같은 파일(파일명)이 있으면 true — 재삽입(드래그) 중복을 막는다.
function hasItemByFileName(fileName) {
  const base = String(fileName || '').toLowerCase();
  if (!base) return false;
  return allItems.some(it => it.type === 'photo' && !it._live && (
    (it.path && String(it.path).toLowerCase().split(/[\\/]/).pop() === base) ||
    (it._fname && String(it._fname).toLowerCase() === base)
  ));
}

function requestPathResolve(item, fileName) {
  if (!item || item.path || !fileName) return;
  item._fname = fileName;
  if (!(window.__wsReady && window.__wsReady())) return;
  _pendingPathResolve.push(item);
  window.__wsSend({ type: 'resolve_paths', names: [fileName] });
}

// 서버 응답(resolved_paths) 처리 — 파일명→경로 매핑을 대기 항목에 반영
function applyResolvedPaths(map) {
  const still = [];
  for (const it of _pendingPathResolve) {
    const b = (it._fname || '').toLowerCase();
    if (map && map[b]) { if (!it.path) it.path = map[b]; }
    else still.push(it);
  }
  _pendingPathResolve = still;
}

// ── 사이드바 토글 ──
function openSidebar() {
  const sb = document.getElementById('sidebar');
  if (getComputedStyle(sb).display !== 'none') return;   // 이미 열려 있으면 그대로 유지
  sb.style.display = 'flex';
  document.getElementById('sidebarResizer').style.display = 'block';
  document.getElementById('sidebarOpenBtn').textContent = '◀';
  setTimeout(_mapRelayout, 50);   // 지도 크기 다시 계산 (페이지별 어댑터)
}

function closeSidebar() {
  document.getElementById('sidebar').style.display = 'none';
  document.getElementById('sidebarResizer').style.display = 'none';
  document.getElementById('sidebarOpenBtn').textContent = '▶';
  setTimeout(_mapRelayout, 50);
}

function setLivePreview(imgSrc) {
  openSidebar();
  const img = document.getElementById('previewImg');
  const ph  = document.getElementById('previewPlaceholder');
  img.src = imgSrc; img.style.display = 'block'; ph.style.display = 'none';
  _livePreviewOn = true;
}

function clearLivePreview() {
  if (!_livePreviewOn) return;
  _livePreviewOn = false;
  const img = document.getElementById('previewImg');
  const ph  = document.getElementById('previewPlaceholder');
  img.style.display = 'none'; img.src = '';
  ph.style.display = ''; ph.textContent = '항목을 선택하세요';
}

// ── XPTitle (UTF-16LE) → 문자열 변환 ──
function xpTitleToStr(bytes) {
  if (!bytes || bytes.length < 2) return '';
  let s = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (code === 0) break;
    s += String.fromCharCode(code);
  }
  return s.trim();
}

// EXIF에서 저장된 이름 읽기 (XPTitle → ImageDescription 순)
function readMetaName(exifObj) {
  try {
    const xpRaw = exifObj['0th']?.[40091]; // XPTitle
    if (xpRaw && xpRaw.length > 2) { const n = xpTitleToStr(xpRaw); if (n) return n; }
    const desc = (exifObj['0th']?.[piexif.ImageIFD.ImageDescription] || '').trim();
    if (desc) return desc;
  } catch(e) {}
  return '';
}

// ── 엑셀 선택 삽입 — 서버가 엑셀 선택 셀(파일경로)을 직접 읽어 삽입 ──
//    (클립보드 복사 불필요, 글로벌 키보드 훅 없음 → IME/클립보드 충돌 없음)
// 임시(흐리게 표시된) 객체를 영구 객체로 확정 삽입
function insertLiveObjects() {
  if (window.__promoteLive) window.__promoteLive();
}

// 검색 결과창에서 체크해 둔 파일 경로들 (없으면 빈 배열)
function getCheckedSearchPaths() {
  const modal = document.getElementById('searchResultModal');
  if (!modal || modal.style.display === 'none') return [];
  return [...modal.querySelectorAll('.sr-check')]
    .filter(c => c.checked && c._item && c._item.path).map(c => c._item.path);
}

// 검색 결과에서 체크한 파일들을 서버에서 받아 사이드바에 영구 삽입.
//  임시(live) 객체로 먼저 올라오고 — KMZ 는 브라우저에서 푸는 데 시간이 걸리므로
//  개수가 더 안 늘어날 때까지 기다렸다가 확정한다.
async function insertCheckedSearchItems(paths) {
  if (!(window.__wsReady && window.__wsReady())) {
    alert('탐색기 연동 서버(사진위치표시.py)가 실행 중이어야 합니다.'); return;
  }
  window.__setBadge && window.__setBadge(true, `⬇ ${paths.length}개 삽입 준비 중…`);
  window.__wsSend({ type: 'preview_files', paths });
  const t0 = Date.now();
  let last = -1, stable = 0;
  while (Date.now() - t0 < 20000) {
    await new Promise(r => setTimeout(r, 200));
    const n = allItems.filter(i => i._live).length;
    if (n > 0 && n === last) { if (++stable >= 3) break; }   // 0.6초간 변화 없으면 완료
    else stable = 0;
    last = n;
  }
  if (!allItems.some(i => i._live)) {
    window.__setBadge && window.__setBadge(true, '⚠️ 삽입할 객체를 받지 못했습니다');
    return;
  }
  insertLiveObjects();
}

// 위치로 검색 진행 표시 토글 (서버 search_running 메시지로 제어)
function setSearchRunning(on, msg) {
  const box = document.getElementById('searchRunning');
  if (!box) return;
  if (on) {
    document.getElementById('searchRunningMsg').textContent = msg || '🧭 검색 중…';
    box.classList.add('on');
  } else {
    box.classList.remove('on');
  }
}

// 검색 진행 중인지 (Esc 중단 판정용)
function isSearchRunning() {
  const box = document.getElementById('searchRunning');
  return !!(box && box.classList.contains('on'));
}

// 중단 요청 — 서버에 검색 중단 신호 (버튼 / Esc 공용)
function cancelRunningSearch() {
  if (!isSearchRunning()) return false;
  window.__wsSend && window.__wsSend({ type: 'cancel_search' });
  document.getElementById('searchRunningMsg').textContent = '⏹ 중단하는 중…';
  return true;
}

// 메타색인 진행 표시
function setReindexRunning(on, msg) {
  const box = document.getElementById('reindexStatus');
  if (!box) return;
  if (on) {
    document.getElementById('reindexMsg').textContent = msg || '🗂 색인 중…';
    box.style.display = 'inline-flex';
  } else {
    box.style.display = 'none';
  }
}

// 검색 결과에서 체크된 항목들을 지정한 폴더에 복사 저장 (서버가 폴더 선택창 띄움)
function saveSearchItems(sel) {
  const paths = sel.map(it => it.path).filter(Boolean);
  if (!paths.length) { alert('저장할 파일 경로가 없습니다.'); return; }
  window.__wsSend({ type: 'save_files_to_folder', paths });
  window.__setBadge && window.__setBadge(true, `💾 ${paths.length}개 — 저장 폴더 선택 중…`);
}

function _jusoKakaoOnce(api, q) {
  return new Promise(resolve => {
    try {
      const S = kakao.maps.services;
      const done = (res, st) => resolve(st === S.Status.OK && res ? res : []);
      if (api === 'address') new S.Geocoder().addressSearch(q, done, { size: 30 });
      else new S.Places().keywordSearch(q, done, { size: 15 });
    } catch (e) { resolve([]); }
  });
}

function _jusoTier(d) {
  const s = d.addr + '|' + d.road;
  const i = JUSO_TIERS.findIndex(t => t.names.some(n => s.includes(n)));
  return i < 0 ? JUSO_TIERS.length : i;
}

async function _jusoCollect(api, q) {
  // 입력값에 이미 그 지역명이 들어있으면 접두어 검색은 생략
  const qs = JUSO_TIERS.filter(t => !t.names.some(n => q.includes(n))).map(t => t.prefix + ' ' + q);
  qs.push(q);
  const all = (await Promise.all(qs.map(x => _jusoKakaoOnce(api, x)))).flat();
  const seen = new Set(), list = [];
  for (const r of all) {
    const d = {
      name: r.place_name || '',
      addr: sanJoin(r.address_name || ''),
      road: r.road_address_name || (r.road_address && r.road_address.address_name) || '',
      lat: parseFloat(r.y), lng: parseFloat(r.x),
      atype: r.address_type || ''   // REGION = 리·동만 (필지 아님 → 토지 경계 안 그림)
    };
    if (!isFinite(d.lat) || !isFinite(d.lng)) continue;
    const k = d.name + '|' + d.addr + '|' + r.x + '|' + r.y;
    if (seen.has(k)) continue;
    seen.add(k); list.push(d);
  }
  list.forEach((d, i) => { d.tier = _jusoTier(d); d._i = i; });
  return list.sort((a, b) => a.tier - b.tier || a._i - b._i);
}

// → { list:[{name,addr,road,lat,lng,tier}], isAddr }  (카카오 SDK 가 없으면 null)
async function jusoSearch(q) {
  if (!(window.kakao && kakao.maps && kakao.maps.services)) return null;
  let list = await _jusoCollect('address', q);
  if (list.length) return { list, isAddr: true };
  list = await _jusoCollect('keyword', q);
  return { list, isAddr: false };
}

function jusoClosePicker() { const b = document.getElementById('jusoPick'); if (b) b.remove(); }

// 결과가 여러 곳이면 검색창 아래에 목록 표시 (1번이 이미 선택된 상태). 행 클릭 = 그 위치로 이동
function jusoShowPicker(anchorEl, res, onPick) {
  jusoClosePicker();
  const list = res.list.slice(0, 30);
  if (list.length <= 1) return;
  const r = anchorEl.getBoundingClientRect();
  const box = document.createElement('div');
  box.id = 'jusoPick';
  box.style.cssText = `position:fixed;left:${r.left}px;top:${r.bottom + 4}px;z-index:100001;background:#fff;border:1px solid #bbb;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.3);width:360px;max-width:90vw;max-height:60vh;display:flex;flex-direction:column;font-size:12px;`;
  const hdr = document.createElement('div');
  hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-bottom:1px solid #e0e0e0;background:#f5f9fc;border-radius:6px 6px 0 0;';
  hdr.innerHTML = `<b>검색결과 ${res.list.length}곳 <span style="font-weight:normal;color:#888;">(장수군→전북→기타 순)</span></b>`;
  const x = document.createElement('button');
  x.textContent = '✕';
  x.style.cssText = 'border:none;background:none;font-size:15px;cursor:pointer;line-height:1;';
  x.onclick = jusoClosePicker;
  hdr.appendChild(x);
  const ul = document.createElement('div');
  ul.style.cssText = 'overflow:auto;flex:1;min-height:0;';
  const colors = ['#c0392b', '#2471a3'];
  const rows = list.map((d, i) => {
    const row = document.createElement('div');
    row.style.cssText = 'padding:5px 10px;cursor:pointer;border-bottom:1px solid #f0f0f0;line-height:1.4;';
    const t = JUSO_TIERS[d.tier];
    const badge = t ? `<span style="display:inline-block;padding:0 4px;margin-right:4px;border-radius:3px;background:${colors[d.tier] || '#777'};color:#fff;font-size:11px;">${t.label}</span>` : '';
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const main = res.isAddr ? esc(d.addr || d.road) : `<b>${esc(d.name)}</b>`;
    const sub  = res.isAddr ? (d.road && d.addr ? esc(d.road) : '') : esc(d.addr || d.road);
    row.innerHTML = `${i + 1}. ${badge}${main}` + (sub ? `<div style="color:#888;font-size:11px;padding-left:14px;">${sub}</div>` : '');
    row.onclick = () => { select(i); onPick(d); };
    row.onmouseenter = () => { if (row.dataset.sel !== '1') row.style.background = '#f3f7fb'; };
    row.onmouseleave = () => { if (row.dataset.sel !== '1') row.style.background = ''; };
    ul.appendChild(row);
    return row;
  });
  function select(i) {
    rows.forEach((rw, j) => { rw.dataset.sel = j === i ? '1' : ''; rw.style.background = j === i ? '#dbeafe' : ''; });
  }
  select(0);
  box.appendChild(hdr); box.appendChild(ul);
  document.body.appendChild(box);
}

// ── 로드뷰 창 + 보는 위치·방향 표시 (2026-12-24, 웹캐드 js/map.js RV 와 같은 방식) ──
//  우리가 연 별도 창에 카카오 로드뷰를 직접 띄워(카카오 JS 키) 위치·방향을 받는다 → 지도에 노란 점 + 부채꼴.
//  로드뷰에서 옮기거나 돌리면 따라오고, 창을 닫으면 없어진다. 지도 화면은 옮기지 않는다. 같은 창을 다시 쓴다.
//  로드뷰 도구를 못 받으면 예전처럼 카카오지도 사이트(위치 표시는 안 됨).
//  페이지 어댑터: _rvMarkPut(el, lat, lng) → {move(lat,lng), remove()}  (el = 크기 0 상자, 지점이 원점)
const _rvName = 'jtyRoadview' + Date.now().toString(36);   // 새로고침한 지도가 예전 창을 잡지 않게
let _rvNo = 0;
let _rv = null;   // { win, at:[lat,lng], pan: 북쪽에서 시계 방향 도, next:[lat,lng], go, site, mark, el }
function _rvOpen() { try { return !!(_rv && _rv.win && !_rv.win.closed); } catch(e) { return false; } }
function _rvEnd() {
  if (!_rv) return;
  clearInterval(_rv.tm); _rvMarkOff(_rv); _rv = null;
}
function _rvMarkOff(me) { if (me.mark) { try { me.mark.remove(); } catch(e){} me.mark = null; me.el = null; } }
function _rvMarkDraw(me) {
  if (!me.at) return;
  if (!me.mark) {
    const el = document.createElement('div');
    el.className = 'jtyRvMark';
    el.style.cssText = 'position:relative;width:0;height:0;pointer-events:none;';
    // 부채꼴은 위(북)를 보게 그리고 pan 만큼 돌린다 — 반지름 46, 좌우 0.55 라디안(웹캐드와 같음)
    el.innerHTML = '<svg width="100" height="100" viewBox="-50 -50 100 100" style="position:absolute;left:-50px;top:-50px;max-width:none;pointer-events:none;">'
      + '<path d="M0 0L-24.04 -39.21A46 46 0 0 1 24.04 -39.21Z" fill="rgba(255,196,0,.45)" stroke="#7a4b00" stroke-width="1.5" stroke-linejoin="round"/>'
      + '<circle r="9.5" fill="#7a4b00"/><circle r="8.75" fill="#fff"/><circle r="6.5" fill="#ffc400"/></svg>';
    me.el = el; me.mark = _rvMarkPut(el, me.at[0], me.at[1]);
  } else me.mark.move(me.at[0], me.at[1]);
  me.el.querySelector('path').setAttribute('transform', 'rotate(' + me.pan + ')');
}
// 카카오지도 사이트 주소(스카이뷰 + 로드뷰) — link/roadview 는 스카이뷰 지정이 안 되어 주소를 직접 만든다
function _rvSiteUrl(lat, lng, done) {
  let ux = '', uy = '';   // 카카오 내부좌표(WCONGNAMUL)
  try {
    const co = new kakao.maps.LatLng(lat, lng).toCoords();
    if (co.getX) { ux = Math.round(co.getX()); uy = Math.round(co.getY()); }
    else { const mm = String(co).match(/-?\d+\.?\d*/g); if (mm) { ux = Math.round(+mm[0]); uy = Math.round(+mm[1]); } }
  } catch(e){}
  if (ux === '') { done(`https://map.kakao.com/link/roadview/${lat},${lng}`); return; }   // 카카오 도구가 없을 때
  const base = `map_type=TYPE_SKYVIEW&map_hybrid=true&urlLevel=3&urlX=${ux}&urlY=${uy}`;
  try {
    new kakao.maps.RoadviewClient().getNearestPanoId(new kakao.maps.LatLng(lat, lng), 50, id => done(id != null
      ? `https://map.kakao.com/?${base}&map_attribute=ROADVIEW&panoid=${id}&pan=0&tilt=0&zoom=0` : `https://map.kakao.com/?${base}`));
  } catch(e) { done(`https://map.kakao.com/?${base}`); }
}
// 로드뷰 모드(웹캐드 ROAD 명령처럼): 버튼이 켜져 있는 동안 파란 선 = 로드뷰가 있는 구간, 지도를 클릭할 때마다 로드뷰가 그리로 옮겨 간다.
//  끝내기 = 버튼 다시 누르기 · Esc. 끝내도 로드뷰 창이 열려 있으면 노란 점은 남는다. 어댑터: _rvLinesShow(on)
function startRoadviewPick() {
  if (!_mapReady()) return;
  if (roadviewPickMode) { stopRoadviewPick(); return; }   // 다시 누르면 끝
  if (locPickMode) { stopLocationPick(); clearLocationPick(false); }
  roadviewPickMode = true;
  _setMapCursor('crosshair');
  const b = document.getElementById('roadviewBtn');
  if (b) { b.style.background = '#2d6cdf'; b.style.color = '#fff'; }
  try { _rvLinesShow(true); } catch(e) { console.warn('로드뷰 구간 표시 실패', e); }
  showSaveStatus('📷 파란 선 = 로드뷰가 있는 구간. 볼 곳을 클릭하세요 — 계속 클릭해 옮길 수 있습니다 (끝내기 = Esc 또는 버튼)');
}
function stopRoadviewPick() {
  if (!roadviewPickMode) return;
  roadviewPickMode = false;
  _setMapCursor('');
  const b = document.getElementById('roadviewBtn');
  if (b) { b.style.background = ''; b.style.color = ''; }
  try { _rvLinesShow(false); } catch(e){}
}
// 지도 클릭을 로드뷰가 가져가는가 — 그사이 다른 도구를 켰으면 로드뷰 모드를 끝내고 그 도구에 넘긴다
function roadviewPick(lat, lng) {
  if (!roadviewPickMode) return false;
  if (_isDrawing() || eraseMode || areaMode || textMode || textMovePending || locPickMode) { stopRoadviewPick(); return false; }
  openRoadview(lat, lng);
  return true;
}
function openRoadview(lat, lng) {
  lat = +lat; lng = +lng;
  if (_rvOpen()) {
    const me = _rv; me.next = [lat, lng];
    if (!me.site) {
      if (me.go) me.go(lat, lng);   // 아직 여는 중이면 열린 뒤 me.next 로 간다
      try { me.win.focus(); } catch(e){}
      return;
    }
    try { me.win.close(); } catch(e){}   // 지난번에 카카오 사이트로 넘어간 창 → 닫고 직접 띄우기를 다시 해 본다
  }
  _rvEnd();
  const w = Math.min(1200, screen.availWidth - 80), h = Math.min(800, screen.availHeight - 80);
  const win = window.open('', _rvName + '_' + (++_rvNo), 'popup=yes,width=' + w + ',height=' + h
    + ',left=' + Math.round((screen.availLeft || 0) + screen.availWidth - w - 20) + ',top=' + Math.round((screen.availTop || 0) + 30));
  if (!win) { alert('팝업이 차단되었습니다. 팝업 허용 후 다시 시도하세요.'); return; }
  const me = _rv = { win, at: null, pan: 0, next: [lat, lng] };
  me.tm = setInterval(() => { if (_rv === me && !_rvOpen()) _rvEnd(); }, 400);
  try { win.focus(); } catch(e){}
  _rvStart(me).catch(e => {
    if (_rv !== me || !_rvOpen()) return;
    console.warn('로드뷰 직접 띄우기 실패', e);
    me.go = null; me.site = true; me.at = null; _rvMarkOff(me);
    showSaveStatus('로드뷰를 직접 띄우지 못해 카카오지도로 엽니다 — 보는 위치는 표시되지 않습니다 (' + (e.message || e) + '). 지도를 다시 클릭하면 한 번 더 해 봅니다', false);
    _rvSiteUrl(me.next[0], me.next[1], u => { try { win.location.href = u; } catch(x){} });
  });
}
async function _rvStart(me) {
  const win = me.win, d = win.document;
  const wait = p => Promise.race([p, new Promise((r, j) => setTimeout(() => j(new Error('시간 초과')), 25000))]);   // 느린 망에서 너무 일찍 포기하지 않게
  d.open();
  d.write('<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>로드뷰</title><style>html,body{margin:0;height:100%;background:#222;font:14px "맑은 고딕",sans-serif}#rv{width:100%;height:100%}'
    + '#msg{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9;background:#000c;color:#fff;padding:8px 14px;border-radius:4px;white-space:nowrap}#msg:empty{display:none}'
    + '#site{position:fixed;left:10px;top:10px;z-index:9;height:30px;padding:0 12px;border:0;border-radius:4px;background:#fffd;cursor:pointer}</style></head><body><div id="rv"></div><div id="msg">로드뷰 여는 중…</div>'
    + '<button id="site" title="지금 보는 자리를 카카오지도 사이트(스카이뷰+로드뷰)로 엽니다 — 예전 촬영 사진 등">카카오맵에서 보기</button></body></html>');
  d.close();
  const msg = t => { const m = d.getElementById('msg'); if (m) m.textContent = t || ''; };
  await wait(new Promise((r, j) => {
    const s = d.createElement('script');
    s.onload = r; s.onerror = () => j(new Error('카카오 도구를 받지 못함'));
    s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey=' + encodeURIComponent(_htmKakaoKey());
    d.head.appendChild(s);
  }));
  await wait(new Promise(r => win.kakao.maps.load(r)));
  if (_rv !== me) return;
  const k = win.kakao.maps, rv = new k.Roadview(d.getElementById('rv')), cl = new k.RoadviewClient();
  const upd = () => {
    if (_rv !== me) return;
    const p = rv.getPosition(), v = rv.getViewpoint();
    if (p) me.at = [p.getLat(), p.getLng()];
    if (v && isFinite(v.pan)) me.pan = +v.pan;
    _rvMarkDraw(me);
  };
  ['init', 'position_changed', 'viewpoint_changed'].forEach(n => k.event.addListener(rv, n, upd));
  win.addEventListener('resize', () => rv.relayout());
  d.getElementById('site').onclick = () => {
    const a = me.at || me.next, w2 = win.open('about:blank', '_blank');   // 창은 누른 순간 열어야 안 막힌다
    if (w2) _rvSiteUrl(a[0], a[1], u => { w2.location.href = u; });
  };
  let n = 0;
  me.go = (lat, lng) => {
    const q = ++n, p = new k.LatLng(lat, lng);
    const find = R => cl.getNearestPanoId(p, R, id => {
      if (q !== n || _rv !== me) return;
      if (id) { msg(''); rv.setPanoId(id, p); return; }
      if (R < 200) { find(200); return; }
      msg('이 자리 둘레 200m 안에 로드뷰가 없습니다');
      showSaveStatus('이 자리 둘레 200m 안에 로드뷰가 없습니다', false);
    });
    find(50);
  };
  me.go(me.next[0], me.next[1]);
}
window.addEventListener('pagehide', () => { try { if (_rvOpen()) _rv.win.close(); } catch(e){} });

function startLocationPick() {
  if (!(window.__wsReady && window.__wsReady())) {
    alert('탐색기 연동 서버(사진위치표시.py)가 실행 중이어야 합니다.'); return;
  }
  setSearchRunning(false);   // 이전 검색의 '중단하는 중…' 표시가 남아 있으면 지운다
  if (!_mapReady()) return;
  if (roadviewPickMode) stopRoadviewPick();
  clearLocationPick(false);     // 이전 검색 원 제거
  locPickMode = 'center';
  _setMapCursor('crosshair');
  const b = document.getElementById('kmzNearBtn');
  if (b) { b.style.background = '#2d6cdf'; b.style.color = '#fff'; }
  showSaveStatus('🧭 검색 중심점을 지도에서 클릭하세요 (Esc=취소)');
}

function _saveTextPref(key, val) {
  try { window.__saveUi && window.__saveUi(key, val); } catch (e) {}
}

// ── 문자 크기 (2026-11-17) ──
//  화면 고정 문자(지도에서 넣는 메모)도 크기를 고를 수 있다 — 확대·축소해도 화면에서 그 px 그대로.
//  저장은 높이 칸(h)에 음수로: h = -px (13px 는 예전처럼 0). h > 0 = CAD 문자(지도 실거리 m)는 그대로.
//  → KMZ·HTM 형식이 안 바뀌고, 예전 판·휴대폰판은 h ≤ 0 을 13px 로 읽는다.
let textLastPx = 13;   // 마지막에 쓴 크기 — __saveUi 'text_px', 페이지 applyUi 가 되읽음
function _textPxOf(h) { h = Number(h) || 0; return h < 0 ? Math.min(200, Math.max(6, -h)) : 13; }
// 입력창의 크기 칸 — CAD 문자는 높이(m)만 보여 주고, 아니면 px 숫자칸. 돌려주는 함수 = 저장할 h
function _textSizeUi(hUnit, h0, isEdit) {
  if (h0 > 0) {
    hUnit.textContent = 'CAD 문자 ' + h0 + 'm';
    hUnit.title = '캐드에서 온 문자 — 지도 실거리 높이라 확대·축소에 따라 커지고 작아집니다';
    return () => h0;
  }
  hUnit.innerHTML = '크기 <input type="number" min="6" max="200" step="1" style="width:46px;font-size:12px;padding:1px 2px;"> px';
  hUnit.title = '화면 글자 크기(px) — 확대·축소해도 화면에서 이 크기 그대로';
  const inp = hUnit.querySelector('input');
  inp.value = isEdit ? _textPxOf(h0) : textLastPx;
  return () => {
    let v = Math.round(Number(inp.value));
    if (!(v >= 6)) v = v > 0 ? 6 : 13;
    if (v > 200) v = 200;
    if (v !== textLastPx) { textLastPx = v; _saveTextPref('text_px', String(v)); }
    return v === 13 ? 0 : -v;
  };
}

function _applyTextBox(ta) {
  const m = /^(\d+)x(\d+)$/.exec(textBoxSize || '');
  if (m) { ta.style.width = m[1] + 'px'; ta.style.height = m[2] + 'px'; }
}

function _saveTextBox(ta) {
  if (!ta || !ta.style.height) return;            // 끌어서 바꾼 적이 없으면 기본 크기 유지
  const w = Math.max(80, parseInt(ta.style.width) || 0), h = Math.max(30, parseInt(ta.style.height) || 0);
  const v = w + 'x' + h;
  if (v !== textBoxSize) { textBoxSize = v; _saveTextPref('text_box', v); }
}

function _updateEraseUndoBtn() {
  const b = document.getElementById('eraseUndoBtn');
  if (b) b.style.display = (eraseMode && eraseHistory.length) ? '' : 'none';
}

function _eraseRectEl() {
  if (!_eraseRect) {
    _eraseRect = document.createElement('div');
    _eraseRect.style.cssText = 'position:fixed;z-index:9998;display:none;pointer-events:none;'
      + 'border:2px dashed #e53935;background:rgba(229,57,53,0.12);border-radius:2px;';
    document.body.appendChild(_eraseRect);
  }
  return _eraseRect;
}

// 우클릭 '선택' — 그 선의 사이드바 항목을 선택(강조). 이후 툴바 색상/두께로 변경 가능.
function selectItemInSidebar(item){
  if(!item)return;
  openSidebar();
  let filtered=getFilteredItems();
  if(filtered.indexOf(item)<0){
    // 현재 필터에 안 보이면 '전체'로 전환
    currentFilter='all';
    document.querySelectorAll('.ftab').forEach(b=>b.classList.toggle('active',b.dataset.f==='all'));
    filtered=getFilteredItems();
  }
  const idx=filtered.indexOf(item);
  if(idx<0)return;
  selectedItems.clear(); selectedItems.add(idx); anchorIdx=idx; lastClickedIdx=idx;
  renderList();
  selectFilteredItem(idx);
  updateTrackHighlights();
  const rows=document.querySelectorAll('#photoTbody tr'); if(rows[idx])rows[idx].scrollIntoView({block:'nearest'});
}

function hideColorPalette(){ const p=document.getElementById('colorPalette'); if(p)p.classList.remove('show'); _paletteOnPick=null; }

function openColorPalette(anchorEl, onPick){
  const p=document.getElementById('colorPalette'); if(!p)return;
  _paletteOnPick = onPick;
  p.classList.add('show');   // 크기를 알아야 위치잡음 → 먼저 표시
  const r = anchorEl.getBoundingClientRect();
  const pw = p.offsetWidth||230, ph = p.offsetHeight||90;
  let left = Math.min(r.left, window.innerWidth - pw - 8);
  let top  = r.bottom + 4; if (top + ph > window.innerHeight) top = r.top - ph - 4;
  p.style.left = Math.max(8,left)+'px'; p.style.top = Math.max(8,top)+'px';
}

// 📁 버튼 — 임시트랙 저장폴더 지정/변경
function setTempTrackDir(){
  if(!(window.__wsReady&&window.__wsReady())){
    alert('임시트랙 저장폴더는 PC 프로그램(사진위치표시)과 연결된 상태에서 지정할 수 있습니다.');return;}
  if(window.__setBadge)window.__setBadge(true,'📁 임시트랙 저장폴더 선택...');
  window.__wsSend({type:'set_temp_track_dir'});
}

// ══════════════════════════════════════════════════
//  KMZ→HTM 변환본(내보내기 htm) 읽기
//  이 프로그램이 만든 단독 실행 htm 은 데이터가 JSON 배열로 박혀 있다:
//    var LINES=[{c,o,w,p:[[[lat,lng],..],..],z,n}] 선(멀티파트, n=이름)
//    var POLYS=[{c,o,w,fc,fo,p:[링..],z,n}]        면(첫 링=외곽, 나머지=구멍, n=이름)
//    var TEXTS=[[lat,lng,글자,회전,색,높이m,ax,ay]] CAD 문자
//    var MARKERS=[[lat,lng,이름]] / var PHOTOS=[[lat,lng,이름,dataURI]]
//  dmap/캐드 htm(linePathN 방식)과 형식이 다르므로 이쪽을 먼저 시도한다.
// ══════════════════════════════════════════════════
// var NAME=[ ... ]; 배열을 통째로 떼어내 JSON 으로 파싱 (문자열 안의 대괄호 무시)
function _htmGrabArray(src,name){
  const m=new RegExp('var\\s+'+name+'\\s*=\\s*\\[').exec(src);
  if(!m)return null;
  const start=m.index+m[0].length-1;   // '[' 위치
  let depth=0,inStr=false,q='';
  for(let j=start;j<src.length;j++){
    const ch=src[j];
    if(inStr){ if(ch==='\\'){j++;continue;} if(ch===q)inStr=false; continue; }
    if(ch==='"'||ch==="'"){inStr=true;q=ch;continue;}
    if(ch==='[')depth++;
    else if(ch===']'){ depth--; if(depth===0){ try{return JSON.parse(src.slice(start,j+1));}catch(e){return null;} } }
  }
  return null;
}

// DirectoryReader.readEntries 는 한 번에 100개까지만 준다 → 빈 배열이 올 때까지 반복
function _dropReadAll(reader){
  return new Promise(res=>{
    const out=[];
    const step=()=>reader.readEntries(ents=>{
      if(!ents.length)return res(out);
      out.push(...ents);step();
    },()=>res(out));
    step();
  });
}

// entry(webkitGetAsEntry) 재귀 스캔 — {file, dir} 수집. dir 은 드롭한 폴더 기준 상대경로.
async function _dropScan(entry,dirPath,out,stat){
  if(!entry)return;
  if(entry.isFile){
    stat.seen++;
    if(!DROP_EXT.test(entry.name)){stat.skip++;return;}
    const f=await new Promise(r=>{try{entry.file(r,()=>r(null));}catch(_){r(null);}});
    if(f)out.push({file:f,dir:dirPath,handle:null});else stat.fail++;
  }else if(entry.isDirectory){
    const sub=dirPath?dirPath+'/'+entry.name:entry.name;
    const ents=await _dropReadAll(entry.createReader());
    for(const c of ents)await _dropScan(c,sub,out,stat);
  }
}

// FileSystemHandle 재귀 스캔 — 드롭 이벤트가 끝난 뒤에도 유효해서 entry 방식보다 안정적이다.
// (entry 는 하위폴더를 읽는 도중 무효화돼 파일이 0개로 나오는 경우가 있었다)
async function _dropScanHandle(h,dirPath,out,stat){
  if(!h)return;
  if(h.kind==='file'){
    stat.seen++;
    if(!DROP_EXT.test(h.name)){stat.skip++;return;}
    try{out.push({file:await h.getFile(),dir:dirPath,handle:h});}catch(_){stat.fail++;}
  }else if(h.kind==='directory'){
    const sub=dirPath?dirPath+'/'+h.name:h.name;
    try{for await(const c of h.values())await _dropScanHandle(c,sub,out,stat);}catch(_){stat.fail++;}
  }
}

// 폴더가 여러 개(하위폴더 포함)일 때 어떤 폴더를 삽입할지 고르는 창
function _dropPickFolders(groups){
  return new Promise(resolve=>{
    const keys=[...groups.keys()].sort();
    const total=keys.reduce((s,k)=>s+groups.get(k).length,0);
    const ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100000;display:flex;align-items:center;justify-content:center;';
    const box=document.createElement('div');
    box.style.cssText='background:#fff;border-radius:8px;padding:16px 18px;min-width:380px;max-width:min(680px,92vw);max-height:80vh;display:flex;flex-direction:column;font-size:14px;color:#222;box-shadow:0 8px 30px rgba(0,0,0,.35);';
    const head=document.createElement('div');
    head.innerHTML='<div style="font-weight:700;margin-bottom:4px;">📁 삽입할 폴더 선택</div>'
      +'<div style="color:#666;margin-bottom:10px;">하위 폴더에도 파일이 있습니다. 삽입할 폴더를 고르세요 (전체 '+total+'개)</div>';
    const list=document.createElement('div');
    list.style.cssText='overflow:auto;flex:1;border:1px solid #ddd;border-radius:6px;padding:8px;margin-bottom:10px;';
    const boxes=[];
    keys.forEach(k=>{
      const lab=document.createElement('label');
      lab.style.cssText='display:flex;align-items:center;gap:8px;padding:4px 2px;cursor:pointer;';
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=true;cb.value=k;
      const sp=document.createElement('span');
      sp.style.cssText='flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      sp.textContent=k||'(드롭한 파일)';sp.title=k;
      const cnt=document.createElement('span');cnt.style.cssText='color:#888;white-space:nowrap;';
      cnt.textContent=groups.get(k).length+'개';
      lab.append(cb,sp,cnt);list.appendChild(lab);boxes.push(cb);
    });
    const btns=document.createElement('div');
    btns.style.cssText='display:flex;gap:6px;justify-content:flex-end;';
    const mk=(txt,primary)=>{const b=document.createElement('button');b.textContent=txt;
      b.style.cssText='padding:6px 14px;border-radius:5px;cursor:pointer;border:1px solid '
        +(primary?'#2d6cdf;background:#2d6cdf;color:#fff':'#ccc;background:#f7f7f7;color:#333');
      return b;};
    const bAll=mk('전체선택'),bNone=mk('전체해제'),bCancel=mk('취소'),bOk=mk('삽입',true);
    bAll.style.marginRight='auto';
    bAll.onclick=()=>boxes.forEach(c=>c.checked=true);
    bNone.onclick=()=>boxes.forEach(c=>c.checked=false);
    const close=v=>{document.removeEventListener('keydown',onKey,true);ov.remove();resolve(v);};
    bCancel.onclick=()=>close(null);
    bOk.onclick=()=>close(boxes.filter(c=>c.checked).map(c=>c.value));
    const onKey=ev=>{if(ev.key==='Escape'){ev.stopPropagation();close(null);}};
    document.addEventListener('keydown',onKey,true);
    ov.addEventListener('click',ev=>{if(ev.target===ov)close(null);});
    btns.append(bAll,bNone,bCancel,bOk);
    box.append(head,list,btns);ov.appendChild(box);document.body.appendChild(ov);
    bOk.focus();
  });
}

// 드롭된 entry 들을 스캔해 실제로 삽입할 File 목록을 만든다.
// 주의: DataTransfer 는 이벤트가 끝나면 무효 → 스캔(파일 확보)을 먼저 끝내고 나서 선택창을 띄운다.
async function collectDroppedFolderFiles(entries,handlePromises){
  let out=[];const stat={seen:0,skip:0,fail:0};
  for(let i=0;i<entries.length;i++){
    const en=entries[i];
    let h=null;
    try{h=(handlePromises&&handlePromises[i])?await handlePromises[i]:null;}catch(_){h=null;}
    if(h&&h.kind)await _dropScanHandle(h,'',out,stat);
    else await _dropScan(en,'',out,stat);
  }
  // 핸들 방식이 실패했으면(권한 등) entry 방식으로 한 번 더
  if(!out.length&&entries.some(en=>en)){
    const st2={seen:0,skip:0,fail:0};
    for(const en of entries)await _dropScan(en,'',out,st2);
    stat.seen+=st2.seen;stat.skip+=st2.skip;stat.fail+=st2.fail;
  }
  const groups=new Map();
  out.forEach(o=>{if(!groups.has(o.dir))groups.set(o.dir,[]);groups.get(o.dir).push(o);});
  if(!groups.size){
    alert('폴더 안에 지도에 표시할 수 있는 파일이 없습니다.\n\n'
      +`검사한 파일 ${stat.seen}개 / 지원하지 않는 형식 ${stat.skip}개 / 읽기 실패 ${stat.fail}개\n`
      +'읽기 실패가 있으면 클라우드(드롭박스·원드라이브) 온라인 전용 파일일 수 있습니다.\n'
      +'해당 폴더를 "로컬에 항상 유지"로 내려받은 뒤 다시 시도하세요.');
    return [];
  }
  if(groups.size>1){
    const sel=await _dropPickFolders(groups);
    if(!sel||!sel.length)return [];
    const set=new Set(sel);
    out=out.filter(o=>set.has(o.dir));
  }
  return out;
}

// ══════════════════════════════════════════════════
//  KMZ 로딩
// ══════════════════════════════════════════════════
// .bgpx(이진 GPX, 'Bgpx' 헤더) → GPX 텍스트. 사진위치표시.py 의 _bgpx_track · img/gdrive.js 와 같은 해석
//  (역분석 — 2026-10-01 실제 파일 22개로 검증: 끝까지 어긋남 없이 읽힘).
//  'Bgpx' + 파일크기(4, 빅엔디언) + 가변정수 머리말 + 문자열 2개(트랙 이름 'Track 2026-08-03 13:10', 종류 '기본 트랙') 뒤
//  가변정수 [기준시각, 0, 1, 점수, 사진수?, 1, 점수, 위도, 경도, 고도, 시각] 다음 점마다 차분 [?, d위도, d경도, d고도, d시각].
//  머리말: 새 형식 [2, 0, 1](3개), 2023년 무렵 옛 형식 [0](1개) — 나머지 구조는 같다(2026-10-04 track20231114_613.bgpx 로 확인).
//  → 새 형식 → 옛 형식 순으로 읽어 보고 좌표가 정상인 쪽을 쓴다.
//  그 뒤에 사진 웨이포인트(좌표 + '20260803_132101.jpg' 같은 이름) 구역이 있으나 여기선 읽지 않는다.
//  가변정수 = 큰 쪽부터 7비트씩, 0x80 이어짐. 부호 있는 값(좌표·차분)은 첫 바이트 0x40 이 음수,
//  부호 없는 값(헤더의 개수·시각)은 첫 바이트 7비트를 다 쓴다(8192점 넘는 파일에서 차이가 난다).
//  위경도 1e-7 도, 고도 0.1 m, 시각 = 2020-01-01 UTC 부터 초.
function _bgpxToGpx(u8){
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const T0=Date.UTC(2020,0,1)/1000;
  const pt=(la,lo,el,t)=>`<trkpt lat="${(la/1e7).toFixed(7)}" lon="${(lo/1e7).toFixed(7)}"><ele>${(el/10).toFixed(1)}</ele><time>${new Date((T0+t)*1000).toISOString().replace('.000Z','Z')}</time></trkpt>`;
  const parse=prefix=>{            // prefix = 이름 앞 가변정수 개수 (새 형식 3, 옛 형식 1)
    let pos=8;
    const vlq=(signed=true)=>{
      if(pos>=u8.length)throw new RangeError('bgpx 끝');
      let b=u8[pos++];const neg=signed&&(b&0x40);let v=b&(signed?0x3f:0x7f);
      while(b&0x80){if(pos>=u8.length)throw new RangeError('bgpx 끝');b=u8[pos++];v=v*128+(b&0x7f);}
      return neg?-v:v;
    };
    const str=()=>{const n=vlq(false);if(n>200)throw new Error('이름 길이 이상');const s=new TextDecoder('utf-8',{fatal:true}).decode(u8.subarray(pos,pos+n));pos+=n;return s;};
    let name='';const pts=[];
    try{
      for(let p=0;p<prefix;p++)vlq(false);
      name=str();str();                                    // 트랙 이름 + 종류
      const h=[];for(let i=0;i<11;i++)h.push(vlq(i>=7));   // 앞 7개(시각·개수)는 부호 없음
      let [n,lat,lon,ele,t]=[h[3],h[7],h[8],h[9],h[10]];
      if(!n||Math.abs(lat)>9e8||Math.abs(lon)>18e8||(!lat&&!lon))return null;
      pts.push(pt(lat,lon,ele,t));
      for(let k=1;k<n;k++){
        const r=[vlq(),vlq(),vlq(),vlq(),vlq()];
        lat+=r[1];lon+=r[2];ele+=r[3];t+=r[4];
        pts.push(pt(lat,lon,ele,t));
      }
    }catch(e){if(!(e instanceof RangeError))return null;}   // 잘린 파일 — 읽은 데까지만
    return pts.length?{name,pts}:null;
  };
  const r=parse(3)||parse(1)||parse(2);
  if(!r)throw new Error('bgpx 형식을 읽지 못했습니다');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="bgpx" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${esc(r.name||'트랙')}</name><trkseg>\n${r.pts.join('\n')}\n</trkseg></trk>\n</gpx>\n`;
}

// ── 사진 위치·촬영일 보조 읽기 (2026-10-04) ──
// piexif 는 JPEG 전용이고 삼성·아이폰의 큰 MakerNote, XMP 에 든 위치를 놓친다(휴대폰판 readPhotoMetaFallback 과 같은 이유).
// piexif 가 못 읽으면 원본 File 을 exifr 로 다시 읽는다. dataURL 말고 원본 File/Blob 을 넘길 것(청크 단위로 읽음).
async function _exifrMeta(file){
  const out={lat:null,lng:null,date:''};
  if(typeof exifr==='undefined')return out;
  try{
    const ex=await exifr.parse(file,{gps:true,xmp:true,tiff:true,exif:true}).catch(()=>null);
    let la=ex&&ex.latitude,lo=ex&&ex.longitude;
    if(!isFinite(la)||!isFinite(lo)){const g=await exifr.gps(file).catch(()=>null);if(g){la=g.latitude;lo=g.longitude;}}
    if(isFinite(la)&&isFinite(lo)&&(la||lo)){out.lat=la;out.lng=lo;}
    const d=ex&&(ex.DateTimeOriginal||ex.CreateDate);
    if(d instanceof Date&&!isNaN(d))out.date=_ymdLocal(d);
  }catch(e){}
  return out;
}

// 촬영일 'YYYY-MM-DD' — exifr 는 촬영 시각을 현지 시각 Date 로 준다. toISOString() 은 UTC 라 오전 사진이 전날로 밀린다.
function _ymdLocal(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}

// ── 목록에 삽입된 사진 마커를 길게 눌러 옮겼을 때 사진 파일 GPS 도 바꾸기 (2026-11-17) ──
//   임시 사진(초록 점)은 원래 update_gps 로 파일에 썼지만, 삽입된 사진은 지도 위치만 바뀌었다.
//   디스크 원본 경로(item.path)가 있고 사진위치표시 서버가 붙어 있으면 같은 update_gps 를 보낸다.
//   반환: 'saved'(파일에 씀) · 'cancel'(사용자가 취소 → 호출한 쪽이 원위치) · 'maponly'(지도 위치만)
function _photoDiskPath(item){
  if(!item||item.type!=='photo'||item._live)return '';   // 임시 사진은 초록 점 쪽이 처리
  const p=String(item.path||'');
  return (/^([a-zA-Z]:[\\/]|\\\\)/.test(p)&&p.indexOf('|')<0)?p:'';
}
function _photoMoveWriteGps(item,lat,lng){
  const p=_photoDiskPath(item);
  const badge=(t)=>{try{window.__setBadge&&window.__setBadge(true,t);}catch(e){}};
  if(!p){ if(item&&item.type==='photo'&&!item._live)badge('📍 지도 위치만 바뀜 — 원본 파일 경로를 몰라 사진 파일엔 못 씀(KMZ 로 저장하면 새 위치로 저장)'); return 'maponly'; }
  if(!(window.__wsReady&&window.__wsReady())){ badge('📍 지도 위치만 바뀜 — 사진위치표시가 꺼져 있어 사진 파일엔 못 씀'); return 'maponly'; }
  const name=p.split(/[\\/]/).pop();
  if(!confirm(`📍 사진 파일의 GPS 위치도 바꿀까요?\n\n파일: ${name}\n위도: ${(+lat).toFixed(6)}\n경도: ${(+lng).toFixed(6)}\n\n[확인] 파일에 저장   [취소] 원래 위치로`))return 'cancel';
  window.__wsSend({type:'update_gps',path:p,lat:+(+lat).toFixed(6),lng:+(+lng).toFixed(6)});
  badge('💾 저장 중...');
  return 'saved';
}
// 겹친 사진 여러 장을 한꺼번에 옮겼을 때 (2026-11-17) — 확인창은 한 번만. moves = [{item, lat, lng}, ...]
//   반환은 _photoMoveWriteGps 와 같다('saved' · 'cancel' · 'maponly').
function _photoMoveWriteGpsMany(moves){
  if(moves.length===1)return _photoMoveWriteGps(moves[0].item,moves[0].lat,moves[0].lng);
  const disk=moves.filter(m=>_photoDiskPath(m.item));
  const badge=(t)=>{try{window.__setBadge&&window.__setBadge(true,t);}catch(e){}};
  if(!disk.length){badge('📍 사진 '+moves.length+'장 지도 위치만 바뀜 — 원본 파일 경로를 몰라 사진 파일엔 못 씀');return 'maponly';}
  if(!(window.__wsReady&&window.__wsReady())){badge('📍 사진 '+moves.length+'장 지도 위치만 바뀜 — 사진위치표시가 꺼져 있어 사진 파일엔 못 씀');return 'maponly';}
  const m0=disk[0];
  const names=disk.slice(0,6).map(m=>'  '+_photoDiskPath(m.item).split(/[\\/]/).pop()).join('\n')+(disk.length>6?`\n  ... 외 ${disk.length-6}장`:'');
  if(!confirm(`📍 사진 ${disk.length}장 파일의 GPS 위치도 바꿀까요?\n\n${names}\n\n위도: ${(+m0.lat).toFixed(6)}\n경도: ${(+m0.lng).toFixed(6)}\n\n[확인] 파일에 저장   [취소] 원래 위치로`))return 'cancel';
  disk.forEach(m=>window.__wsSend({type:'update_gps',path:_photoDiskPath(m.item),lat:+(+m.lat).toFixed(6),lng:+(+m.lng).toFixed(6)}));
  badge('💾 사진 '+disk.length+'장 저장 중...');
  return 'saved';
}
// gps_saved 처리 (두 지도 공통, 2026-12-24) — PNG 는 위치를 못 담아 서버가 같은 폴더에 JPG 를 만들고 new_path 로 알려 준다.
//   목록 항목의 경로를 새 JPG 로 바꾸고, 표시를 찾는 표(maps)에는 새 경로를 '덧붙인다'(되돌리기는 예전 경로로 찾으므로 지우지 않음).
function _onGpsSaved(d,items,maps){
  const nm=p=>String(p).split(/[\\/]/).pop();
  let t=(d.ok?'✅ 저장됨: ':'❌ 저장실패: ')+nm(d.path);
  if(d.ok&&d.new_path){
    items.forEach(it=>{if(it.path===d.path)it.path=d.new_path;});
    maps.forEach(m=>{if(m.has(d.path))m.set(d.new_path,m.get(d.path));});
    t='✅ PNG → JPG 로 저장됨(같은 폴더): '+nm(d.new_path);
  }else if(!d.ok&&/\.png$/i.test(d.path))t+=d.msg?' — '+d.msg:' — 사진위치표시가 옛 버전입니다. 완전히 껐다 켜면 JPG 로 저장됩니다';
  try{window.__setBadge(true,t);}catch(e){}
  setTimeout(()=>{try{window.__setBadge(true,'');}catch(e){}},d.new_path||!d.ok?6000:2500);
}
// 길게 누르기 단계 시간 — 이만큼 누르고 있으면 그 자리에 겹친 사진을 모두 옮긴다
const PHOTO_GROUP_HOLD_MS=2000;
// 되돌리기/다시하기 때 파일도 같이 (서버가 없으면 지도만)
function _photoGpsResend(item,lat,lng){
  const p=_photoDiskPath(item);
  if(p&&window.__wsReady&&window.__wsReady()){window.__wsSend({type:'update_gps',path:p,lat:+(+lat).toFixed(6),lng:+(+lng).toFixed(6)});try{window.__setBadge(true,'💾 저장 중...');}catch(e){}}
}

// GPX → KML 텍스트. 위치로 검색·탐색기에서 온 GPX(임시트랙 등)를 KMZ 로더로 그대로 읽기 위함.
//  트랙(trk/trkseg)·경로(rte) → LineString, 웨이포인트(wpt) → Point.
//  선 색·굵기는 gpx_style 확장(<color>RRGGBB</color><width>)이 있으면 살린다(임시트랙 자동저장이 씀).
function _gpxToKml(text){
  const xml=new DOMParser().parseFromString(text,'application/xml');
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const child=(el,tag)=>Array.from(el.children).find(c=>c.localName===tag);
  const all=(el,tag)=>Array.from(el.getElementsByTagNameNS('*',tag));
  const ll=p=>{   // 고도(ele)가 있으면 KML 3번째 값 + 고도 캐시(저장 때 다시 씀)
    const la=p.getAttribute('lat'),lo=p.getAttribute('lon'),e=child(p,'ele'),ev=e?parseFloat(e.textContent):NaN;
    if(!isNaN(ev))_eleSet(parseFloat(la),parseFloat(lo),ev);
    return `${lo},${la},${isNaN(ev)?0:ev}`;
  };
  let styles='',pms='',sn=0;
  const line=(el,segs,idx)=>{
    segs=segs.filter(s=>s.length>=2);
    if(!segs.length)return;
    let su='';
    const ex=child(el,'extensions');
    if(ex){
      const c=((all(ex,'color')[0]||{}).textContent||'').trim().replace('#','');
      const w=parseFloat((all(ex,'width')[0]||{}).textContent)||3;
      if(/^[0-9a-f]{6}$/i.test(c)){
        const id='gs'+(sn++);
        styles+=`<Style id="${id}"><LineStyle><color>ff${c.slice(4,6)}${c.slice(2,4)}${c.slice(0,2)}</color><width>${w}</width></LineStyle></Style>\n`;
        su=`<styleUrl>#${id}</styleUrl>`;
      }
    }
    const g=segs.map(s=>`<LineString><coordinates>${s.map(ll).join(' ')}</coordinates></LineString>`);
    const nm=esc((child(el,'name')||{}).textContent||('경로'+idx));
    pms+=`<Placemark><name>${nm}</name>${su}${g.length===1?g[0]:'<MultiGeometry>'+g.join('')+'</MultiGeometry>'}</Placemark>\n`;
  };
  all(xml,'trk').forEach((t,i)=>line(t,all(t,'trkseg').map(s=>all(s,'trkpt')),i+1));
  all(xml,'rte').forEach((r,i)=>line(r,[all(r,'rtept')],i+1));
  all(xml,'wpt').forEach(p=>{
    pms+=`<Placemark><name>${esc((child(p,'name')||{}).textContent||'')}</name><Point><coordinates>${ll(p)}</coordinates></Point></Placemark>\n`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>\n${styles}${pms}</Document></kml>`;
}

function dirOf(p){ return p ? p.replace(/[\\/][^\\/]*$/, '') : ''; }

function baseName(p){ return p ? p.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '') : ''; }

// 저장 prompt 기본값: 기준 사진 이름(있으면) → 없으면 fallback
function defaultSaveName(fallback){
  const t = resolveSaveTarget();
  return t.base || fallback;
}

// 반환: {folder,filename} / 취소 '' / 서버 미연결 undefined
function askSavePath(defName){
  if (!(window.__wsReady && window.__wsReady())) return Promise.resolve(undefined);
  const reqid = 'p' + (++_pickSeq);
  window.__setBadge && window.__setBadge(true, '💾 저장 위치 선택...');
  return new Promise(res => {
    _pickWaiters.set(reqid, res);
    window.__wsSend({ type:'pick_save_path', reqid, filename:defName,
                      suggested: resolveSaveTarget().folder || '' });
  });
}

// 반환: 폴더 경로 / 취소 '' / 서버 미연결 undefined
function askSaveFolder(title, key){
  if (!(window.__wsReady && window.__wsReady())) return Promise.resolve(undefined);
  const reqid = 'd' + (++_pickSeq);
  window.__setBadge && window.__setBadge(true, '💾 저장 폴더 선택...');
  return new Promise(res => {
    _pickWaiters.set(reqid, res);
    window.__wsSend({ type:'pick_save_folder', reqid, title: title || '저장할 폴더 선택',
                      key: key || 'photo_save_dir', suggested: resolveSaveTarget().folder || '' });
  });
}

// 크롬 저장 창을 사용자 클릭으로 연다(클릭 직후에만 열 수 있음). 취소 → AbortError 로 reject.
function _savePickerByClick(opts){
  return new Promise((res, rej) => {
    const bg = document.createElement('div');
    bg.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;';
    bg.innerHTML = '<div style="background:#fff;border-radius:8px;padding:16px 18px;box-shadow:0 4px 18px rgba(0,0,0,.3);font-size:14px;text-align:center;">'
      + '<div style="margin-bottom:12px;">저장 준비가 끝났습니다 — <b>' + String(opts.suggestedName).replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;') + '</b></div>'
      + '<button data-k="ok" style="padding:6px 14px;margin-right:6px;font-size:14px;cursor:pointer;">💾 저장 위치 고르기 (Enter)</button>'
      + '<button data-k="no" style="padding:6px 14px;font-size:14px;cursor:pointer;">취소 (Esc)</button></div>';
    const close = () => { document.removeEventListener('keydown', onKey, true); bg.remove(); };
    const abort = () => { close(); const e = new Error('취소'); e.name = 'AbortError'; rej(e); };
    const go = () => { close(); window.showSaveFilePicker(opts).then(res, rej); };
    const onKey = e => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abort(); }
    };
    bg.addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.k; if (k === 'ok') go(); else if (k === 'no') abort(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(bg);
    bg.querySelector('[data-k=ok]').focus();
  });
}

// 저장 위치·파일명 확정. 반환 {folder, filename, base} / 취소 null.
// 서버 미연결이면 예전처럼 파일명만 물어 다운로드 폴더에 저장한다.
async function askSaveDest(defBase, ext){
  const r = await askSavePath(defBase + ext);
  if (r === undefined){
    // 서버 없음 — 크롬 저장 창(폴더·이름 고르기). id 가 같으면 크롬이 마지막에 고른 폴더로 연다(2026-10-17).
    if (window.showSaveFilePicker) {
      const opts = { id: 'jtymap-save', suggestedName: defBase + ext,
        types: [{ description: ext.slice(1).toUpperCase() + ' 파일', accept: { 'application/octet-stream': [ext] } }] };
      const done = h => h ? { folder:'', filename:h.name, base:h.name.replace(/\.[^.]+$/, ''), handle:h } : null;
      try {
        return done(await window.showSaveFilePicker(opts));
      } catch (e) {
        if (e && e.name === 'AbortError') return null;   // 사용자가 취소
        // 저장 전 준비(HTM 사진 모으기·주소 조회)가 길어 '클릭 직후'가 지나면 크롬이 창을 막는다(SecurityError)
        //  → 버튼을 한 번 더 누르게 해 그 클릭으로 연다. 그래야 다운로드 폴더가 아니라 마지막 저장 폴더로 열림(2026-10-20).
        if (e && (e.name === 'SecurityError' || e.name === 'NotAllowedError')) {
          try { return done(await _savePickerByClick(opts)); }
          catch (e2) { if (e2 && e2.name === 'AbortError') return null; console.warn('저장 창 실패 — 다운로드 폴더로', e2); }
        } else console.warn('저장 창 실패 — 다운로드 폴더로', e);
      }
    }
    const n = prompt('파일명', defBase);
    return n ? { folder:'', filename:n + ext, base:n } : null;
  }
  if (!r || !r.filename) return null;              // 취소
  return { folder:r.folder, filename:r.filename,
           base:r.filename.replace(/\.[^.]+$/, '') };
}

// 대화상자에서 고른 위치에 저장. folder 가 없으면 브라우저 다운로드로 폴백.
function saveBlobTo(dest, blob, onSaved){
  if (dest && dest.handle) {   // 서버 없을 때 크롬 저장 창으로 고른 파일
    (async () => {
      const w = await dest.handle.createWritable(); await w.write(blob); await w.close();
      showSaveStatus('💾 저장: ' + dest.filename);
      if (onSaved) onSaved();
    })().catch(e => alert('저장 실패: ' + (e && e.message || e)));
    return;
  }
  if (dest && dest.folder && window.__wsReady && window.__wsReady()){
    window.__kmzOnSaved = onSaved || null;   // file_saved(ok) 때 호출 / 실패 시 미실행
    const fr = new FileReader();
    fr.onload = () => window.__saveViaPython(dest.folder, dest.filename,
                                             fr.result.split(',')[1], true);
    fr.readAsDataURL(blob);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = (dest && dest.filename) || 'export';
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(a.href); }, 1000);
  if (onSaved) onSaved();
}

// KMZ 저장 시 사진 파일명에 _NNN 번호를 붙일지 여부
function getAddPhotoNum(){ const el=document.getElementById('addPhotoNum'); return !!(el&&el.checked); }

// 수집한 디스크 원본 rename 요청을 서버로 전송
function _sendPhotoRenames(renames){
  if(!renames||!renames.length)return;
  if(!(window.__wsReady&&window.__wsReady())){
    window.__setBadge&&window.__setBadge(true,'⚠️ 서버 미연결 — 원본 파일명 변경 생략');
    return;
  }
  window.__wsSend({type:'rename_photos', items:renames});
}

function _htmKakaoKey(){
  try{
    if (typeof KAKAO_JS_KEY === 'string' && KAKAO_JS_KEY.trim()) return KAKAO_JS_KEY.trim();
    return localStorage.getItem('kakao_js_key')
        || (window.JTY_API_KEYS && window.JTY_API_KEYS.kakao_js_key) || HTM_KAKAO_KEY;
  }catch(e){ return HTM_KAKAO_KEY; }
}

function _hesc(s){
  return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
                             .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// 내보내기 뷰어 본문 — htm/기본지도.htm 레이아웃(주소검색 · 위경도/주소 · 지도종류 ·
// 거리재기/면적재기)에 데이터 렌더링과 사진 켜기/끄기를 더한 것.
// dxf2convert/Vector_Convert.py 의 TEMPLATE 과 같은 파일을 만든다 — 한쪽만 고치지 말 것.
// __TITLE__ / __KAKAOJSKEY__ / __DATA__ 를 치환해서 쓴다.
// 줄 단위 문자열 배열로 보관 — 템플릿 문자열로 감싸면 안에 있는 정규식(\s 등)이 망가진다.
const BASEMAP_HTM = [
"<!DOCTYPE html>",
"<html>",
"<head>",
"<meta charset=\"utf-8\">",
"<title>__TITLE__</title>",
"<style>",
"  html, body { margin:0; padding:0; width:100%; height:100%; }",
"  #map { position:absolute; top:0; left:0; width:100%; height:100%; }",
"  #panel {",
"    position:absolute; top:10px; left:10px; z-index:1000;",
"    display:flex; align-items:center; gap:8px; flex-wrap:wrap;",
"    background:rgba(255,255,255,0.95); padding:6px 8px; border-radius:6px;",
"    box-shadow:0 2px 6px rgba(0,0,0,0.3);",
"    font-family:'맑은 고딕', 'Malgun Gothic', sans-serif; font-size:13px;",
"    max-width:calc(100vw - 20px);",
"  }",
"  #panel input[type=text] { padding:4px 6px; border:1px solid #bbb; border-radius:4px; }",
"  #searchTxt { width:180px; }",
"  #panel button {",
"    padding:4px 10px; border:1px solid #1e88e5; background:#1e88e5; color:#fff;",
"    border-radius:4px; cursor:pointer; font-size:12px;",
"  }",
"  #panel button:hover { background:#1565c0; }",
"  .info-box { display:flex; align-items:center; gap:6px; padding-left:8px; border-left:1px solid #ddd; }",
"  .info-box label { color:#555; font-weight:bold; white-space:nowrap; }",
"  #latlng { width:190px; }",
"  #addr   { width:230px; }",
"  #copyBtn { border-color:#43a047; background:#43a047; }",
"  #copyBtn:hover { background:#2e7d32; }",
"",
"  /* 지도종류/도구 그룹 */",
"  .tool-group { display:flex; align-items:center; gap:4px; padding-left:8px; border-left:1px solid #ddd; }",
"  .tool-group label { color:#555; font-weight:bold; white-space:nowrap; margin-right:2px; }",
"  .tool-group button { border-color:#607d8b; background:#607d8b; }",
"  .tool-group button:hover { background:#455a64; }",
"  .tool-group button.active { border-color:#e65100; background:#fb8c00; }",
"  #clearBtn { border-color:#c62828; background:#c62828; }",
"  #clearBtn:hover { background:#8e0000; }",
"",
"  /* 측정 결과 오버레이 */",
"  .measure-overlay {",
"    position:relative; background:rgba(255,255,255,0.9); border:1px solid #fb8c00;",
"    border-radius:4px; padding:2px 6px; font-size:12px; font-weight:bold; color:#bf360c;",
"    white-space:nowrap; font-family:'맑은 고딕','Malgun Gothic',sans-serif;",
"    box-shadow:0 1px 3px rgba(0,0,0,0.3);",
"  }",
"  .measure-overlay.total { color:#0d47a1; border-color:#1e88e5; }",
"",
"  /* 하단 안내문 */",
"  #guide {",
"    position:absolute; bottom:14px; left:50%; transform:translateX(-50%); z-index:1000;",
"    background:rgba(0,0,0,0.7); color:#fff; padding:6px 14px; border-radius:16px;",
"    font-family:'맑은 고딕','Malgun Gothic',sans-serif; font-size:13px; display:none;",
"  }",
"</style>",
"</head>",
"",
"<body>",
"<div id=\"panel\">",
"  <input type=\"text\" id=\"searchTxt\" placeholder=\"주소 검색\" onkeydown=\"if(event.keyCode===13){addrSearch();}\">",
"  <button onclick=\"addrSearch()\">검색</button>",
"  <div class=\"info-box\">",
"    <label>위경도</label>",
"    <input type=\"text\" id=\"latlng\" readonly placeholder=\"지도를 클릭하세요\">",
"    <label>주소</label>",
"    <input type=\"text\" id=\"addr\" readonly>",
"    <button id=\"copyBtn\" onclick=\"copyLatLng()\">복사</button>",
"  </div>",
"",
"  <!-- 지도 종류 선택 -->",
"  <div class=\"tool-group\">",
"    <label>지도</label>",
"    <button id=\"btnRoad\" onclick=\"setMapType('ROADMAP')\">일반</button>",
"    <button id=\"btnSky\" onclick=\"setMapType('SKYVIEW')\">스카이뷰</button>",
"    <button id=\"btnHybrid\" onclick=\"setMapType('HYBRID')\" class=\"active\">하이브리드</button>",
"  </div>",
"",
"  <!-- 측정 도구 -->",
"  <div class=\"tool-group\">",
"    <label>측정</label>",
"    <button id=\"btnDist\" onclick=\"toggleMeasure('distance')\">거리재기</button>",
"    <button id=\"btnArea\" onclick=\"toggleMeasure('area')\">면적재기</button>",
"    <button id=\"clearBtn\" onclick=\"clearMeasure()\">지우기</button>",
"  </div>",
"  <!-- 사진 켜기/끄기 -->",
"  <div class=\"tool-group\">",
"    <button id=\"btnPhoto\" class=\"active\" onclick=\"togglePhotos()\">사진 끄기</button>",
"  </div>",
"</div>",
"",
"<div id=\"map\"></div>",
"<div id=\"guide\"></div>",
"",
"<script>(function(){if(location.protocol==='https:')return;var A='http://t1.kakaocdn.net',B='https://t1.kakaocdn.net';function f(s){return String(s).split(A).join(B);}var w=document.write;document.write=function(s){return w.call(document,f(s));};try{var d=Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype,'src');Object.defineProperty(HTMLScriptElement.prototype,'src',{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){d.set.call(this,f(v));}});}catch(e){}})();<\/script>",
"<script src=\"https://dapi.kakao.com/v2/maps/sdk.js?appkey=__KAKAOJSKEY__&libraries=services\"><\/script>",
"",
"<script>",
"// 지도 생성",
"var map = new kakao.maps.Map(document.getElementById('map'), {",
"  center: new kakao.maps.LatLng(35.653430667, 127.521775),",
"  level: 4,",
"  minLevel: 0,",
"  mapTypeId: kakao.maps.MapTypeId.HYBRID",
"});",
"",
"// Edge에서 minLevel:0이 무시될 경우 휠 이벤트로 강제 처리",
"document.getElementById('map').addEventListener('wheel', function(e) {",
"  if (e.deltaY < 0 && map && map.getLevel() === 1) {",
"    setTimeout(function() { if (map.getLevel() === 1) map.setLevel(0); }, 50);",
"  }",
"}, { passive: true });",
"",
"// 줌 컨트롤 (지도타입 컨트롤은 직접 만든 버튼으로 대체)",
"map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);",
"",
"// 지도 종류 선택 (하이브리드 포함)",
"function setMapType(type) {",
"  map.setMapTypeId(kakao.maps.MapTypeId[type]);",
"  document.getElementById('btnRoad').classList.toggle('active', type === 'ROADMAP');",
"  document.getElementById('btnSky').classList.toggle('active', type === 'SKYVIEW');",
"  document.getElementById('btnHybrid').classList.toggle('active', type === 'HYBRID');",
"}",
"",
"var geocoder = new kakao.maps.services.Geocoder();",
"var searchMarker = null;",
"",
"// 주소 검색 → 지도 이동 + 마커",
"function addrSearch() {",
"  var keyword = document.getElementById('searchTxt').value.trim();",
"  if (!keyword) return;",
"  geocoder.addressSearch(keyword, function(result, status) {",
"    if (status === kakao.maps.services.Status.OK) {",
"      var pos = new kakao.maps.LatLng(result[0].y, result[0].x);",
"      map.setCenter(pos);",
"      if (searchMarker) searchMarker.setMap(null);",
"      searchMarker = new kakao.maps.Marker({ map: map, position: pos });",
"    } else {",
"      alert('주소를 찾을 수 없습니다.');",
"    }",
"  });",
"}",
"",
"// 열려있는 InfoWindow(사진창·마커창) 목록 — 지도 빈 곳 클릭 시 전부 닫음",
"var openWindows = [];",
"var iwTopZ = 10000100;   // InfoWindow 최상단 z (마커 zIndex 10000010 보다 위)",
"// 창을 열면서 항상 맨 위로 (다른 마커·먼저 열린 창에 가리지 않게)",
"function openWindowTop(iw, marker) {",
"  iw.setZIndex(++iwTopZ);",
"  iw.open(map, marker);",
"  openWindows.push(iw);",
"}",
"var photoPinResets = [];   // 사진창 고정 해제 함수들 (지도 빈 곳 클릭 시 초기화)",
"function closeAllWindows() {",
"  openWindows.forEach(function(iw) { iw.close(); });",
"  openWindows = [];",
"  photoPinResets.forEach(function(fn) { fn(); });",
"}",
"",
"// 지도 클릭 → 사진창 전부 닫기 + 위경도 · 주소 표시 (광역시도 제외)",
"kakao.maps.event.addListener(map, 'click', function(mouseEvent) {",
"  if (measureMode) return;   // 측정 중에는 창닫기·위경도 표시 건너뜀",
"  closeAllWindows();",
"  var latlng = mouseEvent.latLng;",
"  document.getElementById('latlng').value = latlng.getLat() + ', ' + latlng.getLng();",
"  geocoder.coord2Address(latlng.getLng(), latlng.getLat(), function(result, status) {",
"    var addrEl = document.getElementById('addr');",
"    function dropSido(name) {",
"      var parts = name.split(' ');",
"      return parts.length > 1 ? parts.slice(1).join(' ') : name;",
"    }",
"    if (status === kakao.maps.services.Status.OK && (result[0].address || result[0].road_address)) {",
"      var legal = result[0].address ? dropSido(result[0].address.address_name).replace(/(^| )산 +([0-9])/g, '$1산$2') : '';",
"      var road  = result[0].road_address ? ' / ' + dropSido(result[0].road_address.address_name) : '';",
"      addrEl.value = legal + road;",
"    } else {",
"      // 지번 없음 → 행정구역(리까지)",
"      addrEl.value = '…';",
"      geocoder.coord2RegionCode(latlng.getLng(), latlng.getLat(), function(r, st) {",
"        var b = null;",
"        if (st === kakao.maps.services.Status.OK && r && r.length) {",
"          for (var i = 0; i < r.length; i++) if (r[i].region_type === 'B') { b = r[i]; break; }",
"          b = b || r[0];",
"        }",
"        addrEl.value = b ? dropSido(b.address_name) : '주소 없음';",
"      });",
"    }",
"  });",
"});",
"",
"// 위경도 클립보드 복사",
"function copyLatLng() {",
"  var text = document.getElementById('latlng').value;",
"  if (!text) { alert('먼저 지도를 클릭하세요.'); return; }",
"  if (navigator.clipboard && navigator.clipboard.writeText) {",
"    navigator.clipboard.writeText(text).then(function(){ alert('클립보드에 복사되었습니다.'); });",
"  } else {",
"    var t = document.getElementById('latlng');",
"    t.removeAttribute('readonly'); t.select();",
"    document.execCommand('copy');",
"    t.setAttribute('readonly', 'readonly');",
"    alert('클립보드에 복사되었습니다.');",
"  }",
"}",
"",
"/* ==================== 사진 켜기/끄기 ==================== */",
"var photoMarkers = [];         // 사진 마커들 (버튼으로 한꺼번에 켜고 끈다)",
"var photoWindows = [];         // 사진창들 (끌 때 열린 것도 닫는다)",
"var photosOn = true;",
"",
"function togglePhotos() {",
"  photosOn = !photosOn;",
"  photoMarkers.forEach(function(m) { m.setMap(photosOn ? map : null); });",
"  if (!photosOn) photoWindows.forEach(function(w) { w.close(); });",
"  var b = document.getElementById('btnPhoto');",
"  b.textContent = photosOn ? '사진 끄기' : '사진 켜기';",
"  b.classList.toggle('active', photosOn);",
"}",
"",
"/* ==================== 거리재기 · 면적재기 ==================== */",
"var measureMode = null;        // null | 'distance' | 'area'",
"var drawing = false;",
"var clickPath = [];",
"var drawLine = null;",
"var moveLine = null;",
"var fillPoly = null;",
"var dots = [];",
"var overlays = [];",
"var totalOverlay = null;",
"var finished = [];             // 완료된 측정들(각각 지도객체 배열) — [지우기] 전까지 유지",
"var guideEl = document.getElementById('guide');",
"",
"function toggleMeasure(mode) {",
"  if (measureMode === mode) { stopMeasure(); return; }",
"  if (drawing) finishMeasure();   // 그리던 측정은 확정해서 남겨둔다",
"  measureMode = mode;",
"  document.getElementById('btnDist').classList.toggle('active', mode === 'distance');",
"  document.getElementById('btnArea').classList.toggle('active', mode === 'area');",
"  map.setCursor('crosshair');",
"  showGuide(mode === 'distance'",
"    ? '클릭하여 지점을 찍으세요 · 더블클릭(또는 우클릭)으로 종료 (계속 이어서 측정 가능)'",
"    : '클릭하여 꼭짓점을 찍으세요 · 더블클릭(또는 우클릭)으로 종료 (계속 이어서 측정 가능)');",
"}",
"",
"function stopMeasure() {",
"  if (drawing) finishMeasure();   // 그리던 측정은 확정해서 남겨둔다",
"  measureMode = null;",
"  drawing = false;",
"  document.getElementById('btnDist').classList.remove('active');",
"  document.getElementById('btnArea').classList.remove('active');",
"  map.setCursor('');",
"  hideGuide();",
"  if (moveLine) { moveLine.setMap(null); moveLine = null; }",
"}",
"",
"function showGuide(txt) { guideEl.textContent = txt; guideEl.style.display = 'block'; }",
"function hideGuide() { guideEl.style.display = 'none'; }",
"",
"// 측정 클릭 처리",
"kakao.maps.event.addListener(map, 'click', function(mouseEvent) {",
"  if (!measureMode) return;",
"  var pos = mouseEvent.latLng;",
"",
"  if (!drawing) {           // 새 측정 시작",
"    resetShapes();",
"    drawing = true;",
"    clickPath = [pos];",
"    drawLine = new kakao.maps.Polyline({",
"      map: map, path: [pos], strokeWeight: 3,",
"      strokeColor: measureMode === 'area' ? '#fb8c00' : '#e53935',",
"      strokeOpacity: 0.9, strokeStyle: 'solid'",
"    });",
"    if (measureMode === 'area') {",
"      fillPoly = new kakao.maps.Polygon({",
"        map: map, path: [pos], strokeWeight: 0,",
"        fillColor: '#fb8c00', fillOpacity: 0.25",
"      });",
"    }",
"    addDot(pos);",
"  } else {                  // 점 추가",
"    clickPath.push(pos);",
"    drawLine.setPath(clickPath.slice());",
"    if (fillPoly) fillPoly.setPath(clickPath.slice());",
"    addDot(pos);",
"    if (measureMode === 'distance') showSegmentDistance(pos);",
"  }",
"  updateTotal(pos);",
"});",
"",
"// 마우스 이동 → 미리보기 선",
"kakao.maps.event.addListener(map, 'mousemove', function(mouseEvent) {",
"  if (!measureMode || !drawing) return;",
"  var pos = mouseEvent.latLng;",
"  var last = clickPath[clickPath.length - 1];",
"  if (!moveLine) {",
"    moveLine = new kakao.maps.Polyline({",
"      map: map, path: [last, pos], strokeWeight: 3,",
"      strokeColor: measureMode === 'area' ? '#fb8c00' : '#e53935',",
"      strokeOpacity: 0.5, strokeStyle: 'dash'",
"    });",
"  } else {",
"    moveLine.setPath([last, pos]);",
"  }",
"});",
"",
"// 더블클릭 / 우클릭 → 측정 종료(확정)",
"kakao.maps.event.addListener(map, 'dblclick', function() { if (measureMode) finishMeasure(); });",
"kakao.maps.event.addListener(map, 'rightclick', function() { if (measureMode) finishMeasure(); });",
"// Esc = 측정 모드 해제. 그리던 중이면 그것만 취소하고(완료된 측정은 그대로 남는다)",
"// 모드를 끈다. 주소 검색칸에 글자를 쓰던 중이면 입력칸에서만 빠져나온다.",
"document.addEventListener('keydown', function(e) {",
"  if (e.key !== 'Escape' && e.keyCode !== 27) return;",
"  var tag = ((e.target && e.target.tagName) || '').toUpperCase();",
"  if (tag === 'INPUT' || tag === 'TEXTAREA') { e.target.blur(); return; }",
"  if (!measureMode && !drawing) return;",
"  resetShapes();       // 그리던 측정 취소",
"  drawing = false;     // stopMeasure 가 finishMeasure 로 확정하지 않도록 먼저 끈다",
"  stopMeasure();",
"  e.preventDefault();",
"});",
"",
"function finishMeasure() {",
"  if (!drawing) return;",
"  drawing = false;",
"  if (moveLine) { moveLine.setMap(null); moveLine = null; }",
"  // 점이 모자라면(거리 1점 / 면적 2점 이하) 결과가 없으므로 그냥 버린다",
"  var enough = (measureMode === 'area') ? clickPath.length >= 3 : clickPath.length >= 2;",
"  if (!enough) { resetShapes(); return; }",
"  updateTotal(clickPath[clickPath.length - 1], true);",
"  archiveCurrent();   // 지도에 그대로 남기고 '현재 측정' 자리만 비움",
"  showGuide('측정 완료 · 다시 클릭하면 측정이 추가됩니다 · [지우기]로 전체 삭제');",
"}",
"",
"// 방금 끝낸 측정을 finished 로 옮긴다(지도에서 지우지 않음).",
"// 이후 새 측정은 빈 상태에서 시작하므로 이전 측정이 그대로 남는다.",
"function archiveCurrent() {",
"  var items = [];",
"  if (drawLine) items.push(drawLine);",
"  if (fillPoly) items.push(fillPoly);",
"  dots.forEach(function(d){ items.push(d); });",
"  overlays.forEach(function(o){ items.push(o); });",
"  if (totalOverlay) items.push(totalOverlay);",
"  if (items.length) finished.push(items);",
"  drawLine = null; fillPoly = null; totalOverlay = null;",
"  dots = []; overlays = []; clickPath = [];",
"}",
"",
"// 점 표시(작은 원)",
"function addDot(pos) {",
"  var dot = new kakao.maps.CustomOverlay({",
"    map: map, position: pos, yAnchor: 0.5, xAnchor: 0.5, zIndex: 2,",
"    content: '<div style=\"width:8px;height:8px;background:#fff;border:2px solid #e53935;border-radius:50%;\"></div>'",
"  });",
"  dots.push(dot);",
"}",
"",
"// 구간 거리 오버레이(거리재기)",
"function showSegmentDistance(pos) {",
"  var seg = new kakao.maps.Polyline({ path: [clickPath[clickPath.length - 2], pos] });",
"  var ov = new kakao.maps.CustomOverlay({",
"    map: map, position: pos, yAnchor: 1.4, zIndex: 3,",
"    content: '<div class=\"measure-overlay\">' + fmtDist(seg.getLength()) + '</div>'",
"  });",
"  overlays.push(ov);",
"}",
"",
"// 총 거리/면적 갱신",
"function updateTotal(pos, finalize) {",
"  if (totalOverlay) { totalOverlay.setMap(null); totalOverlay = null; }",
"  var txt;",
"  if (measureMode === 'distance') {",
"    if (clickPath.length < 2) return;",
"    txt = '총거리 ' + fmtDist(drawLine.getLength());",
"  } else {",
"    if (clickPath.length < 3) return;",
"    txt = '면적 ' + fmtArea(calcArea(clickPath));",
"  }",
"  totalOverlay = new kakao.maps.CustomOverlay({",
"    map: map, position: pos, yAnchor: finalize ? 1.4 : 0, xAnchor: 0, zIndex: 4,",
"    content: '<div class=\"measure-overlay total\">' + txt + '</div>'",
"  });",
"}",
"",
"// 구면 다각형 면적(m^2)",
"function calcArea(path) {",
"  var R = 6378137;",
"  var toRad = function(d){ return d * Math.PI / 180; };",
"  var area = 0, n = path.length;",
"  for (var i = 0; i < n; i++) {",
"    var p1 = path[i], p2 = path[(i + 1) % n];",
"    area += (toRad(p2.getLng()) - toRad(p1.getLng())) *",
"            (2 + Math.sin(toRad(p1.getLat())) + Math.sin(toRad(p2.getLat())));",
"  }",
"  return Math.abs(area * R * R / 2);",
"}",
"",
"// 거리 포맷 (1000m 미만 소수1자리 m, 이상 소수3자리 km)",
"function fmtDist(m) {",
"  return m >= 1000 ? (m / 1000).toFixed(3) + ' km' : m.toFixed(1) + ' m';",
"}",
"// 면적 포맷 (㎡ + 평 / 큰 경우 ㎢)",
"function fmtArea(m2) {",
"  var pyeong = m2 / 3.305785;",
"  var main;",
"  if (m2 >= 1000000) main = (m2 / 1000000).toFixed(3) + ' ㎢';",
"  else main = Math.round(m2).toLocaleString() + ' ㎡';",
"  return main + ' (' + Math.round(pyeong).toLocaleString() + '평)';",
"}",
"",
"// 그리는 중인 측정만 지우기(완료된 측정 finished 는 건드리지 않음)",
"function resetShapes() {",
"  if (drawLine) { drawLine.setMap(null); drawLine = null; }",
"  if (moveLine) { moveLine.setMap(null); moveLine = null; }",
"  if (fillPoly) { fillPoly.setMap(null); fillPoly = null; }",
"  dots.forEach(function(d){ d.setMap(null); }); dots = [];",
"  overlays.forEach(function(o){ o.setMap(null); }); overlays = [];",
"  if (totalOverlay) { totalOverlay.setMap(null); totalOverlay = null; }",
"  clickPath = [];",
"}",
"",
"// 전체 지우기(완료된 측정까지 모두 삭제 + 모드 해제)",
"function clearMeasure() {",
"  drawing = false;   // 지우는 중에 finishMeasure 가 되살아나지 않도록",
"  finished.forEach(function(items){",
"    items.forEach(function(o){ o.setMap(null); });",
"  });",
"  finished = [];",
"  resetShapes();",
"  stopMeasure();",
"}",
"",
"// ══════════════ KMZ 변환 데이터 ══════════════",
"__DATA__",
"// ══════════════ 데이터 렌더링 ══════════════",
"var bounds = new kakao.maps.LatLngBounds();",
"function LL(a) { var l = new kakao.maps.LatLng(a[0], a[1]); bounds.extend(l); return l; }",
"",
"// 선·폴리곤을 원본(도면) 순서 그대로 겹쳐 그림 — 나중 순서가 위에 표시됨",
"var shapes = [];",
"LINES.forEach(function(g) { shapes.push({ t: 'l', g: g }); });",
"POLYS.forEach(function(g) { shapes.push({ t: 'p', g: g }); });",
"shapes.sort(function(a, b) { return (a.g.z || 0) - (b.g.z || 0); });",
"",
"shapes.forEach(function(s) {",
"  var g = s.g;",
"  if (s.t === 'l') {",
"    // 선 (멀티파트 Polyline — 파트 여러 개면 배열의 배열)",
"    var parts = g.p.map(function(pt) { return pt.map(LL); });",
"    new kakao.maps.Polyline({",
"      map: map, path: parts.length === 1 ? parts[0] : parts,",
"      strokeWeight: g.w, strokeColor: g.c, strokeOpacity: g.o, strokeStyle: 'solid',",
"      zIndex: g.z",
"    });",
"  } else {",
"    // 폴리곤 (첫 링=외곽, 나머지=구멍)",
"    var rings = g.p.map(function(pt) { return pt.map(LL); });",
"    new kakao.maps.Polygon({",
"      map: map, path: rings.length === 1 ? rings[0] : rings,",
"      strokeWeight: g.w, strokeColor: g.c, strokeOpacity: g.o, strokeStyle: 'solid',",
"      fillColor: g.fc, fillOpacity: g.fo, zIndex: g.z",
"    });",
"  }",
"});",
"",
"// CAD 문자 라벨 (회전 지원 — CAD 반시계 → CSS 시계라 부호 반전)",
"// t = [lat,lng,내용,rot,color,h,ax,ay,tw]. h(CAD 문자높이 m)>0 이면 줌 연동 크기:",
"//   화면 px = h ÷ (지도 m/px). 축소로 2px 미만이 되면 숨김(겹침 방지), 상한 400px.",
"//   앵커 ax 0=왼쪽 0.5=중앙 1=오른쪽 / ay 0=아래 0.5=중간 1=위 (화면 yAnchor는 1-ay).",
"//   h 없는 옛 KMZ 는 기존처럼 13px 고정 + 중심 정렬.",
"//   tw(MTEXT 기준폭 m)>0 이면 그 폭 안에서 CAD 처럼 자동 줄바꿈 — 폭도 글자와",
"//   같은 비율로 줌에 연동되므로 줄이 접히는 위치는 확대/축소해도 그대로다.",
"var textLabels = [];",
"function mapMetersPerPixel() {",
"  try {",
"    var proj = map.getProjection();",
"    var c = map.getCenter();",
"    var p = proj.containerPointFromCoords(c);",
"    var c2 = proj.coordsFromContainerPoint(new kakao.maps.Point(p.x + 100, p.y));",
"    var R = 6371000,",
"        dLat = (c2.getLat() - c.getLat()) * Math.PI / 180,",
"        dLng = (c2.getLng() - c.getLng()) * Math.PI / 180,",
"        sa = Math.sin(dLat / 2), sb = Math.sin(dLng / 2),",
"        a = sa * sa + Math.cos(c.getLat() * Math.PI / 180) *",
"            Math.cos(c2.getLat() * Math.PI / 180) * sb * sb;",
"    var d = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));",
"    return d > 0 ? d / 100 : 0;",
"  } catch (e) { return 0; }",
"}",
"TEXTS.forEach(function(t) {",
"  var col = t[4] || '#FFEB00';",
"  var h = Number(t[5]) || 0, ax = Number(t[6]) || 0, ay = Number(t[7]) || 0;",
"  var tw = Number(t[8]) || 0;",
"  var xa = h > 0 ? ax : 0.5;",
"  var wrap = h > 0 && tw > 0;   // MTEXT 기준폭이 있으면 CAD 처럼 자동 줄바꿈",
"  // 여러 줄 문자(MTEXT 등)는 줄 그대로 유지 — \\n 을 <br> 로 바꿔 여러 줄로 그린다.",
"  //   줄간격 1.4(=CAD 글자획 변환과 동일), 한 줄짜리 TEXT 는 1(기존 세로 기준점 유지).",
"  var srcLines = String(t[2]).split(/\\r\\n|\\r|\\n/);",
"  var nLine = srcLines.length;",
"  var lh = (nLine > 1 || wrap) ? 1.4 : 1;",
"  // ay=0(베이스라인)은 글상자 맨아래(1.0)가 아니라 마지막 줄 밑선 위치에 앵커 — CAD 기준점과 일치",
"  //   (한 줄: 0.8 — 기존과 동일 / 여러 줄: 전체 높이 대비 같은 비율)",
"  //   단 자동 줄바꿈(MTEXT)은 줄 수가 접히면서 달라지므로 글상자 기준(1-ay)을 그대로 쓴다.",
"  var yaBase = 1 - ((lh - 1) / 2 + 0.2) / (nLine * lh);",
"  var ya = h > 0 ? ((ay < 0.25 && !wrap) ? yaBase : 1 - ay) : 0.5;",
"  var safe = srcLines.map(function(s) {",
"    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');",
"  }).join('<br>');",
"  var el = document.createElement('div');",
"  // 좌표점 고정 + CSS 정렬(dmap 방식): 줌으로 px가 바뀌어도 기준점 불변",
"  el.style.cssText = 'transform:translate(' + (-xa * 100) + '%,' + (-ya * 100) + '%) rotate(' + (-t[3]) + 'deg);' +",
"    'transform-origin:' + (xa * 100) + '% ' + (ya * 100) + '%;' +",
"    (wrap ? 'white-space:normal;word-break:normal;overflow-wrap:break-word;'",
"          : 'white-space:nowrap;') +",
"    'font-size:' + (h < 0 ? Math.min(200, Math.max(6, -h)) : 13) + 'px;' +",
"    'text-align:' + (xa >= 0.75 ? 'right' : (xa >= 0.25 ? 'center' : 'left')) + ';' +",
"    'font-weight:bold;line-height:' + lh + ';color:' + col + ';pointer-events:none;' +",
"    'text-shadow:-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 0 2px #000;';",
"  el.innerHTML = safe;",
"  new kakao.maps.CustomOverlay({",
"    map: map, content: el, position: LL(t),",
"    xAnchor: 0, yAnchor: 0, zIndex: 10000006",
"  });",
"  if (h > 0) textLabels.push({ el: el, h: h, tw: wrap ? tw : 0 });",
"});",
"function updateTextLabelSizes() {",
"  if (!textLabels.length) return;",
"  var mpp = mapMetersPerPixel();",
"  if (!(mpp > 0)) return;",
"  textLabels.forEach(function(o) {",
"    var px = o.h * 1.1 / mpp;   // 크기 보정 x1.1 (사용자 체감 확정값 — 여기 숫자만 바꾸면 됨)",
"    if (px < 2) { o.el.style.display = 'none'; return; }",
"    o.el.style.display = '';",
"    var fs = Math.min(px, 400);",
"    o.el.style.fontSize = fs + 'px';",
"    // MTEXT 기준폭도 글자와 같은 배율로 — 글자/폭 비율이 CAD 와 같아 접히는 위치가 유지됨",
"    if (o.tw > 0) o.el.style.width = (o.tw * (fs / px) * 1.1 / mpp) + 'px';",
"  });",
"}",
"kakao.maps.event.addListener(map, 'zoom_changed', updateTextLabelSizes);",
"updateTextLabelSizes();",
"",
"// ── 마커 이미지 (map.html 방식: SVG 원형) ──",
"function mkMarkerImg(color) {",
"  var svg = '<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\">' +",
"    '<circle cx=\"9\" cy=\"9\" r=\"8\" fill=\"' + color + '\" stroke=\"white\" stroke-width=\"2\"/></svg>';",
"  return new kakao.maps.MarkerImage(",
"    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),",
"    new kakao.maps.Size(18, 18), { offset: new kakao.maps.Point(9, 9) });",
"}",
"var MARKER_IMG_RED  = mkMarkerImg('#e74c3c');   // 설명/위치 마커",
"var MARKER_IMG_BLUE = mkMarkerImg('#2471a3');   // 사진 마커",
"",
"function escapeHtml(s) {",
"  return String(s == null ? '' : s).replace(/&/g, '&amp;')",
"    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;');",
"}",
"// 줄바꿈 유지용 (마커/사진 팝업 이름이 여러 줄이면 그대로 여러 줄로)",
"function escapeHtmlBr(s) {",
"  return escapeHtml(s).replace(/\\r\\n|\\r|\\n/g, '<br>');",
"}",
"",
"// 사진 다운로드 (data URI를 파일로 저장 — 파일명 확장자 자동 보정)",
"function downloadPhoto(src, name) {",
"  var a = document.createElement('a');",
"  a.href = src;",
"  var ext = (src.match(/^data:image\\/([a-zA-Z]+)/) || ['', 'jpg'])[1].replace('jpeg', 'jpg');",
"  var fn = name || 'photo';",
"  if (!/\\.(jpe?g|png|gif|bmp|webp)$/i.test(fn)) fn += '.' + ext;",
"  a.download = fn;",
"  document.body.appendChild(a); a.click(); document.body.removeChild(a);",
"}",
"",
"// 일반 마커 (빨간 원 — 클릭 시 이름 InfoWindow)",
"MARKERS.forEach(function(m) {",
"  var marker = new kakao.maps.Marker({ map: map, position: LL(m), image: MARKER_IMG_RED, zIndex: 10000010 });",
"  if (m[2]) {",
"    var iw = new kakao.maps.InfoWindow({",
"      content: '<div style=\"padding:5px 8px;font-size:13px;\">' + escapeHtmlBr(m[2]) + '</div>',",
"      removable: true",
"    });",
"    kakao.maps.event.addListener(marker, 'click', function() {",
"      openWindowTop(iw, marker);",
"    });",
"  }",
"});",
"",
"// 사진 마커 (파란 원 — 클릭 시 map.html 방식 사진 팝업: 제목바 + 이미지 + 💾다운로드/✖닫기)",
"PHOTOS.forEach(function(ph) {",
"  var marker = new kakao.maps.Marker({ map: map, position: LL(ph), image: MARKER_IMG_BLUE, zIndex: 10000010 });",
"  photoMarkers.push(marker);",
"  var name = ph[2] || '';",
"  var src = ph[3];",
"  var div = document.createElement('div');",
"  div.style.cssText = 'position:relative;width:500px;overflow:hidden;';",
"  div.innerHTML =",
"    '<div style=\"font-weight:bold;font-size:13px;padding:4px 6px 2px;\">' + escapeHtmlBr(name) + '</div>' +",
"    '<div style=\"position:relative;\">' +",
"      '<img src=\"' + src + '\" style=\"display:block;width:100%;max-height:375px;object-fit:contain;\">' +",
"      '<div style=\"position:absolute;top:4px;right:4px;display:flex;gap:3px;\">' +",
"        '<span class=\"dl-btn\" style=\"cursor:pointer;font-size:13px;background:rgba(0,0,0,0.5);color:#fff;border-radius:3px;padding:1px 5px;\" title=\"다운로드\">&#128190;</span>' +",
"        '<span class=\"cl-btn\" style=\"cursor:pointer;font-size:13px;font-weight:bold;background:rgba(0,0,0,0.5);color:#fff;border-radius:3px;padding:1px 5px;\">&#10006;</span>' +",
"      '</div>' +",
"    '</div>';",
"  var iw = new kakao.maps.InfoWindow({ content: div });",
"  photoWindows.push(iw);",
"  var pinned = false;   // 클릭하면 열린 채로 고정 (마우스 이동해도 안 닫힘)",
"  photoPinResets.push(function() { pinned = false; });",
"  div.querySelector('.dl-btn').onclick = function() { downloadPhoto(src, name); };",
"  div.querySelector('.cl-btn').onclick = function() { pinned = false; iw.close(); };",
"  // 마우스를 올리면 사진창이 뜸 (미리보기)",
"  kakao.maps.event.addListener(marker, 'mouseover', function() {",
"    if (!pinned) openWindowTop(iw, marker);",
"  });",
"  // 마우스가 마커에서 벗어나면 (고정된 게 아니면) 자동으로 닫힘",
"  kakao.maps.event.addListener(marker, 'mouseout', function() {",
"    if (!pinned) iw.close();",
"  });",
"  // 클릭하면 열린 채로 고정 (기존과 동일)",
"  kakao.maps.event.addListener(marker, 'click', function() {",
"    pinned = true;",
"    openWindowTop(iw, marker);",
"  });",
"});",
"",
"if (!bounds.isEmpty()) map.setBounds(bounds);",
"<\/script>",
"</body>",
"</html>"
].join('\n');

// 내보낸 htm 을 만든다. 데이터는 var LINES/POLYS/TEXTS/MARKERS/PHOTOS 로 한 줄씩 박아 넣어
// 이 지도에 다시 끌어다 놓거나(_loadExportedHtm) 모바일 지도에서 열어도 그대로 복원된다.
//   · 한 배열 = 한 줄 을 지킬 것 — img/index.html 의 _htmArr 정규식이 개행을 안 넘는다.
//   · replace 는 함수형으로 — 문자열형이면 데이터 안의 $& 같은 치환패턴이 먹힌다.
function buildStandaloneHtm(title, D){
  const J = o => JSON.stringify(o||[]).replace(/</g,'\\u003c');
  const data = ['LINES','POLYS','TEXTS','MARKERS','PHOTOS']
    .map(k => 'var ' + k + '=' + J(D[k]) + ';').join('\n');
  return BASEMAP_HTM.replace('__TITLE__',      () => _hesc(title))
                    .replace('__KAKAOJSKEY__', () => encodeURIComponent(_htmKakaoKey()))
                    .replace('__DATA__',       () => data);
}

// 사이드바 주소값 정리 — '…'(조회중)·'주소 없음' 같은 자리표시자는 빈 값으로
function _htmAddr(a){
  const s=String(a==null?'':a).trim();
  if(!s||s==='…'||s==='주소 없음'||s==='-')return '';
  return s.split(' / ')[0];     // '지번 / 도로명' 형태면 지번만
}

// 내보낼 항목 (전체객체 = 사이드바 목록 그대로 / 선택객체 = 사이드바에서 고른 것)
function _htmItems(selectedOnly){
  const filtered=getFilteredItems();
  if(!selectedOnly)return filtered;
  if(selectedItems.size===0){alert('선택된 항목이 없습니다.');return null;}
  return [...selectedItems].sort((a,b)=>a-b).map(i=>filtered[i]).filter(Boolean);
}

async function exportHTM(selectedOnly){
  const D=await _collectHtmData(selectedOnly); if(!D)return;
  const n=D.LINES.length+D.POLYS.length+D.TEXTS.length+D.MARKERS.length+D.PHOTOS.length;
  if(!n){alert('내보낼 객체가 없습니다.');return;}
  const dest=await askSaveDest(defaultSaveName('지도'),'.htm'); if(!dest)return;
  saveBlobTo(dest,new Blob([buildStandaloneHtm(dest.base,D)],{type:'text/html;charset=utf-8'}));
}

const LAUNCHER_JS = [
"(function(){",
"  var btn=document.getElementById('go'), msg=document.getElementById('msg');",
"  var payload={LINES:LINES,POLYS:POLYS,TEXTS:TEXTS,MARKERS:MARKERS,PHOTOS:PHOTOS};",
"  // PC 에서 열면 PC 지도, 휴대폰에서 열면 모바일 지도",
"  var isMobile=/Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent)",
"    ||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));",
"  // PC: 1차 깃허브 → 깃허브가 막혀 응답이 없으면 2차 설치본 로컬 지도(file://)",
"  var LOCALS=(typeof MAPURL_LOCAL!=='undefined'&&MAPURL_LOCAL)||[",
"    'file:///C:/Program%20Files/JtyTools/map_kmz/map.html'];",
"  var URLS=isMobile?[MAPURL_MOBILE]:[MAPURL_PC].concat(LOCALS);",
"  var stage=0, MAPURL=URLS[0], origin='';",
"  function setStage(i){",
"    stage=i; MAPURL=URLS[i];",
"    // file:// 페이지는 origin 이 'null' 이라 '*' 로 보낸다",
"    origin=/^https?:/.test(MAPURL)?MAPURL.replace(/^(https?:\\/\\/[^\\/]+).*$/,'$1'):'*';",
"  }",
"  setStage(0);",
"  var win=null, timer=null, tries=0, sent=false, shareTried=false;",
"  function say(h){msg.innerHTML=h;}",
"  function reset(label){clearInterval(timer);btn.disabled=false;btn.textContent=label;}",
"  function originOk(o){ return origin==='*' ? (o==='null'||/^file:/.test(o)) : o===origin; }",
"",
"  // ── ① 공유 대상(share-target)으로 POST — 휴대폰 기본 경로 ──────────────",
"  // 왜: 안드로이드에 지도 앱이 설치돼 있으면 지도 '주소'를 열 때 브라우저가 아니라 앱이",
"  //     열린다. 앱은 별개 프로그램이라 이 창과 연결(opener)이 끊겨 데이터를 못 받는다.",
"  //     폼 POST 는 앱 인텐트로 바뀌지 않으므로 반드시 브라우저에 남고, 서비스워커가",
"  //     파일을 받아 지도에 그려준다. (연결이 필요 없다)",
"  function sendViaShareTarget(){",
"    if(sent)return; shareTried=true;",
"    try{",
"      var txt='<!DOCTYPE html><meta charset=\"utf-8\"><title>'+document.title+'</title>\\n'",
"        +'<scr'+'ipt>\\n'",
"        +'var LINES='+JSON.stringify(LINES)+';\\n'",
"        +'var POLYS='+JSON.stringify(POLYS)+';\\n'",
"        +'var TEXTS='+JSON.stringify(TEXTS)+';\\n'",
"        +'var MARKERS='+JSON.stringify(MARKERS)+';\\n'",
"        +'var PHOTOS='+JSON.stringify(PHOTOS)+';\\n'",
"        +'</scr'+'ipt>';",
"      var f=new File([txt],(document.title||'지도')+'.htm',{type:'text/html'});",
"      var dt=new DataTransfer(); dt.items.add(f);",
"      var inp=document.createElement('input'); inp.type='file'; inp.name='file'; inp.files=dt.files;",
"      var form=document.createElement('form');",
"      form.method='POST'; form.enctype='multipart/form-data'; form.target='jtymap';",
"      form.action=MAPURL.replace(/\\/?$/,'/')+'share-target';",
"      form.style.display='none'; form.appendChild(inp);",
"      document.body.appendChild(form);",
"      btn.disabled=true; btn.textContent='보내는 중...';",
"      say('브라우저 탭으로 보냈습니다. 새 탭을 확인하세요.');",
"      form.submit();",
"      sent=true; clearInterval(timer); reset('다시 열기');",
"      try{ if(win&&!win.closed) win.focus(); }catch(e){}",
"    }catch(e){ shareTried=false; sent=false; reset('지도 열기');",
"      say('전달 실패: '+e.message+'<br>아래 <b>지도 준비하기</b>를 눌러 보세요.'); }",
"  }",
"",
"  // ── ② 새 탭을 열고 postMessage — PC 기본 경로 / 휴대폰 예비 경로 ────────",
"  function send(target){",
"    if(sent||!target)return;",
"    try{target.postMessage({__jtymap:'data',payload:payload},origin);}",
"    catch(e){say('전송 실패: '+e.message);return;}",
"    sent=true;clearInterval(timer);",
"    say('지도로 보냈습니다. 새 탭을 확인하세요.');",
"  }",
"  window.addEventListener('message',function(ev){",
"    if(!ev.data||!originOk(ev.origin))return;",
"    if(ev.data.__jtymap==='ready')send(ev.source||win);",
"    else if(ev.data.__jtymap==='done'){reset('지도 다시 열기');",
"      say('지도에 표시됐습니다. 이 창은 닫아도 됩니다.');",
"      // 지도 탭을 먼저 앞으로 올린 뒤 이 창을 닫는다. 그냥 닫으면 브라우저가 '직전에",
"      // 보던 탭'으로 돌아가, 예전에 열어둔 빈 지도 탭이 앞에 나오는 일이 있다.",
"      try{ if(win&&!win.closed) win.focus(); }catch(e){}",
"      setTimeout(function(){try{window.close();}catch(e){}},500);}",
"  });",
"  function openClassic(i){",
"    if(!(i>0))i=0;",
"    setStage(i);",
"    sent=false;tries=0;shareTried=false;btn.disabled=true;btn.textContent='여는 중...';",
"    say(i===0?'지도 페이지(https)를 여는 중...'",
"      :'<b>깃허브 지도에 연결되지 않아</b> 이 PC 의 지도 파일로 여는 중...');",
"    win=window.open(MAPURL+'#link','jtymap');",
"    if(!win){reset('지도 열기');",
"      say('<b>팝업이 차단됐습니다.</b> 주소창의 차단 아이콘에서 허용한 뒤 다시 누르세요.');return;}",
"    try{win.focus();}catch(e){}",
"    // 지도 탭이 아직 로딩 중일 수 있어 준비될 때까지 0.5초 간격으로 두드린다.",
"    clearInterval(timer);",
"    timer=setInterval(function(){",
"      if(sent){clearInterval(timer);return;}",
"      ++tries;",
"      if(isMobile){",
"        // 6초를 두드려도 응답이 없으면 앱이 가로챈 것 → 공유 대상으로 우회",
"        if(tries===12){ sendViaShareTarget(); return; }",
"      }else if(tries>=(stage===0?16:20)&&stage+1<URLS.length){",
"        // PC: 깃허브 8초(로컬 10초) 응답 없음 → 다음 주소(로컬 지도 파일)",
"        clearInterval(timer); openClassic(stage+1); return;",
"      }",
"      if(tries>60){reset('다시 시도');",
"        say('<b>지도 탭이 응답하지 않습니다.</b> 인터넷 연결을 확인하고,'",
"          +' 열린 지도 탭을 새로고침한 뒤 다시 누르세요.');return;}",
"      try{win.postMessage({__jtymap:'ping'},origin);}catch(e){}",
"    },500);",
"  }",
"",
"  btn.onclick=function(){ isMobile ? sendViaShareTarget() : openClassic(0); };",
"  // 휴대폰에서 혹시 공유 대상 경로가 안 될 때를 위한 예비 버튼",
"  if(isMobile){",
"    var alt=document.createElement('button');",
"    alt.textContent='지도 준비하기';",
"    alt.style.cssText='margin-top:10px;background:#39414f;font-size:14px;padding:11px;';",
"    alt.onclick=function(){ openClassic(0); };",
"    btn.parentNode.insertBefore(alt,msg);",
"    say('브라우저 탭에서 열립니다. 인터넷 연결이 필요합니다.');",
"  }",
"})();"
].join('\n');

// 데이터만 담은 런처 htm 문자열
function buildLauncherHtm(title, D){
  const J = o => JSON.stringify(o||[]).replace(/</g,'\\u003c');
  const c = k => (D[k]||[]).length;
  return [
'<!DOCTYPE html>','<html lang="ko">','<head>','<meta charset="utf-8">',
'<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
'<title>'+_hesc(title)+'</title>',
'<style>',
'html,body{height:100%;margin:0}',
'body{display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:18px;',
'  background:#0f1115;color:#e6e8ee;font-family:"Malgun Gothic","맑은 고딕",system-ui,sans-serif}',
'.card{width:100%;max-width:420px;text-align:center}',
'h1{font-size:19px;margin:0 0 8px;word-break:break-all}',
'.sub{font-size:13px;color:#95a0b4;margin:0 0 22px}',
'button{width:100%;padding:16px;font-size:17px;font-weight:700;border:0;border-radius:12px;',
'  background:#2f6fed;color:#fff;cursor:pointer}',
'button:active{background:#2559c4}',
'button[disabled]{background:#39414f;color:#8b94a4;cursor:default}',
'.msg{margin-top:16px;font-size:13px;line-height:1.7;color:#95a0b4;min-height:46px}',
'.msg b{color:#ffd166}',
'</style>','</head>','<body>',
'<div class="card">',
'<h1>'+_hesc(title)+'</h1>',
'<p class="sub">선 '+c('LINES')+' · 면 '+c('POLYS')+' · 문자 '+c('TEXTS')
  +' · 마커 '+c('MARKERS')+' · 사진 '+c('PHOTOS')+'</p>',
'<button id="go">지도 열기</button>',
'<p class="msg" id="msg">인터넷 지도(https)에서 열려 <b>내위치</b>가 동작합니다. 인터넷 연결이 필요합니다.</p>',
'</div>',
'<script>',
'var LINES='+J(D.LINES)+';',
'var POLYS='+J(D.POLYS)+';',
'var TEXTS='+J(D.TEXTS)+';',
'var MARKERS='+J(D.MARKERS)+';',
'var PHOTOS='+J(D.PHOTOS)+';',
'var MAPURL_MOBILE='+JSON.stringify(GH_MAP_URL)+';',
'var MAPURL_PC='+JSON.stringify(GH_MAP_URL_PC)+';',
LAUNCHER_JS,
'<\/script>','</body>','</html>'
].join('\n');
}

async function exportHTMLink(selectedOnly){
  const D=await _collectHtmData(selectedOnly); if(!D)return;
  const n=D.LINES.length+D.POLYS.length+D.TEXTS.length+D.MARKERS.length+D.PHOTOS.length;
  if(!n){alert('내보낼 객체가 없습니다.');return;}
  const dest=await askSaveDest(defaultSaveName('지도'),'.htm'); if(!dest)return;
  saveBlobTo(dest,new Blob([buildLauncherHtm(dest.base,D)],{type:'text/html;charset=utf-8'}));
}

function _initTabChannel(){
  if(!('BroadcastChannel' in window))return;
  try{ _tabBC=new BroadcastChannel('jtymap-tabs:'+location.pathname); }catch(e){ return; }
  _tabBC.onmessage=ev=>{
    if(!ev.data||ev.data.t!=='takeover'||_tabClaimed)return;
    try{ window.__skipUnloadGuard=true; window.close(); }catch(e){}
  };
}

function _claimSingleTab(){
  _tabClaimed=true;   // 동시에 두 탭이 방송해도 서로 닫아버리지 않게
  if(_tabBC){ try{ _tabBC.postMessage({t:'takeover'}); }catch(e){} }
}

// KMZ 저장 후: 현재 지도에 삽입된 객체 전부를 '임시삽입(_live)' 상태로.
//  → 사이드바에 흐리게 표시되고, 다른 객체(파일)를 선택/로드하면 자동으로 사라진다.
function markAllInsertedLive() {
  let n = 0;
  allItems.forEach(i => { if (!i._live) { i._live = true; n++; } });
  if (n) { try { renderList(); } catch (e) {} }
  return n;
}

// 사진으로 저장 — 폴더만 지정하면 그 폴더에 전부 저장(파일명은 객체 이름 그대로).
// list: [{src,name,lat,lng}]. 서버 미연결이면 예전처럼 다운로드 폴더로 내려받는다.
async function savePhotosToFolder(list){
  if(!list.length){alert('저장할 사진이 없습니다.');return;}
  const folder=await askSaveFolder('사진 '+list.length+'장을 저장할 폴더 선택');
  if(folder==='')return;                        // 취소
  const used=new Set(); let n=0;
  for(const p of list){
    const du=await buildPhotoJpeg(p.src,p.lat,p.lng);
    const base=((p.name||'image').replace(/[\/\\:*?"<>|]/g,'_').replace(/\.(jpe?g|png)$/i,'').trim())||'image';
    let nm=base+'.jpg',c=1;
    while(used.has(nm.toLowerCase())){nm=base+'_'+(c++)+'.jpg';}
    used.add(nm.toLowerCase());
    if(folder===undefined){                     // 서버 미연결 → 브라우저 다운로드
      const a=document.createElement('a');a.href=du;a.download=nm;
      document.body.appendChild(a);a.click();document.body.removeChild(a);
      await new Promise(r=>setTimeout(r,300));
    }else{
      window.__wsSend({type:'save_file',folder,filename:nm,data:du.split(',')[1],
                       overwrite:true,silent:true});
      await new Promise(r=>setTimeout(r,40));
    }
    n++;
  }
  if(folder)window.__setBadge&&window.__setBadge(true,`✅ 사진 ${n}장 저장됨 → ${folder}`);
}

// ══════════════════════════════════════════════════
//  이미지 유틸
// ══════════════════════════════════════════════════
async function convertHeicIfNeeded(file){
  const isHeic=file.type==='image/heic'||file.type==='image/heif'||/\.(heic|heif)$/i.test(file.name);
  if(!isHeic)return file;
  const blob=await heic2any({blob:file,toType:'image/jpeg',quality:0.92});
  return new File([Array.isArray(blob)?blob[0]:blob],file.name.replace(/\.(heic|heif)$/i,'.jpg'),{type:'image/jpeg'});
}

function injectGPS(dataUrl,lat,lng){
  try{
    const toDMS=v=>{const a=Math.abs(v),d=Math.floor(a),m=Math.floor((a-d)*60),s=(a-d-m/60)*3600;return[[d,1],[m,1],[Math.round(s*100),100]];};
    let ex={};try{ex=piexif.load(dataUrl);}catch(e){}
    if(!ex['GPS'])ex['GPS']={};
    ex['GPS'][piexif.GPSIFD.GPSLatitudeRef]=lat>=0?'N':'S';
    ex['GPS'][piexif.GPSIFD.GPSLatitude]=toDMS(lat);
    ex['GPS'][piexif.GPSIFD.GPSLongitudeRef]=lng>=0?'E':'W';
    ex['GPS'][piexif.GPSIFD.GPSLongitude]=toDMS(lng);
    return piexif.insert(piexif.dump(ex),dataUrl);
  }catch(e){return dataUrl;}
}

// 사진 1장 내려받기 (말풍선의 사진저장 버튼)
async function downloadPhotoWithGPS(imgSrc,name,lat,lng){
  const du=await buildPhotoJpeg(imgSrc,lat,lng);
  const a=document.createElement('a');a.href=du;a.download=(name||'image')+'.jpg';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  await new Promise(r=>setTimeout(r,300));
}

function getReorderLine() {
  let el = document.getElementById('reorderLine');
  if (!el) {
    el = document.createElement('div');
    el.id = 'reorderLine';
    el.style.cssText = 'display:none;position:absolute;left:0;right:0;height:3px;background:#e74c3c;pointer-events:none;z-index:20;';
    document.getElementById('photoListWrapper').style.position = 'relative';
    document.getElementById('photoListWrapper').appendChild(el);
  }
  return el;
}

// ══════════════════════════════════════════════════
//  탐색기 연동 WebSocket (사진위치표시.py 와 통신)
// ══════════════════════════════════════════════════
// GitHub Pages(https://)에서는 'PC 연동'을 켠 브라우저에서만 사진위치표시.py 에 붙는다.
//   켜기: 주소 뒤에 ?pc  (예: https://junty75.github.io/map/map?pc)  → 이 브라우저에 기억됨
//   끄기: ?nopc
//   낯선 방문자에게 접속 실패 로그·'로컬 네트워크 접근' 권한 창이 뜨지 않게 하려는 것.
function _pcLinkEnabled(){
  var q=(location.search||'')+'&'+(location.hash||'').replace(/^#/,'');
  try{
    if(/(^|[?&])nopc(=|&|$)/.test(q)){localStorage.removeItem('jty_pc_link');return false;}
    if(/(^|[?&])pc(=1)?(&|$)/.test(q)){localStorage.setItem('jty_pc_link','1');return true;}
    return localStorage.getItem('jty_pc_link')==='1';
  }catch(e){return /(^|[?&])pc(=1)?(&|$)/.test(q);}
}

// ── PC서버 표시 (2026-12-24) — 도구 모음 ❓ 오른쪽 #explorerBadge ──
//   초록 = 연동 중, 빈 원 = 연동 꺼 둠(서버는 켜져 있음), 빨강 = 서버 연결 안 됨.
//   누르면 서버(사진위치표시.py)의 탐색기·엑셀 연동만 멈추고/다시 켠다 — 저장·검색·지적도 등은 그대로.
//   창마다 따로(2026-12-24): 누른 창만 바뀐다(ws set_link → 그 창에만 link_state{on, each:true}). 모든 창이 끄면 서버가 읽기를 쉰다.
//   서버가 다시 켜져 새로 붙으면 이 창에서 꺼 둔 상태(_pcWantOff)를 다시 알린다. 페이지를 새로 열면 켜짐.
var _pcLinkOn = null;        // null = 아직 모름(예전 서버는 link_state 를 안 보냄)
var _pcWantOff = false;
var _pcMsgTimer = 0;
function _pcBadge(ok, text){
  _pcChip();
  var m = document.getElementById('pcMsg');
  if (!m) return;
  clearTimeout(_pcMsgTimer);
  m.textContent = text || '';
  m.classList.toggle('ok', !!ok);
  m.style.display = text ? 'block' : 'none';
  if (text) _pcMsgTimer = setTimeout(function(){ m.style.display = 'none'; }, 8000);
}
function _pcChip(){
  var b = document.getElementById('explorerBadge');
  if (!b) return;
  var con = !!(window.__wsReady && window.__wsReady());
  if (!con) _pcLinkOn = null;
  b.classList.toggle('connected', con);
  b.classList.toggle('paused', con && _pcLinkOn === false);
  b.title = !con ? 'PC서버(사진위치표시) 연결 안 됨'
    : _pcLinkOn === false ? 'PC서버 — 탐색기·엑셀 연동 꺼짐 (누르면 켜기)'
    : 'PC서버 — 탐색기·엑셀 연동 중 (누르면 끄기, 서버는 종료되지 않음)';
}
function _pcLinkState(d){
  var was = _pcLinkOn;
  if (d.each && was === null && _pcWantOff && d.on) { window.__wsSend({ type: 'set_link', on: false }); return; }
  _pcLinkOn = !!d.on;
  if (was !== null && was !== _pcLinkOn)
    _pcBadge(true, _pcLinkOn ? '🟢 탐색기·엑셀 연동 켬' : '⏸ 탐색기·엑셀 연동 끔');
  else _pcChip();
}
function pcLinkToggle(){
  if (!(window.__wsReady && window.__wsReady())) { _pcBadge(false, '⚠️ PC서버(사진위치표시)가 꺼져 있습니다'); return; }
  if (_pcLinkOn === null) { _pcBadge(false, '⚠️ 사진위치표시를 다시 실행하면 켜고 끌 수 있습니다'); return; }
  _pcWantOff = _pcLinkOn;
  window.__wsSend({ type: 'set_link', on: !_pcLinkOn });
}

// ── 링크로 열기 (2026-11-01) — 엑셀 '사진 링크 엑셀'(vba/엑셀/PhotoLink.py) 링크를 PC 에서 누르면
//   휴대폰 뷰어(/img/·/Vmap/)가 여기(/map/map?pc·/map/Vmap?pc)로 넘긴다. 값: pt=위도,경도 · n=이름 · lp=PC 사진 경로 (gd=드라이브ID 는 휴대폰용)
//   · pt 자리에 노란 점(live, 엑셀 좌표 셀과 같음)을 먼저 찍고, 사진위치표시가 켜져 있으면 lp 를 엑셀 사진 셀과 같은 미리보기(ws preview_file)로 바꾼다.
//   · 엑셀은 링크마다 새 탭을 연다 → 이미 열린 같은 지도 탭이 있으면('jty_alive'+경로, 90초 안) 'jty_link'+경로 로 넘기고 이 탭은 닫는다.
//     PC 지도는 뒤로가기 버퍼(pushState)가 없어 새 탭 기록이 1칸이라 window.close() 가 된다(휴대폰 뷰어 index 머리와 같은 방식).
var _LINK_PATH = location.pathname.replace(/\.html?$/i, '');
function _linkParams(search){
  var q = new URLSearchParams(search || ''), o = {}, m;
  if ((m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q.get('pt') || ''))) o.pt = [+m[1], +m[2]];
  if (o.pt && (Math.abs(o.pt[0]) > 90 || Math.abs(o.pt[1]) > 180)) delete o.pt;
  if (q.get('lp')) o.lp = q.get('lp');
  if (/^[\w-]{10,}$/.test(q.get('gd') || '')) o.gd = q.get('gd');
  o.n = (q.get('n') || '').slice(0, 100);
  return (o.pt || o.lp || o.gd) ? o : null;
}
var _linkFirst = (function(){
  var o = _linkParams(location.search);
  if (!o) return null;
  try {
    if (history.length === 1 && Date.now() - (+localStorage.getItem('jty_alive' + _LINK_PATH) || 0) < 90000) {
      localStorage.setItem('jty_link' + _LINK_PATH, JSON.stringify({ q: location.search, t: Date.now() }));
      window.close();                                   // 닫히면 여기서 끝 — 못 닫으면 아래처럼 이 탭이 직접 연다
    }
  } catch(e){}
  try {                                                 // 다시 열 때 되풀이 안 하게 주소에서 지움(?pc 는 남김)
    var q = new URLSearchParams(location.search); ['pt','n','lp','gd'].forEach(function(k){ q.delete(k); });
    var rest = q.toString().replace(/=(&|$)/g, '$1');
    history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  } catch(e){}
  return o;
})();
function _openLink(o){
  var t0 = Date.now();
  (function wait(){
    if (!(typeof _mapReady === 'function' && _mapReady() && window.__showLiveMulti) && Date.now() - t0 < 20000) { setTimeout(wait, 300); return; }
    if (o.pt && window.__showLiveMulti) window.__showLiveMulti([{ name: o.n || (o.pt[0].toFixed(6) + ', ' + o.pt[1].toFixed(6)), path: null, lat: o.pt[0], lng: o.pt[1], has_gps: true }]);
    if (!o.lp && !o.gd) return;
    var tries = 0;
    (function send(){                                  // 사진위치표시가 켜져 있으면 PC 파일로(연결을 2.4초까지 기다림)
      if (o.lp && window.__wsSend && window.__wsSend({ type: 'preview_file', path: o.lp })) return;
      if (o.lp && ++tries < 8) { setTimeout(send, 300); return; }
      if (o.gd) { _linkDrivePhoto(o); return; }       // 꺼져 있으면 구글 드라이브에서 (2026-11-01)
      window.__setBadge && window.__setBadge(false, '⚠️ 사진위치표시가 꺼져 있어 사진은 못 띄움 — 위치만 표시');
    })();
  })();
}
// ── 사진위치표시가 꺼져 있을 때: 구글 드라이브에서 받아 지도에 올림(📂 열기와 같은 handleDroppedFiles) ──
//   토큰은 휴대폰 뷰어(htm/img/gdrive.js)와 같은 localStorage 'gdrive_token' — 같은 주소(junty75.github.io)라 함께 쓴다.
//   없거나 1시간 지나 만료면 「구글 로그인」 막대 → 누르면 작은 창으로 로그인(리디렉션 주소는 등록된 /img/ — 그쪽 gdrive.js 가 토큰을 저장하고
//   pending {popup:1} 이면 창을 닫는다) → 'gdrive_token' storage 이벤트로 이어서 받기. 지금 쓰는 지도 탭은 그대로 둔다.
var _GD_CLIENT_ID = '680805135587-9ttr17d5u8t1h93hb05u0je7c62p3b2a.apps.googleusercontent.com';   // htm/img/gdrive.js 와 같은 것
var _linkGdDone = {}, _linkGdWait = null;
function _linkBadge(t, ok){ window.__setBadge && window.__setBadge(ok !== false, t); }
function _gdLinkTok(){
  try { var t = JSON.parse(localStorage.getItem('gdrive_token') || 'null'); return t && t.t && t.exp > Date.now() ? t.t : null; } catch(e){ return null; }
}
async function _linkDrivePhoto(o){
  if (_linkGdDone[o.gd]) { _linkBadge('📷 ' + (o.n || '사진') + ' — 이미 지도에 올림'); return; }
  var tok = _gdLinkTok();
  if (!tok) { _linkLoginBar(o); return; }
  _linkBadge('☁ 드라이브에서 사진 받는 중... ' + (o.n || ''));
  try {
    var base = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(o.gd), h = { Authorization: 'Bearer ' + tok };
    var r1 = await fetch(base + '?fields=name,mimeType', { headers: h });
    if (r1.status === 401) { localStorage.removeItem('gdrive_token'); _linkLoginBar(o); return; }
    if (!r1.ok) throw new Error('HTTP ' + r1.status);
    var meta = await r1.json();
    var r2 = await fetch(base + '?alt=media', { headers: h });
    if (!r2.ok) throw new Error('HTTP ' + r2.status);
    var bl = await r2.blob();
    var f = new File([bl], meta.name || ((o.n || 'photo') + '.jpg'), { type: meta.mimeType || bl.type || 'image/jpeg' });
    _linkGdDone[o.gd] = 1;
    window.__removeLive && window.__removeLive();       // 위치 점 대신 사진 마커
    handleDroppedFiles([f], typeof vmap !== 'undefined' ? new Map() : undefined);
    _linkBadge('☁ ' + f.name);
  } catch(e) {
    _linkBadge('⚠️ 드라이브 사진을 못 받음 (' + e.message + ') — 위치만 표시', false);
  }
}
function _linkLoginBar(o){
  _linkGdWait = o;
  var bar = document.getElementById('jtyGdLoginBar');
  if (bar) return;
  bar = document.createElement('div'); bar.id = 'jtyGdLoginBar';
  bar.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:99999;background:#fff;border:1px solid #1a73e8;border-radius:8px;'
    + 'box-shadow:0 2px 10px rgba(0,0,0,.25);padding:10px 14px;font:14px sans-serif;display:flex;gap:10px;align-items:center;';
  bar.innerHTML = '<span>📷 사진을 보려면 구글 드라이브 로그인이 필요합니다 (1시간마다)</span>'
    + '<button id="jtyGdLoginGo" style="padding:6px 14px;background:#1a73e8;color:#fff;border:none;border-radius:6px;cursor:pointer;">구글 로그인</button>'
    + '<button id="jtyGdLoginX" style="padding:6px 10px;border:1px solid #ccc;background:#fff;border-radius:6px;cursor:pointer;">✕</button>';
  document.body.appendChild(bar);
  document.getElementById('jtyGdLoginX').onclick = function(){ bar.remove(); _linkGdWait = null; };
  document.getElementById('jtyGdLoginGo').onclick = function(){
    var st = Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { localStorage.setItem('gdrive_state', st); localStorage.setItem('gdrive_pending', JSON.stringify({ popup: 1 })); } catch(e){}
    window.open('https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(_GD_CLIENT_ID)
      + '&redirect_uri=' + encodeURIComponent('https://junty75.github.io/img/') + '&response_type=token'
      + '&scope=' + encodeURIComponent('https://www.googleapis.com/auth/drive') + '&include_granted_scopes=true&state=' + encodeURIComponent(st),
      'jtyGdLogin', 'width=520,height=680');
    _linkBadge('🔑 로그인 창에서 계정을 고르세요');
  };
}
window.addEventListener('storage', function(e){
  if (e.key !== 'gdrive_token' || !e.newValue || !_linkGdWait) return;
  var o = _linkGdWait; _linkGdWait = null;
  var bar = document.getElementById('jtyGdLoginBar'); if (bar) bar.remove();
  _linkDrivePhoto(o);
});
(function(){
  var KA = 'jty_alive' + _LINK_PATH, KL = 'jty_link' + _LINK_PATH;
  function beat(){ try { localStorage.setItem(KA, String(Date.now())); } catch(e){} }
  beat(); setInterval(beat, 20000);                     // 숨은 탭은 크롬이 1분에 한 번으로 늦춤 → 90초 기준
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) beat(); });
  window.addEventListener('pagehide', function(){ try { localStorage.removeItem(KA); } catch(e){} });
  window.addEventListener('storage', function(e){
    if (e.key !== KL || !e.newValue) return;
    var v; try { v = JSON.parse(e.newValue); } catch(er){ return; }
    if (!v || Date.now() - v.t > 15000) return;
    var o = _linkParams(v.q);
    if (o) { try { window.focus(); } catch(er){} _openLink(o); }
  });
  if (_linkFirst) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ _openLink(_linkFirst); });
    else _openLink(_linkFirst);
  }
})();

// ── 📁 경로폴더 — 엑셀 경로 수정 때 찾을 폴더 목록 관리 (창은 사진위치표시.py 가 띄운다) ──
function initRelinkDirsBtn(){
  const b = document.getElementById('relinkDirsBtn');
  if (!b) return;
  b.onclick = () => {
    if (!(window.__wsReady && window.__wsReady())) {
      alert('탐색기 연동 서버(사진위치표시.py)가 실행 중이어야 합니다.'); return;
    }
    window.__wsSend({ type: 'relink_dirs_dialog' });
    window.__setBadge && window.__setBadge(true, '📁 경로폴더 창이 열렸습니다 (작업표시줄 확인)');
  };
}
window.__onRelinkDirs = d => {
  const n = (d.dirs || []).length;
  window.__setBadge && window.__setBadge(true, d.saved ? ('📁 경로폴더 ' + n + '곳 저장') : '📁 경로폴더 — 바꾸지 않음');
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRelinkDirsBtn);
else initRelinkDirsBtn();

// ══════════════════════════════════════════════════
//  🧭 경로찾기 — gpx.studio 처럼 찍은 점 사이를 길 따라 잇는다 (2026-10-16)
//   · 선그리기를 그대로 쓰고, 클릭할 때마다 앞 점→새 점 구간을 길찾기 서버에서 받아 붙인다.
//     끝내기(우클릭·Alt)·자동저장·목록 추가는 선그리기와 같다.
//   · 길찾기 서버 두 곳(둘 다 OpenStreetMap 도로, 키 없음, CORS 허용):
//       OSRM    routing.openstreetmap.de/routed-{car,bike,foot} — 빠름, 옵션 없음(exclude 미지원)
//       BRouter brouter.de — 프로필·옵션(avoid_toll, avoid_motorways 등) 지원, 조금 느림, 고도(ele)도 준다
//       카카오  카카오모빌리티 자동차 길찾기 — PC 서버(사진위치표시.py)가 REST 키로 대신 묻는다(ws 'route_kakao', 2026-10-17).
//               OSM 에 없는 농로·마을길도 있어 '길 없는 곳 직선'이 크게 준다. 서버가 없으면(깃허브 페이지만 연 경우) 건너뜀.
//     옵션마다 ROUTE_OPTS 의 순서대로 시도하고, 다 실패하면 그 구간만 직선으로 잇는다.
//     길 끝이 찍은 점에서 ROUTE_GAP_M 넘게 떨어지면(그 근처 길이 지도 데이터에 없음) 다음 서버도 물어
//     빈 거리가 가장 짧은 결과를 쓴다 → 도보·등산 옵션도 OSM 에 길이 없으면 카카오로 메운다.
//       브이월드 연속수치지형도 도로중심선(LT_L_N3A0020000) — 모든 옵션의 맨 끝(2026-10-17). 길찾기 엔진이 없어 받아 온 선으로
//               페이지 안에서 최단경로(_vwGraphRoute, 휴대폰 gdrive.js 와 같은 코드). PC 서버(카카오)가 없을 때 농로를 메운다.
//   · 가까운길: 최단거리 옵션이 있는 자동차 서버가 없어 후보 여러 개(OSRM 대안경로 + BRouter car-eco) 중 가장 짧은 것.
//   · 찍은 점(경유점)을 기억한다 → 옵션을 바꾸면 그 경로를 새 옵션으로 다시 찾고(그리는 중·끝낸 경로 모두),
//     끝낸 경로는 item._routeWps / item._routeOpt 에 담긴다. 옵션 변경 대상: 그리는 중인 경로 → 사이드바에서 고른 경로 트랙 → 방금 끝낸 경로 순.
//   · 사이드바에서 트랙을 고르고 지도를 우클릭 → 경유지 추가 / 출발지 변경 / 도착지 변경 (mapCtxMenu 아래쪽)
//   · 페이지 어댑터: _drawStart() / _drawAppendPts([[lat,lng],..]) / _drawPopPts(n) / _drawLastPt() / _isDrawing()
//                   / _routeEndDraw() / _trackSetPts(item, [[lat,lng],..]) / _trackPtsOf(item)
// ══════════════════════════════════════════════════
var _routeOn = false;            // 지금 그리는 선이 경로찾기 선인지
var _routeSegs = [];             // 클릭마다 붙인 점 개수 (되돌리기용)
var _routeWps = [];              // 찍은 점(경유점) [[lat,lng],..] — _routeSegs 와 1:1
var _routeScratch = true;        // 빈 선에서 시작했는지 (false = 선그리기 중 이어서 시작 → 첫 경유점은 그리던 선의 끝점)
var _routeQ = Promise.resolve(); // 구간 요청 순서 보장
var _routeGen = 0;               // 끝내기/취소 후 늦게 온 응답 버리기용
var _routeLastItem = null;       // 방금 끝낸 경로 트랙 (옵션 변경·경유지 대상)
// 옵션 → 이름, 시도할 서버 목록  (o = OSRM 프로필, b = BRouter 프로필, p = BRouter 옵션)
//  k = 카카오 priority(RECOMMEND|TIME|DISTANCE), avoid = 카카오 회피('toll', 'motorway|toll'), v = 브이월드 도로중심선(옵션 무시, 최단거리)
var ROUTE_OPTS = {
  fast:     { name:'빠른길',       src:[{ k:'RECOMMEND' }, { o:'car' }, { b:'car-fast' }, { v:1 }] },
  motorway: { name:'고속도로 우선', src:[{ k:'TIME' }, { b:'car-fast' }, { o:'car' }, { v:1 }] },
  free:     { name:'무료도로',     src:[{ k:'RECOMMEND', avoid:'toll' }, { b:'car-fast', p:{ avoid_toll:1 } }, { v:1 }] },
  local:    { name:'일반도로',     src:[{ k:'RECOMMEND', avoid:'motorway|toll' }, { b:'car-fast', p:{ avoid_motorways:1, avoid_toll:1 } }, { v:1 }] },
  short:    { name:'가까운길',     src:[{ k:'DISTANCE' }, { o:'car', alt:1 }, { b:'car-eco' }, { v:1 }], pick:'short' },
  bike:     { name:'자전거도로',   src:[{ b:'trekking', p:{ stick_to_cycleroutes:1 } }, { b:'trekking' }, { o:'bike' }, { k:'DISTANCE' }, { v:1 }] },
  foot:     { name:'도보',         src:[{ o:'foot' }, { b:'shortest' }, { k:'DISTANCE' }, { v:1 }] },
  hike:     { name:'등산로',       src:[{ b:'hiking-mountain' }, { o:'foot' }, { k:'DISTANCE' }, { v:1 }] },
  line:     { name:'직선',         src:[] }
};
var ROUTE_GAP_M = 30;            // 길 끝과 찍은 점 사이가 이보다 멀면 '그 근처 길 없음'으로 보고 다음 서버도 물어 본다

// 경로 옵션 — 툴바 목록은 2026-10-17 에 뺐다(사용자 요청). 마지막에 고른 옵션(localStorage route_profile)을 쓰고,
// 바꾸는 곳은 경로 트랙 우클릭 메뉴 머리줄 목록(_routeSetOpt).
function _routeProfile(){
  const s = document.getElementById('routeProfile');
  let v = s && s.value;
  if (!s) { try { v = localStorage.getItem('route_profile'); } catch (e) {} }
  return ROUTE_OPTS[v] ? v : 'fast';
}
function _routeUiSync(){
  const b = document.getElementById('routeBtn');
  if (b) { b.style.background = _routeOn ? '#2d6cdf' : ''; b.style.color = _routeOn ? '#fff' : ''; }
}
// 고른 옵션 기억 (다음에 열어도 그대로) + 바꾸면 지금 경로를 새 옵션으로 다시 찾기
function _initRouteProfile(){
  const s = document.getElementById('routeProfile');
  if (!s) return;
  try { const v = localStorage.getItem('route_profile'); if (v && ROUTE_OPTS[v]) s.value = v; } catch (e) {}
  s.addEventListener('change', () => {
    try { localStorage.setItem('route_profile', s.value); } catch (e) {}
    s.blur();
    routeOptionChanged();
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _initRouteProfile);
else _initRouteProfile();
async function _routeGet(url, ms){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null; }
  catch (e) { return null; }
  finally { clearTimeout(t); }
}
// 카카오 길찾기 — PC 서버에 묻고 응답('route_kakao')을 기다린다. 서버 없음·실패·15초 넘으면 []
var _rkSeq = 0, _rkWait = {};
function _routeKakao(s, a, b){
  if (!(window.__wsReady && window.__wsReady() && window.__wsSend)) return Promise.resolve([]);
  const id = 'rk' + (++_rkSeq);
  return new Promise(res => {
    const t = setTimeout(() => { delete _rkWait[id]; res([]); }, 15000);
    _rkWait[id] = d => { clearTimeout(t); delete _rkWait[id];
      res(d.ok && d.pts && d.pts.length >= 2 ? [{ pts: d.pts, dist: +d.dist || 0, time: +d.time || 0, src: 'kakao' }] : []); };
    if (!window.__wsSend({ type: 'route_kakao', reqid: id, a: a, b: b, priority: s.k, avoid: s.avoid || '' })) {
      clearTimeout(t); delete _rkWait[id]; res([]);
    }
  });
}
window.__onRouteKakao = d => { const f = _rkWait[d.reqid]; if (f) f(d); };
// 서버 하나에 물어 경로 후보들 [{pts:[[lat,lng],..], dist(m), time(초)}] — 실패하면 []
async function _routeAsk(s, a, b){
  if (s.k) return _routeKakao(s, a, b);
  if (s.v) return _routeVworld(a, b);
  if (s.o) {
    const j = await _routeGet('https://routing.openstreetmap.de/routed-' + s.o + '/route/v1/driving/'
      + a[1] + ',' + a[0] + ';' + b[1] + ',' + b[0] + '?overview=full&geometries=geojson'
      + (s.alt ? '&alternatives=3' : ''), 15000);
    if (!j || j.code !== 'Ok' || !j.routes) return [];
    return j.routes.filter(r => r.geometry && r.geometry.coordinates.length >= 2)
      .map(r => ({ pts: r.geometry.coordinates.map(p => [p[1], p[0]]), dist: r.distance, time: r.duration }));
  }
  let url = 'https://brouter.de/brouter?lonlats=' + a[1] + ',' + a[0] + '|' + b[1] + ',' + b[0]
    + '&profile=' + s.b + '&alternativeidx=0&format=geojson';
  Object.keys(s.p || {}).forEach(k => { url += '&profile:' + k + '=' + s.p[k]; });
  const j = await _routeGet(url, 25000);
  const f = j && j.features && j.features[0];
  const c = f && f.geometry && f.geometry.coordinates;
  if (!c || c.length < 2) return [];
  c.forEach(p => { if (p.length > 2) _eleSet(p[1], p[0], p[2]); });   // BRouter 는 고도를 같이 준다
  const pr = f.properties || {};
  return [{ pts: c.map(p => [p[1], p[0]]), dist: +pr['track-length'] || 0, time: +pr['total-time'] || 0 }];
}

// ── 브이월드 도로중심선 길찾기 (2026-10-17, 휴대폰 gdrive.js vwSeg 이식) ──
//  연속수치지형도 도로중심선(LT_L_N3A0020000)을 JSONP 로 받아(CORS 헤더 없음) _vwGraphRoute 로 최단경로.
//  키: 페이지 키(깃허브 배포본은 github.io 도메인 등록 키 고정) — 2026-11-23 부터 어디서든 domain=github.io + Referer 없음.
//  a→b 가 4km 넘으면 받는 양이 많아 안 한다. 결과 [{pts, dist, time:0, src:'vworld'}] 또는 [].
var _vwCache = [];
function _vwKey(){
  try { if (window.JTY_API_KEYS && JTY_API_KEYS.vworld_key) return JTY_API_KEYS.vworld_key; } catch (e) {}
  try { return localStorage.getItem('vworld_key') || ''; } catch (e) { return ''; }
}
function _vwJsonp(url, ms){
  return new Promise(res => {
    const cb = '_vwcb' + Date.now().toString(36) + Math.floor(Math.random() * 1e6), s = document.createElement('script');
    const end = v => { clearTimeout(t); try { delete window[cb]; } catch (e) { window[cb] = undefined; } s.remove(); res(v); };
    const t = setTimeout(() => { window[cb] = function () {}; end(null); }, ms);
    window[cb] = j => end(j);
    s.onerror = () => end(null);
    s.referrerPolicy = 'no-referrer';   // 2026-11-23: localhost Referer 면 키가 거절됨 — domain 값으로만 인증
    s.src = url + '&callback=' + cb;
    document.head.appendChild(s);
  });
}
async function _vwRoads(box){
  const key = _vwKey(); if (!key) return null;
  // 2026-11-23 키 통일(55FD…): 데이터 API 는 github.io 도메인으로만 허용 — 로컬 모드도 같은 domain(+ Referer 없음)
  const dom = 'https://junty75.github.io';
  const base = 'https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_L_N3A0020000&key=' + key
    + '&domain=' + encodeURIComponent(dom) + '&geomFilter=BOX(' + box.map(v => v.toFixed(6)).join(',') + ')&crs=EPSG:4326&format=json&size=1000';
  const hit = _vwCache.find(c => c[0] === base); if (hit) return hit[1];
  let all = [];
  for (let pg = 1; pg <= 4; pg++) {
    const j = await _vwJsonp(base + '&page=' + pg, 10000), r = j && j.response;
    if (!r) return null;
    if (r.status === 'NOT_FOUND') break;
    if (r.status !== 'OK') return null;
    all = all.concat(r.result.featureCollection.features || []);
    if (pg >= +((r.page && r.page.total) || 1)) break;
  }
  _vwCache.push([base, all]); if (_vwCache.length > 8) _vwCache.shift();
  return all;
}
async function _routeVworld(a, b){
  const d = _routeHav(a, b);
  if (d > 4000 || navigator.onLine === false) return [];
  const m = Math.max(250, d * 0.2), dLat = m / 110540, dLng = m / (111320 * Math.cos(a[0] * Math.PI / 180));
  const box = [Math.min(a[1], b[1]) - dLng, Math.min(a[0], b[0]) - dLat, Math.max(a[1], b[1]) + dLng, Math.max(a[0], b[0]) + dLat];
  try {
    const f = await _vwRoads(box); if (!f || !f.length) return [];
    const r = _vwGraphRoute(f, a, b); if (!r || r.pts.length < 2) return [];
    return [{ pts: r.pts, dist: _routeLen(r.pts), time: 0, src: 'vworld' }];
  } catch (e) { console.warn('[route] vworld', e); return []; }
}
// 휴대폰 gdrive.js 의 vwGraphRoute 와 같은 코드 (고치면 두 곳 같이) — dist 는 _routeHav
function _vwGraphRoute(feats, a, b) {
  var lat0 = (a[0] + b[0]) / 2, KX = 111320 * Math.cos(lat0 * Math.PI / 180), KY = 110540;
  var xy = function (ll) { return [(ll[1] - a[1]) * KX, (ll[0] - a[0]) * KY]; };
  var ll = function (p) { return [a[0] + p[1] / KY, a[1] + p[0] / KX]; };
  var P = [], adj = [], grid = {};
  var gk = function (x, y) { return Math.floor(x / 2) + ',' + Math.floor(y / 2); };
  function node(p, tol) {
    var cx = Math.floor(p[0] / 2), cy = Math.floor(p[1] / 2);
    for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) {
      var c = grid[(cx + i) + ',' + (cy + j)]; if (!c) continue;
      for (var k = 0; k < c.length; k++) { var q = P[c[k]]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) <= tol) return c[k]; }
    }
    P.push(p); adj.push([]); var key = gk(p[0], p[1]); (grid[key] = grid[key] || []).push(P.length - 1);
    return P.length - 1;
  }
  var E = [];   // [u,v]
  function edge(u, v) { if (u === v) return; var w = Math.hypot(P[u][0] - P[v][0], P[u][1] - P[v][1]); adj[u].push([v, w]); adj[v].push([u, w]); E.push([u, v]); }
  var lines = [];
  feats.forEach(function (f) {
    var g = f.geometry; if (!g) return;
    var ls = g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
    ls.forEach(function (l) { if (l.length >= 2) lines.push(l.map(function (c) { return xy([c[1], c[0]]); })); });
  });
  // 끝점부터 노드로(1m 병합), 그다음 중간 꼭짓점(같은 자리만)
  var ends = lines.map(function (l) { return [node(l[0], 1), node(l[l.length - 1], 1)]; });
  lines.forEach(function (l, i) {
    var prev = ends[i][0];
    for (var k = 1; k < l.length; k++) {
      var cur = k === l.length - 1 ? ends[i][1] : node(l[k], 0.01);
      edge(prev, cur); prev = cur;
    }
  });
  if (!E.length) return null;
  // 가장 가까운 선분 위 점
  function proj(p, e) {
    var A = P[e[0]], B = P[e[1]], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
    var t = L ? Math.max(0, Math.min(1, ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / L)) : 0;
    var q = [A[0] + t * dx, A[1] + t * dy];
    return { q: q, t: t, d: Math.hypot(q[0] - p[0], q[1] - p[1]) };
  }
  // T자 길: 연결이 하나뿐인 끝점이 다른 선분 중간 2m 안이면 그 선분을 잘라 잇는다
  for (var n = 0, nP = P.length; n < nP; n++) {
    if (adj[n].length !== 1) continue;
    for (var ei = 0; ei < E.length; ei++) {
      var e = E[ei]; if (!e || e[0] === n || e[1] === n) continue;
      var r = proj(P[n], e);
      if (r.d <= 2 && r.t > 0 && r.t < 1) { splitAt(ei, n); break; }
    }
  }
  function unlink(u, v) { adj[u] = adj[u].filter(function (x) { return x[0] !== v; }); adj[v] = adj[v].filter(function (x) { return x[0] !== u; }); }
  function splitAt(ei, m) { var e = E[ei]; unlink(e[0], e[1]); E[ei] = null; edge(e[0], m); edge(m, e[1]); }
  function nearestEdge(p, ok) {
    var best = null;
    for (var i = 0; i < E.length; i++) {
      var e = E[i]; if (!e || (ok && !ok(e))) continue;
      var r = proj(p, e); if (!best || r.d < best.d) { best = r; best.i = i; }
    }
    return best;
  }
  function insert(s) {   // 선분 위 점을 노드로
    var e = E[s.i];
    if (s.t <= 0) return e[0]; if (s.t >= 1) return e[1];
    P.push(s.q); adj.push([]); var m = P.length - 1; splitAt(s.i, m); return m;
  }
  var pa = xy(a), pb = xy(b);
  var sa = nearestEdge(pa); var na = insert(sa);
  // a 에서 갈 수 있는 곳 전부 (다익스트라)
  var D = new Float64Array(P.length).fill(Infinity), prv = new Int32Array(P.length).fill(-1), done = new Uint8Array(P.length);
  D[na] = 0;
  var heap = [[0, na]];
  function push(x) { heap.push(x); var i = heap.length - 1; while (i) { var p = (i - 1) >> 1; if (heap[p][0] <= x[0]) break; heap[i] = heap[p]; i = p; } heap[i] = x; }
  function pop() { var top = heap[0], x = heap.pop(); if (heap.length) { var i = 0, n = heap.length; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < n && heap[l][0] < (m === i ? x[0] : heap[m][0])) m = l; if (r < n && heap[r][0] < (m === i ? x[0] : heap[m][0])) m = r; if (m === i) break; heap[i] = heap[m]; i = m; } heap[i] = x; } return top; }
  while (heap.length) {
    var t = pop(), u = t[1]; if (done[u]) continue; done[u] = 1;
    adj[u].forEach(function (x) { var nd = D[u] + x[1]; if (nd < D[x[0]]) { D[x[0]] = nd; prv[x[0]] = u; push([nd, x[0]]); } });
  }
  var sb = nearestEdge(pb, function (e) { return D[e[0]] < Infinity; });
  if (!sb) return null;
  var e = E[sb.i], A = P[e[0]], B = P[e[1]];
  var ca = D[e[0]] + Math.hypot(sb.q[0] - A[0], sb.q[1] - A[1]), cb = D[e[1]] + Math.hypot(sb.q[0] - B[0], sb.q[1] - B[1]);
  var path = [sb.q], v = ca <= cb ? e[0] : e[1];
  if (Math.hypot(P[v][0] - sb.q[0], P[v][1] - sb.q[1]) > 0.01) path.push(P[v]);
  while (prv[v] >= 0) { v = prv[v]; path.push(P[v]); }
  path.reverse();
  return { pts: path.map(ll), gapA: sa.d, gapB: sb.d };
}

// 두 점 사이 길 따라 {pts, dist, time} — 실패하면 null
//  찾은 구간은 기억해 둔다 — 지점 하나를 옮길 때 안 바뀐 구간까지 다시 묻지 않게 (PC 서버 연결 여부가 바뀌면 새로)
var _routeSegCache = new Map();
async function _routeFetch(a, b, opt){
  const k = [opt, window.__wsReady && window.__wsReady() ? 1 : 0, a[0].toFixed(6), a[1].toFixed(6), b[0].toFixed(6), b[1].toFixed(6)].join();
  if (_routeSegCache.has(k)) return _routeSegCache.get(k);
  const r = await _routeFetch0(a, b, opt);
  if (r) { _routeSegCache.set(k, r); if (_routeSegCache.size > 200) _routeSegCache.delete(_routeSegCache.keys().next().value); }
  return r;
}
async function _routeFetch0(a, b, opt){
  const o = ROUTE_OPTS[opt];
  if (!o || !o.src.length) return null;
  if (o.pick === 'short') {                       // 가까운길 — 후보 전부 받아 가장 짧은 것
    const all = [].concat(...await Promise.all(o.src.map(s => _routeAsk(s, a, b))));
    if (!all.length) return null;
    all.forEach(r => { r.gap = _routeGap(r, a, b); });
    // 찍은 점까지 오는 후보끼리만 거리 비교 (길이 중간에 끊겨 짧아 보이는 후보 제외)
    const near = all.filter(r => r.gap <= ROUTE_GAP_M);
    if (!near.length) return all.reduce((m, r) => (r.gap < m.gap ? r : m));
    return near.reduce((m, r) => (r.dist < m.dist ? r : m));
  }
  // 길 끝이 찍은 점 가까이 오는 첫 결과를 쓴다. 다 멀면(그 근처 길이 데이터에 없음) 빈 거리가 가장 짧은 것
  let best = null;
  for (const s of o.src) {
    const r = await _routeAsk(s, a, b);
    if (!r.length) continue;
    const g = _routeGap(r[0], a, b);
    if (g <= ROUTE_GAP_M) return r[0];
    if (!best || g < best.gap - 5) best = Object.assign(r[0], { gap: g });
  }
  return best;
}
// 길 처음·끝과 찍은 두 점 사이 빈 거리(m) 중 큰 쪽
function _routeGap(r, a, b){
  const p = r.pts;
  return Math.max(_routeHav(a, p[0]), _routeHav(b, p[p.length - 1]));
}
// 구간 좌표 다듬기 — 앞 점과 같은 첫 점은 빼고, 길 끝이 찍은 점과 떨어져 있으면 마저 잇는다
function _routeTrim(pts, last, to){
  pts = pts ? pts.slice() : [];
  if (pts.length && Math.abs(pts[0][0] - last[0]) < 1e-7 && Math.abs(pts[0][1] - last[1]) < 1e-7) pts.shift();
  const e = pts[pts.length - 1];
  if (!e || Math.abs(e[0] - to[0]) > 1e-6 || Math.abs(e[1] - to[1]) > 1e-6) pts.push([to[0], to[1]]);
  return pts;
}
function _routeHav(a, b){
  const R = 6371000, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function _routeLen(pts){ let d = 0; for (let i = 1; i < pts.length; i++) d += _routeHav(pts[i - 1], pts[i]); return d; }
function _routeFmtD(d){ return d >= 1000 ? (d / 1000).toFixed(2) + 'km' : Math.round(d) + 'm'; }
function _routeFmt(r){
  const m = Math.round(r.time / 60);
  return _routeFmtD(r.dist) + (r.time ? ' · 약 ' + (m >= 60 ? Math.floor(m / 60) + '시간 ' + (m % 60) + '분' : Math.max(1, m) + '분') : '');
}
// 경유점 전체를 한 옵션으로 다시 잇기 → {pts:[[lat,lng],..](첫 경유점 포함), counts:[1, 구간1 점수, ..], fails}
//  구간은 동시에 최대 3개씩 요청
async function _routeBuild(wps, opt){
  const n = wps.length - 1, res = new Array(n);
  let next = 0;
  const work = async () => { while (next < n) { const i = next++; res[i] = opt === 'line' ? null : await _routeFetch(wps[i], wps[i + 1], opt); } };
  await Promise.all([work(), work(), work()]);
  const pts = [wps[0].slice()], counts = [1];
  let fails = 0;
  for (let i = 0; i < n; i++) {
    if (!res[i] && opt !== 'line') fails++;
    const seg = _routeTrim(res[i] && res[i].pts, pts[pts.length - 1], wps[i + 1]);
    pts.push(...seg); counts.push(seg.length);
  }
  return { pts, counts, fails };
}
// 경로찾기 버튼 — 끄기 / 선그리기 중이면 그 선을 경로찾기로 / 아니면 새로 시작
function toggleRouteDraw(){
  if (_routeOn && _isDrawing()) { _routeOn = false; _routeUiSync(); _routeEndDraw(); return; }
  if (typeof areaMode !== 'undefined' && areaMode) stopAreaMeasure();   // 면적재기와 동시 사용 방지
  if (!_isDrawing()) _drawStart();
  const last = _drawLastPt();
  _routeOn = true; _routeSegs = []; _routeScratch = !last; _routeWps = last ? [last] : [];
  _routeUiSync();
  showSaveStatus('🧭 경로찾기(' + ROUTE_OPTS[_routeProfile()].name + ') — 지도를 차례로 클릭하면 길 따라 이어집니다 · 우클릭=끝내기 · Backspace=한 점 취소');
}
// 페이지의 끝내기 함수에서 routeDrawEnded() 앞에 불러 경유점을 받아 둔다 → 만든 항목에 _routeAttach
function _routeTake(){
  return (_routeOn && _routeScratch && _routeWps.length >= 2) ? { wps: _routeWps.map(p => p.slice()), opt: _routeProfile() } : null;
}
function _routeAttach(item, rt){
  if (!item || !rt) return;
  item._routeWps = rt.wps; item._routeOpt = rt.opt; _routeLastItem = item; _routePinItem = item;
}
// 선그리기가 끝날 때(페이지의 끝내기 함수에서) 부른다
function routeDrawEnded(){
  _routeGen++; _routeQ = Promise.resolve();
  _routeOn = false; _routeSegs = []; _routeWps = []; _routeUiSync();
}
// 지도 클릭 → 앞 점에서 이 점까지 길 따라 붙이기
function routeClick(lat, lng){
  const gen = _routeGen, prof = _routeProfile();
  _routeQ = _routeQ.then(async () => {
    if (gen !== _routeGen || !_isDrawing()) return;
    const last = _drawLastPt();
    if (!last) { _drawAppendPts([[lat, lng]]); _routeSegs.push(1); _routeWps.push([lat, lng]); return; }
    let r = null;
    if (prof !== 'line') {
      showSaveStatus('🧭 경로 계산 중… (' + ROUTE_OPTS[prof].name + ')');
      r = await _routeFetch(last, [lat, lng], prof);
      if (gen !== _routeGen || !_isDrawing()) return;
      if (!r) showSaveStatus('⚠️ 길을 찾지 못해 이 구간은 직선으로 이었습니다', false);
      else if (r.gap > ROUTE_GAP_M) showSaveStatus('🧭 ' + ROUTE_OPTS[prof].name + ' 구간 ' + _routeFmt(r)
        + ' · ⚠️ 끝 ' + Math.round(r.gap) + 'm 는 지도에 길이 없어 직선' + (window.__wsReady && window.__wsReady() ? '' : ' (PC 서버를 켜면 카카오 길찾기로 더 찾습니다)'), false);
      else showSaveStatus('🧭 ' + ROUTE_OPTS[prof].name + ' 구간 ' + _routeFmt(r) + (r.src === 'kakao' ? ' (카카오)' : r.src === 'vworld' ? ' (브이월드 도로중심선)' : ''));
    }
    const pts = _routeTrim(r && r.pts, last, [lat, lng]);
    _drawAppendPts(pts); _routeSegs.push(pts.length); _routeWps.push([lat, lng]);
  });
}
// Backspace/Esc/Ctrl+Z — 마지막 클릭 한 번 몫(구간 전체)을 지운다
function routeUndo(){
  _routeQ = _routeQ.then(() => {
    if (!_isDrawing() || !_drawLastPt()) return;
    _drawPopPts(_routeSegs.length ? _routeSegs.pop() : 1);
    if (_routeWps.length > (_routeScratch ? 0 : 1)) _routeWps.pop();
  });
}

// ── 그리는 중인 경로 전체를 다시 찾기 (옵션 변경·경유지 추가) ──
function _routeRedoDrawing(opt, why){
  const gen = _routeGen;
  _routeQ = _routeQ.then(async () => {
    if (gen !== _routeGen || !_isDrawing() || _routeWps.length < 2) return;
    const name = ROUTE_OPTS[opt].name;
    showSaveStatus('🧭 ' + (why || name + '(으)로 다시 찾는 중…') + ' (' + (_routeWps.length - 1) + '구간)');
    const b = await _routeBuild(_routeWps, opt);
    if (gen !== _routeGen || !_isDrawing()) return;
    _drawPopPts(_routeSegs.reduce((s, n) => s + n, 0));
    let pts = b.pts, counts = b.counts;
    if (!_routeScratch) { pts = pts.slice(1); counts = counts.slice(1); }   // 첫 경유점 = 그리던 선의 끝점(이미 있음)
    _drawAppendPts(pts); _routeSegs = counts;
    showSaveStatus('🧭 ' + name + ' 경로 · 총 ' + _routeFmtD(_routeLen(b.pts))
      + (b.fails ? ' · ⚠️ ' + b.fails + '구간은 길을 못 찾아 직선' : ''), !b.fails);
  });
}
// ── 끝낸 경로 트랙 다시 찾기 ──
//  wps = 새 지점들(없으면 지금 지점 그대로). 찾은 뒤에 한꺼번에 바꾸고 Ctrl+Z 로 되돌릴 수 있다. Esc = 중단(경로 그대로)
async function _routeRedoItem(item, opt, why, wps){
  if (_routeBusy) { showSaveStatus('🧭 다시 찾는 중입니다 (Esc = 중단)'); return false; }
  const name = ROUTE_OPTS[opt].name;
  const w = (wps || item._routeWps).map(p => p.slice());
  const before = { pts: _trackPtsOf(item), wps: item._routeWps ? item._routeWps.map(p => p.slice()) : null, opt: item._routeOpt };
  const tk = _routeBusy = { item, wps: w, off: false };
  _routePinsSync();
  showSaveStatus('🧭 ' + (why || '"' + (item.name || '경로') + '" ' + name + '(으)로 다시 찾는 중…'));
  let b;
  try { b = await _routeBuild(w, opt); }
  finally { if (_routeBusy === tk) _routeBusy = null; }
  if (tk.off || !allItems.includes(item)) return false;
  if (JSON.stringify(_trackPtsOf(item)) !== JSON.stringify(before.pts)) {
    showSaveStatus('🧭 찾는 사이 경로가 바뀌어 적용하지 않았습니다', false); return false;
  }
  const put = s => {
    if (!allItems.includes(item)) return;
    if (s.wps) item._routeWps = s.wps.map(p => p.slice()); else delete item._routeWps;
    if (s.opt) item._routeOpt = s.opt; else delete item._routeOpt;
    _trackSetPts(item, s.pts); _routePinsSync();
  };
  const after = { pts: b.pts, wps: w, opt };
  put(after);
  if (before.pts) try { pushHistory({ undo(){ put(before); }, redo(){ put(after); } }); } catch (e) {}
  showSaveStatus('🧭 "' + (item.name || '경로') + '" ' + name + ' 경로 · 총 ' + _routeFmtD(_routeLen(b.pts))
    + (w.length > 2 ? ' · 경유지 ' + (w.length - 2) + '곳' : '')
    + (b.fails ? ' · ⚠️ ' + b.fails + '구간은 길을 못 찾아 직선' : ''), !b.fails);
  return true;
}
// 대상 경로 트랙 — 사이드바에서 고른 경로 트랙들, 없으면 방금 끝낸 경로
function _routeTargets(){
  let sel = [];
  try { sel = [...selectedItems].map(i => getFilteredItems()[i]).filter(it => it && it.type === 'track' && it._routeWps); } catch (e) {}
  if (sel.length) return sel;
  return (_routeLastItem && allItems.includes(_routeLastItem)) ? [_routeLastItem] : [];
}
// 옵션 목록을 바꿨을 때
function routeOptionChanged(){
  const opt = _routeProfile();
  if (_routeOn && _isDrawing()) {
    if (_routeWps.length >= 2) _routeRedoDrawing(opt);
    else showSaveStatus('🧭 경로찾기 — ' + ROUTE_OPTS[opt].name);
    return;
  }
  if (_isDrawing()) return;
  const items = _routeTargets();
  if (!items.length) { showSaveStatus('🧭 ' + ROUTE_OPTS[opt].name + ' — 다음 경로찾기부터 적용'); return; }
  (async () => { for (const it of items) await _routeRedoItem(it, opt); })();
}

// ── 사이드바에서 고른 트랙 + 지도 우클릭 → 경유지 추가 / 출발지 변경 / 도착지 변경 ──
//   우클릭한 곳을 경유지(돌아가는 거리가 가장 적게 늘어나는 구간에 끼움)·출발지·도착지로 바꾸고 다시 찾는다.
//   길찾기로 만든 트랙이 아니면(직접 그린 선·열어 온 GPS 트랙) 물어본 뒤 시작점→끝점 경로로 새로 찾는다.
function _routeViaIndex(wps, p){
  let best = 1, bestAdd = Infinity;
  for (let i = 0; i < wps.length - 1; i++) {
    const add = _routeHav(wps[i], p) + _routeHav(p, wps[i + 1]) - _routeHav(wps[i], wps[i + 1]);
    if (add < bestAdd) { bestAdd = add; best = i + 1; }
  }
  return best;
}
function _routeSelTrack(){
  try { return [...selectedItems].map(i => getFilteredItems()[i]).find(it => it && it.type === 'track') || null; }
  catch (e) { return null; }
}
function _routeCtxClose(){
  const m = document.getElementById('routeCtxMenu');
  if (m) m.remove();
  document.removeEventListener('mousedown', _routeCtxOutside, true);
  document.removeEventListener('keydown', _routeCtxKey, true);
}
function _routeCtxOutside(e){ const m = document.getElementById('routeCtxMenu'); if (m && !m.contains(e.target)) _routeCtxClose(); }
function _routeCtxKey(e){ if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _routeCtxClose(); } }
// 지도 빈 곳 우클릭 메뉴 (2026-10-17) — 마커 입력 / 문자 입력 / 거리 재기 / 면적 재기 / 경로 찾기.
// 사이드바에서 트랙을 골라 두었으면 그 대신 경유지 추가 / ✂ 경로 자르기 / 지점 삭제 / 출발지 변경 / 도착지 변경 만 띄운다.
// 페이지 어댑터: _ctxMarkerAt(lat,lng) · _ctxTextAt(lat,lng) · _ctxAreaAt(lat,lng). 거리 = 선 그리기, 경로 = 경로찾기를 그 점에서 시작.
// 메뉴를 띄웠으면 true (페이지는 원래 우클릭 동작을 건너뜀)
function mapCtxMenu(x, y, lat, lng, item){
  if (_isDrawing()) return false;
  if (routeCutCancel()) return true;   // ✂ 자르기 중 우클릭 = 취소
  _routeCtxClose();
  const m = document.createElement('div');
  m.id = 'routeCtxMenu';
  m.style.cssText = 'position:fixed;z-index:100000;background:#fff;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.25);overflow:hidden;min-width:170px;font-size:14px;';
  const btn = (t, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t;
    b.style.cssText = 'display:block;width:100%;padding:9px 16px;border:none;background:none;text-align:left;font-size:14px;cursor:pointer;font-family:inherit;';
    b.onmouseenter = () => { b.style.background = '#e8f0fe'; };
    b.onmouseleave = () => { b.style.background = 'none'; };
    b.onclick = e => { e.stopPropagation(); _routeCtxClose(); if (fn) fn(); };
    m.appendChild(b);
  };
  const sep = () => { const d = document.createElement('div'); d.className = 'ctxSep'; d.style.cssText = 'height:1px;margin:4px 0;background:#dadce0;'; m.appendChild(d); };   // 구분선(2026-12-25)
  // item = 선 위 우클릭한 경로. 방금 끝낸 경로는 고르지 않았어도 그 지점 표시 위면 경로 메뉴
  const act = _routeActive(), pinI = act && act.it ? _routePinAt(act, x, y) : -1;
  const it = item || _routeSelTrack() || (pinI >= 0 ? act.it : null);
  const single = !!(it && _trackPtsOf(it));
  const cutOnly = !single && !!(it && it._routeCut && _trackPartsOf(it));   // 잘라서 조각이 여럿인 경로 → 자르기만
  if (single || cutOnly) {
    // 트랙을 골라 둔 상태 → 경로 편집 메뉴만 (2026-10-17 사용자 요청)
    // 머리줄 = 트랙 이름 + 경로 옵션 목록(바꾸면 그 옵션으로 다시 찾기, 2026-10-17)
    const head = document.createElement('div');
    head.style.cssText = 'padding:6px 10px 6px 14px;background:#f1f3f4;color:#555;font-size:12px;white-space:nowrap;display:flex;align-items:center;gap:6px;max-width:300px;';
    const hn = document.createElement('span');
    hn.style.cssText = 'overflow:hidden;text-overflow:ellipsis;';
    hn.textContent = '🧭 ' + (it.name || '트랙');
    const hs = document.createElement('select');
    hs.style.cssText = 'font-size:12px;padding:2px;flex:none;';
    hs.title = '경로 옵션 — 바꾸면 이 경로를 그 옵션으로 다시 찾습니다';
    const curOpt = it._routeOpt && ROUTE_OPTS[it._routeOpt] ? it._routeOpt : _routeProfile();
    Object.keys(ROUTE_OPTS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = ROUTE_OPTS[k].name; if (k === curOpt) o.selected = true; hs.appendChild(o); });
    hs.onchange = () => { const v = hs.value; _routeCtxClose(); _routeSetOpt(it, v); };
    head.appendChild(hn); if (single) head.appendChild(hs);
    m.appendChild(head);
    if (single) {
      btn('📍 경유지 추가', () => _routeEditWp(it, 'via', [lat, lng]));
      btn('✂ 경로 자르기', () => routeCutStart(it));   // 2026-11-17 — 두 점 사이 구간 지우기
      [['del', '❌ 지점 삭제'], ['start', '🚩 출발지 변경'], ['end', '🏁 도착지 변경']].forEach(([k, t]) => btn(t, () => _routeEditWp(it, k, [lat, lng])));
      if (it._routeWps && it._routeWps.length >= 2) btn('🔁 출발지 ↔ 도착지 바꾸기', () => _routeEditWp(it, 'swap'));   // 2026-12-21
    } else btn('✂ 경로 자르기', () => routeCutStart(it));
  } else {
    // 순서(2026-12-25 사용자 요청): 여기 주소 · 경로 찾기 · 거리 재기 · 면적 재기 · 문자 입력 · 마커 입력 · 취소
    btn('🏠 여기 주소', () => hereAddrShow(lat, lng));   // 2026-12-25
    btn('🧭 경로 찾기', () => { toggleRouteDraw(); routeClick(lat, lng); });
    sep();
    btn('📏 거리 재기 (Alt)', () => {
      if (typeof areaMode !== 'undefined' && areaMode) stopAreaMeasure();
      _drawStart(); _drawAppendPts([[lat, lng]]);
      showSaveStatus('📏 거리 재기 — 지도를 클릭해 점 찍기 · 우클릭=끝내기(목록에 트랙으로) · Backspace=한 점 취소');
    });
    btn('📐 면적 재기', () => _ctxAreaAt(lat, lng));
    sep();
    btn('📝 문자 입력', () => _ctxTextAt(lat, lng));
    btn('📍 마커 입력', () => _ctxMarkerAt(lat, lng));
  }
  btn('✕ 취소', null);
  document.body.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + 'px';
  m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + 'px';
  setTimeout(() => {
    document.addEventListener('mousedown', _routeCtxOutside, true);
    document.addEventListener('keydown', _routeCtxKey, true);
  }, 0);
  return true;
}
// 선 위 우클릭 — 사이드바에서 고른 경로 트랙의 선이면 선 메뉴 대신 경로 편집 메뉴(2026-10-17). 띄웠으면 true
//  페이지의 showPolyMenu 맨 앞에서 부른다. obj = 카카오 Polyline/Polygon 또는 브이월드 레이어. 어댑터 _ctxLatLngAt(x,y) → [lat,lng]
function routeCtxOnPoly(x, y, obj){
  if (_isDrawing()) return false;
  if (routeCutCancel()) return true;   // ✂ 자르기 중 우클릭 = 취소
  const it = _routeSelTrack() || (_routeActive() || {}).it;
  if (!it || !(_trackPtsOf(it) || (it._routeCut && _trackPartsOf(it)))) return false;
  if (!(it.polyline === obj || it.polyLyr === obj || (it.extraOverlays || []).includes(obj))) return false;
  const ll = _ctxLatLngAt(x, y);
  if (!ll) return false;
  return mapCtxMenu(x, y, ll[0], ll[1], it);
}
// 고칠 지점들(복사본) — 경로찾기로 만든 트랙이 아니면 확인 후 시작점·끝점. 취소면 null
function _routeWpsOf(it, opt){
  if (it._routeWps && it._routeWps.length >= 2) return it._routeWps.map(p => p.slice());
  const pts = _trackPtsOf(it);
  if (!pts || pts.length < 2) return null;
  if (!confirm('"' + (it.name || '트랙') + '" 은(는) 경로찾기로 만든 트랙이 아닙니다.\n'
    + '시작점→끝점을 ' + ROUTE_OPTS[opt].name + ' 경로로 새로 찾아 이 트랙을 바꿀까요?')) return null;
  return [pts[0], pts[pts.length - 1]];
}
// 경로 옵션 바꾸기 (경로 메뉴 머리줄 목록)
async function _routeSetOpt(it, opt){
  if (!ROUTE_OPTS[opt]) return;
  const w = _routeWpsOf(it, opt); if (!w) return;
  try { localStorage.setItem('route_profile', opt); } catch (e) {}   // 다음 새 경로도 이 옵션으로
  await _routeRedoItem(it, opt, ROUTE_OPTS[opt].name + '(으)로 다시 찾는 중…', w);
}
async function _routeEditWp(it, kind, p){
  // 지점 삭제 — 우클릭한 곳에서 가장 가까운 지점(출발·경유·도착)을 빼고 다시 찾는다. 2개 남으면 못 지움
  if (kind === 'del' && (!it._routeWps || it._routeWps.length <= 2)) {
    showSaveStatus('❌ 지울 수 있는 경유지가 없습니다 (출발지·도착지만 남음)', false);
    return;
  }
  const opt = _routeItemOpt(it), w = _routeWpsOf(it, opt); if (!w) return;
  if (kind === 'via') w.splice(_routeViaIndex(w, p), 0, p);
  else if (kind === 'del') {
    let k = 0;
    w.forEach((q, i) => { if (_routeHav(q, p) < _routeHav(w[k], p)) k = i; });
    w.splice(k, 1);
  }
  else if (kind === 'swap') w.reverse();      // 경유 순서도 거꾸로
  else if (kind === 'start') w[0] = p;
  else w[w.length - 1] = p;
  const why = { via: '경유지 넣고', del: '지점 지우고', start: '출발지 바꾸고', end: '도착지 바꾸고', swap: '출발지·도착지 맞바꾸고' }[kind] + ' 다시 찾는 중…';
  await _routeRedoItem(it, opt, why, w);
}

// ── 🚩 경로 지점 표시(출 · 1 · 2 · 도) + 끌어서 고치기 (2026-12-21, 웹캐드 js/route.js 와 같은 조작) ──
//   · 표시 대상: 그리는 중인 경로(보기만) → 사이드바에서 고른 경로 트랙(하나만 골랐을 때) → 방금 끝낸 경로(_routePinItem, 지도 클릭·Esc·다른 선택이면 사라짐)
//   · 지점 표시를 끌면 그 지점을 옮겨 다시 찾고, 경로 선을 끌면 그 자리를 누른 구간의 경유지로 넣는다. Esc = 취소, Ctrl+Z = 되돌리기.
//   · 표시 자체는 마우스를 안 받는다(pointer-events:none) — window 캡처에서 화면 거리로 직접 찾는다(사진·문자 길게 누르기보다 먼저).
//   · 지점은 item._routeWps 에만 있다 → KMZ 로 저장했다 다시 연 트랙에는 표시가 없다(우클릭 메뉴에서 출발지·옵션 등을 바꾸면 다시 경로가 됨).
//   · 페이지 어댑터: _ctxPin(lat,lng,el) → {set(lat,lng), remove()} · _llClient(lat,lng) → [화면x, 화면y] · _ctxLatLngAt(x,y) · _mapDragLock(on) · _ctxObjAt(x,y) → 그 자리에 마커·사진·문자가 있으면 true
var _routePinItem = null;    // 방금 끝낸 경로 (고르지 않아도 지점 표시)
var _routeBusy = null;       // 다시 찾는 중 { item, wps, off }
var _routeDrag = null;       // 끄는 중 { it, i | via, ins, p, on, x, y, id }
var _routePins = [], _routePinSig = '', _routeNoClickUntil = 0, _routeHover = null;
var ROUTE_PIN_R = 13;        // 지점 표시로 보는 거리(px)
var ROUTE_LINE_R = 9;        // 선으로 보는 거리(px)

function _routeActive(){
  try {
    if (_isDrawing()) return _routeOn && _routeWps.length ? { wps: _routeWps, draw: true } : null;
    if (visibility.track === false) return null;
    let it = null;
    if (selectedItems.size) { _routePinItem = null; if (selectedItems.size === 1) it = _lastFiltered[[...selectedItems][0]]; }
    else it = _routePinItem;
    if (!it || it.type !== 'track' || !allItems.includes(it)) return null;
    const wps = _routeBusy && _routeBusy.item === it ? _routeBusy.wps : it._routeWps;
    return wps && wps.length >= 2 ? { it, wps } : null;
  } catch (e) { return null; }
}
function _routePinsSync(){
  const a = _routeActive(), d = _routeDrag;
  let wps = a ? a.wps : [];
  if (a && d && d.on && d.it === a.it) { wps = wps.slice(); if (d.via) wps.splice(d.ins, 0, d.p); else wps[d.i] = d.p; }
  const busy = !!(a && _routeBusy && _routeBusy.item === a.it);
  const sig = a ? (a.draw ? 'd' : 'i') + (busy ? 'b' : '') + wps.length : '';
  if (sig === _routePinSig && _routePins.length === wps.length) {      // 개수·상태 그대로 → 자리만 맞춤
    wps.forEach((p, i) => { const o = _routePins[i]; if (o.p[0] !== p[0] || o.p[1] !== p[1]) { o.ov.set(p[0], p[1]); o.p = p.slice(); } });
    return;
  }
  _routePins.forEach(o => o.ov.remove());
  _routePinSig = sig;
  _routePins = wps.map((p, i) => {
    const st = !i, en = !a.draw && i === wps.length - 1, el = document.createElement('div');
    el.className = 'jtyRoutePin';
    el.textContent = st ? '출' : en ? '도' : String(i);
    el.style.cssText = 'width:22px;height:22px;box-sizing:border-box;border-radius:50%;border:2px solid #fff;color:#fff;font:bold 11px/18px sans-serif;text-align:center;'
      + 'box-shadow:0 1px 5px rgba(0,0,0,.6);pointer-events:none;user-select:none;background:' + (st ? '#1e8e3e' : en ? '#d93025' : '#1a73e8') + ';opacity:' + (busy ? '.55' : '1') + ';';
    return { p: p.slice(), ov: _ctxPin(p[0], p[1], el) };
  });
}
// 화면 자리의 지점 번호, 없으면 -1
function _routePinAt(a, x, y){
  let best = -1, bd = ROUTE_PIN_R;
  a.wps.forEach((p, i) => { const q = _llClient(p[0], p[1]); if (!q) return; const d = Math.hypot(q[0] - x, q[1] - y); if (d <= bd) { bd = d; best = i; } });
  return best;
}
// 화면 자리의 경로 선 → { ins: 경유지를 끼울 번호, pt }, 선 위가 아니면 null
function _routeLineAt(a, x, y){
  const pts = _trackPtsOf(a.it), ll = _ctxLatLngAt(x, y), l2 = _ctxLatLngAt(x + 10, y);
  if (!pts || !ll || !l2) return null;
  const q = _cutProj([pts], ll);
  if (!q || q.d > _routeHav(ll, l2) / 10 * ROUTE_LINE_R) return null;
  // 끼울 구간 — 지점마다 선 위 자리를 앞에서부터 차례로 찾는다(왕복·겹친 길에서도 순서가 안 뒤집히게)
  const k = q.i + q.t; let from = 0, ins = 1;
  for (let i = 1; i < a.wps.length - 1; i++) {
    let bi = from, bd = Infinity;
    for (let j = from; j < pts.length; j++) { const d = _routeHav(pts[j], a.wps[i]); if (d < bd - 0.01) { bd = d; bi = j; if (d < 0.05) break; } }
    from = bi; if (bi <= k) ins = i + 1;
  }
  return { ins, pt: q.pt };
}
// 지도 위이고 다른 모드가 아닐 때만
function _routeDragOk(e){
  const box = document.getElementById('map') || document.getElementById('vmap');
  if (!box || !e.target || !box.contains(e.target) || e.ctrlKey || e.shiftKey || e.altKey) return false;
  if (e.target.closest('button,input,textarea,select,a')) return false;
  if (_isDrawing() || _routeCutSt || eraseMode || areaMode || textMode || textMovePending || roadviewPickMode || locPickMode) return false;
  return true;
}
function _routeHoverSet(pt){      // 선 위에 마우스 = 흰 손잡이 (끌면 경유지)
  if (!pt) { if (_routeHover) _routeHover.style.display = 'none'; return; }
  if (!_routeHover) {
    _routeHover = document.createElement('div');
    _routeHover.id = 'jtyRouteHover';
    _routeHover.style.cssText = 'position:fixed;z-index:900;width:12px;height:12px;margin:-6px 0 0 -6px;box-sizing:border-box;border-radius:50%;background:#fff;border:3px solid #1a73e8;box-shadow:0 0 4px rgba(0,0,0,.5);pointer-events:none;';
    document.body.appendChild(_routeHover);
  }
  const q = _llClient(pt[0], pt[1]); if (!q) return;
  _routeHover.style.display = ''; _routeHover.style.left = q[0] + 'px'; _routeHover.style.top = q[1] + 'px';
}
function _routeRubber(){      // 끄는 동안 이웃 지점까지 점선
  let s = document.getElementById('jtyRouteRubber');
  const d = _routeDrag;
  if (!d || !d.on) { if (s) s.remove(); return; }
  if (!s) {
    s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.id = 'jtyRouteRubber';
    s.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:899;pointer-events:none;';
    document.body.appendChild(s);
  }
  const w = d.wps, nb = d.via ? [w[d.ins - 1], w[d.ins]] : [w[d.i - 1], w[d.i + 1]], c = _llClient(d.p[0], d.p[1]);
  s.innerHTML = nb.filter(Boolean).map(p => { const q = _llClient(p[0], p[1]);
    return ['#fff" stroke-width="5', '#1a73e8" stroke-width="2.5'].map(k => '<line x1="' + q[0] + '" y1="' + q[1] + '" x2="' + c[0] + '" y2="' + c[1] + '" stroke-dasharray="7 5" stroke="' + k + '"/>').join('');
  }).join('');
}
function _routeDragEnd(){
  const d = _routeDrag; if (!d) return null;
  _routeDrag = null;
  _mapDragLock(false);
  try { _setMapCursor(''); } catch (e) {}
  if (d.on) _routeNoClickUntil = Date.now() + 400;      // 놓을 때 지도 클릭으로 넘어가지 않게
  _routeRubber(); _routeHoverSet(null); _routePinsSync();
  return d;
}
(function _installRouteDrag(){
  let hoverT = 0, cur = false;
  const setCur = on => { if (on === cur) return; cur = on; try { _setMapCursor(on ? 'pointer' : ''); } catch (e) {} };
  window.addEventListener('pointerdown', e => {
    if (e.button !== 0 || _routeDrag || !_routeDragOk(e)) return;
    const a = _routeActive(); if (!a || a.draw) return;
    const i = _routePinAt(a, e.clientX, e.clientY);
    const ln = i < 0 && !_ctxObjAt(e.clientX, e.clientY) ? _routeLineAt(a, e.clientX, e.clientY) : null;
    if (i < 0 && !ln) return;
    if (_routeBusy) { if (i >= 0) { e.stopPropagation(); } showSaveStatus('🧭 다시 찾는 중입니다 (Esc = 중단)'); return; }
    _routeDrag = { it: a.it, wps: a.wps.map(p => p.slice()), i, via: !!ln, ins: ln ? ln.ins : 0, p: ln ? ln.pt : a.wps[i].slice(), on: false, x: e.clientX, y: e.clientY, id: e.pointerId, pin: i >= 0 };
    _mapDragLock(true);
    if (i >= 0) e.stopPropagation();      // 지점 표시 = 누름을 여기서 받음. 선 = 안 끌고 떼면 보통 클릭 그대로
  }, true);
  window.addEventListener('mousedown', e => { if (_routeDrag && _routeDrag.pin && e.button === 0) { e.stopPropagation(); e.preventDefault(); } }, true);
  window.addEventListener('pointermove', e => {
    const d = _routeDrag;
    if (d) {
      if (e.pointerId !== d.id) return;
      if (!d.on) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 4) return;
        d.on = true; _routeHoverSet(null);
        try { _setMapCursor('move'); } catch (er) {}
        cur = false;
        showSaveStatus(d.via ? '📍 놓는 자리가 경유지가 됩니다 (Esc = 취소)' : '✥ ' + _routeWpName(d.wps, d.i) + ' 옮기기 — 놓으면 다시 찾습니다 (Esc = 취소)');
      }
      const ll = _ctxLatLngAt(e.clientX, e.clientY); if (ll) d.p = ll;
      _routePinsSync(); _routeRubber();
      return;
    }
    const now = Date.now(); if (now - hoverT < 40) return; hoverT = now;
    if (e.buttons || (!_routePins.length && !cur)) { _routeHoverSet(null); return; }
    const a = _routeDragOk(e) && !_routeBusy ? _routeActive() : null;
    if (!a || a.draw) { _routeHoverSet(null); if (cur) { if (_isDrawing()) cur = false; else setCur(false); } return; }
    const i = _routePinAt(a, e.clientX, e.clientY);
    const ln = i < 0 && !_ctxObjAt(e.clientX, e.clientY) ? _routeLineAt(a, e.clientX, e.clientY) : null;
    _routeHoverSet(ln && ln.pt); setCur(i >= 0 || !!ln);
  }, true);
  window.addEventListener('pointerup', e => {
    if (!_routeDrag || e.pointerId !== _routeDrag.id) return;
    const d = _routeDragEnd();
    if (d.pin) _routeNoClickUntil = Date.now() + 400;
    if (!d.on || !allItems.includes(d.it)) return;
    const w = d.wps;
    if (d.via) w.splice(d.ins, 0, d.p); else w[d.i] = d.p;
    _routeRedoItem(d.it, _routeItemOpt(d.it), d.via ? '경유지 넣고 다시 찾는 중…' : _routeWpName(w, d.i) + ' 옮기고 다시 찾는 중…', w);
  }, true);
  window.addEventListener('pointercancel', () => { _routeDragEnd(); }, true);
  window.addEventListener('blur', () => { _routeDragEnd(); });
  window.addEventListener('wheel', () => { _routeHoverSet(null); if (_routeDrag && _routeDrag.on) setTimeout(_routeRubber, 300); }, { capture: true, passive: true });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (_routeDrag) { e.preventDefault(); e.stopImmediatePropagation(); const on = _routeDrag.on; _routeDragEnd(); if (on) showSaveStatus('🧭 옮기기 취소'); return; }
      if (_routeBusy) { e.preventDefault(); e.stopImmediatePropagation(); _routeBusy.off = true; _routeBusy = null; _routePinsSync(); showSaveStatus('🧭 중단했습니다 — 경로는 그대로입니다'); return; }
      if (_routePinItem && !document.getElementById('routeCtxMenu')) { _routePinItem = null; _routePinsSync(); }
      return;
    }
    // Ctrl+Delete = 화면 초기화 (2026-12-21). 입력칸 안에서는 원래 동작(뒤 낱말 지우기)
    if (e.key === 'Delete' && e.ctrlKey && !e.shiftKey && !e.altKey) {
      const t = e.target;
      if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      resetAll(); showSaveStatus('🧹 화면 초기화 (Ctrl+Delete)');
    }
  }, true);
  setInterval(_routePinsSync, 200);      // 선택·삭제·되돌리기 등 어디서 바뀌어도 따라가게
})();
function _routeWpName(w, i){ return i === 0 ? '출발지' : i === w.length - 1 ? '도착지' : '경유지 ' + i; }
function _routeItemOpt(it){ return it._routeOpt && ROUTE_OPTS[it._routeOpt] ? it._routeOpt : _routeProfile(); }
// 화면 초기화 때 경로찾기 상태 정리 (두 페이지 resetAll 맨 앞)
function routeReset(){
  _routeDragEnd();
  if (_routeBusy) { _routeBusy.off = true; _routeBusy = null; }
  routeCutCancel(true); routeDrawEnded();
  _routePinItem = null; _routeLastItem = null;
}

// ── ✂ 경로 자르기 (2026-11-17) — 경로 메뉴에서 누른 뒤 선 위 두 점을 차례로 클릭 → 그 사이 구간을 지운다 ──
//   · 가운데를 자르면 남은 두 조각은 **한 항목(묶음선)** 그대로(사용자 요청) — it._routeCut = true 로 표시해 두고,
//     조각이 여럿이면 경로 메뉴에는 머리줄 + 자르기만 나온다(경유지·옵션 다시 찾기는 한 줄 경로일 때만).
//   · 끝 쪽을 잘라 한 줄만 남으면 경유점도 맞춰 줄여 계속 경로로 쓸 수 있다.
//   · 취소: 안내줄의 [✕ 취소] · Esc · 지도 우클릭. 되돌리기: Ctrl+Z.
//   · 페이지 어댑터: _trackPartsOf(it) → [[[lat,lng],..],..] (선만 든 트랙, 아니면 null) · _trackSetParts(it, parts) · _ctxDot(lat,lng) → {remove()}
//     지도 클릭 받기: 페이지 지도 클릭 처리 맨 앞에서 routeCutPick(lat,lng) 가 true 면 그 클릭은 끝.
var _routeCutSt = null;   // { it, a: 첫 점 투영 | null, dot, bar }
function _cutProj(parts, p){
  const r = Math.PI / 180, c = Math.cos(p[0] * r), X = q => [(q[1] - p[1]) * c * 111320, (q[0] - p[0]) * 110540];
  let best = null;
  parts.forEach((pa, k) => {
    for (let i = 0; i < pa.length - 1; i++) {
      const a = X(pa[i]), b = X(pa[i + 1]), dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
      let t = L ? -(a[0] * dx + a[1] * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(a[0] + dx * t, a[1] + dy * t);
      if (!best || d < best.d) best = { k, i, t, d, pt: [pa[i][0] + (pa[i + 1][0] - pa[i][0]) * t, pa[i][1] + (pa[i + 1][1] - pa[i][1]) * t] };
    }
  });
  return best;
}
function _cutKey(q){ return q.k * 1e7 + q.i + q.t; }
function _cutDedup(pa){ return pa.filter((q, i) => !i || Math.abs(q[0] - pa[i - 1][0]) > 1e-9 || Math.abs(q[1] - pa[i - 1][1]) > 1e-9); }
// A~B 사이를 뺀 조각 목록 (0.5m 안 되는 자투리는 버림)
function _cutApply(parts, A, B){
  if (_cutKey(B) < _cutKey(A)) { const t = A; A = B; B = t; }
  const out = [];
  parts.forEach((pa, k) => {
    if (k < A.k || k > B.k) { out.push(pa); return; }
    if (k === A.k) { const h = _cutDedup(pa.slice(0, A.i + 1).concat([A.pt])); if (h.length >= 2 && _routeLen(h) > 0.5) out.push(h); }
    if (k === B.k) { const t = _cutDedup([B.pt].concat(pa.slice(B.i + 1))); if (t.length >= 2 && _routeLen(t) > 0.5) out.push(t); }
  });
  return { out, A, B };
}
// 지금 화면에서 클릭 허용 거리(m) — 25px
function _cutTolM(){
  try {
    const b = _viewLLBounds(), el = document.getElementById('map') || document.getElementById('vmap');
    const w = _routeHav([b[0], b[1]], [b[0], b[3]]), px = (el && el.clientWidth) || innerWidth;
    return Math.max(3, w / px * 25);
  } catch (e) { return 30; }
}
function routeCutStart(it){
  const parts = _trackPartsOf(it);
  if (!parts || !parts.length) return;
  if (_isDrawing()) return;
  routeCutCancel(true);
  const bar = document.createElement('div');
  bar.id = 'routeCutBar';
  bar.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:100001;background:#fff8e1;border:2px solid #f9a825;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.25);padding:7px 10px 7px 14px;font-size:14px;display:flex;align-items:center;gap:10px;white-space:nowrap;';
  bar.innerHTML = '<span data-k="msg"></span><button type="button" data-k="x" style="font-size:13px;padding:3px 10px;cursor:pointer;border:1px solid #bbb;border-radius:6px;background:#fff;">✕ 취소 (Esc)</button>';
  bar.querySelector('[data-k="x"]').onclick = e => { e.stopPropagation(); routeCutCancel(); };
  ['mousedown', 'click', 'contextmenu'].forEach(ev => bar.addEventListener(ev, e => e.stopPropagation()));
  document.body.appendChild(bar);
  _routeCutSt = { it, a: null, dot: null, bar };
  _routeCutMsg('✂ 경로 자르기 — 지울 구간의 <b>첫 점</b>을 선 위에서 클릭하세요');
  document.addEventListener('keydown', _routeCutKeyH, true);
  try { _setMapCursor('crosshair'); } catch (e) {}
}
function _routeCutMsg(h){ const s = _routeCutSt && _routeCutSt.bar.querySelector('[data-k="msg"]'); if (s) s.innerHTML = h; }
function _routeCutKeyH(e){ if (e.key === 'Escape' && _routeCutSt) { e.preventDefault(); e.stopPropagation(); routeCutCancel(); } }
function routeCutCancel(quiet){
  if (!_routeCutSt) return false;
  const st = _routeCutSt; _routeCutSt = null;
  try { if (st.dot) st.dot.remove(); } catch (e) {}
  st.bar.remove();
  document.removeEventListener('keydown', _routeCutKeyH, true);
  try { _setMapCursor(''); } catch (e) {}
  if (!quiet) showSaveStatus('✂ 경로 자르기를 취소했습니다');
  return true;
}
// 페이지 지도 클릭 맨 앞에서 부른다. 자르기 중이면 true(그 클릭은 여기서 끝)
function routeCutPick(lat, lng){
  if (Date.now() < _routeNoClickUntil) return true;   // 🚩 경로 지점·선을 끌어 놓은 직후의 클릭
  const st = _routeCutSt;
  if (!st) { if (_routePinItem && !_isDrawing()) { _routePinItem = null; _routePinsSync(); } return false; }
  const it = st.it;
  const parts = allItems.includes(it) ? _trackPartsOf(it) : null;
  if (!parts || !parts.length) { routeCutCancel(true); return true; }
  const q = _cutProj(parts, [lat, lng]);
  if (!q || q.d > _cutTolM()) { _routeCutMsg('✂ 선에서 너무 멉니다 — <b>' + (st.a ? '둘째' : '첫') + ' 점</b>을 선 위(가까이)에서 클릭하세요'); return true; }
  if (!st.a) {
    st.a = q; st.dot = _ctxDot(q.pt[0], q.pt[1]);
    _routeCutMsg('✂ 이제 지울 구간의 <b>끝 점</b>을 클릭하세요 — 두 점 사이가 지워집니다');
    return true;
  }
  if (Math.abs(_cutKey(q) - _cutKey(st.a)) < 1e-9) { _routeCutMsg('✂ 첫 점과 같은 자리입니다 — <b>끝 점</b>을 다른 곳에 클릭하세요'); return true; }
  const r = _cutApply(parts, st.a, q);
  if (!r.out.length) { _routeCutMsg('✂ 선 전체가 지워집니다 — 항목을 지우려면 취소하고 지우개·삭제를 쓰세요'); return true; }
  routeCutCancel(true);
  const before = { parts, wps: it._routeWps ? it._routeWps.map(p => p.slice()) : null, rc: !!it._routeCut };
  let wps = null;
  if (r.out.length === 1 && before.wps && before.wps.length >= 2 && parts.length === 1) {
    // 한쪽 끝을 잘라 한 줄만 남음 → 남은 쪽 경유점 + 자른 자리를 새 출발/도착으로 (계속 경로로 쓸 수 있게)
    const kA = _cutKey(r.A), kB = _cutKey(r.B);
    const keys = before.wps.map(w => { const p = _cutProj(parts, w); return p ? _cutKey(p) : 0; });
    const head = r.out[0][0], tailCut = Math.abs(head[0] - parts[0][0][0]) < 1e-9 && Math.abs(head[1] - parts[0][0][1]) < 1e-9;
    if (tailCut) wps = before.wps.filter((w, i) => keys[i] < kA).concat([r.A.pt]);          // 뒤쪽을 잘라냄
    else wps = [r.B.pt].concat(before.wps.filter((w, i) => keys[i] > kB));                // 앞쪽을 잘라냄
    if (wps.length < 2) wps = [r.out[0][0], r.out[0][r.out[0].length - 1]];
  }
  const after = { parts: r.out, wps, rc: r.out.length > 1 || before.rc };
  const put = s => {
    _trackSetParts(it, s.parts);
    if (s.wps) it._routeWps = s.wps.map(p => p.slice()); else delete it._routeWps;
    if (s.rc) it._routeCut = true; else delete it._routeCut;
  };
  put(after);
  try { pushHistory({ undo(){ put(before); }, redo(){ put(after); } }); } catch (e) {}
  const lenOf = ps => ps.reduce((s, pa) => s + _routeLen(pa), 0);
  showSaveStatus('✂ "' + (it.name || '경로') + '" ' + _routeFmtD(lenOf(parts) - lenOf(r.out)) + ' 잘라냄 · 남은 ' + _routeFmtD(lenOf(r.out))
    + (r.out.length > 1 ? ' (' + r.out.length + '조각, 한 항목)' : '') + ' · Ctrl+Z 되돌리기');
  return true;
}

// ══════════════════════════════════════════════════
//  ⛰ 고도 — 트랙을 GPX·KMZ 로 저장할 때 점마다 고도(ele)를 넣는다 (2026-10-16)
//   · 고도를 아는 점(BRouter 경로, 고도 있는 GPX 를 열었을 때)은 _eleCache 에 담아 그대로 쓴다.
//   · 모르는 점은 Open-Meteo 고도 API(api.open-meteo.com/v1/elevation — Copernicus 90m DEM, 키 없음, CORS 허용)로
//     30m 마다 한 점씩만 묻고 사이 점은 거리 비례로 채운다(요청 1번에 100점, 동시 4개).
//   · 물을 점이 30,000개를 넘거나 조회에 실패하면 고도 없이(GPX ele 없음 / KML 0) 저장된다.
//   · 쓰는 법: 저장 직전 await _elePrepare(lines)  (lines = [[[lat,lng],..], ..]) → _eleTag(lat,lng) / _eleAlt(lat,lng)
// ══════════════════════════════════════════════════
var _eleCache = new Map();
var ELE_MAX_ASK = 30000;
function _eleKey(lat, lng){ return (+lat).toFixed(6) + ',' + (+lng).toFixed(6); }
function _eleSet(lat, lng, e){ e = +e; if (isFinite(e) && !isNaN(lat) && !isNaN(lng)) _eleCache.set(_eleKey(lat, lng), Math.round(e * 10) / 10); }
function _eleOf(lat, lng){ const v = _eleCache.get(_eleKey(lat, lng)); return v == null ? null : v; }
function _eleTag(lat, lng){ const v = _eleOf(lat, lng); return v == null ? '' : '<ele>' + v + '</ele>'; }
function _eleAlt(lat, lng){ const v = _eleOf(lat, lng); return v == null ? 0 : v; }
async function _eleAsk(keys){
  const n = keys.length;
  let next = 0, done = 0, failed = 0;
  const work = async () => {
    while (next < n) {
      const part = keys.slice(next, next + 100); next += 100;
      const la = part.map(k => k.split(',')[0]).join(','), lo = part.map(k => k.split(',')[1]).join(',');
      const j = await _routeGet('https://api.open-meteo.com/v1/elevation?latitude=' + la + '&longitude=' + lo, 20000);
      if (j && Array.isArray(j.elevation) && j.elevation.length === part.length)
        part.forEach((k, i) => { const v = j.elevation[i]; if (v != null && isFinite(v)) _eleCache.set(k, Math.round(v * 10) / 10); });
      else failed += part.length;
      done += part.length;
      if (n > 300) showSaveStatus('⛰ 고도 조회 중… ' + Math.min(done, n) + ' / ' + n);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return failed;
}
// 선들의 모든 점 고도를 _eleCache 에 채운다 (이미 아는 점은 건너뜀)
async function _elePrepare(lines){
  lines = (lines || []).filter(l => l && l.length);
  if (!lines.length) return;
  const ask = new Set(), plans = [];
  for (const l of lines) {
    const known = l.map(p => _eleOf(p[0], p[1]) != null);
    if (known.every(Boolean)) continue;
    const pick = [];                         // 물어볼 점(30m 간격 + 처음·끝)
    let acc = Infinity;
    for (let i = 0; i < l.length; i++) {
      if (i > 0) acc += _routeHav(l[i - 1], l[i]);
      if (known[i]) { acc = 0; continue; }
      if (acc >= 30 || i === l.length - 1) { pick.push(i); acc = 0; }
    }
    pick.forEach(i => ask.add(_eleKey(l[i][0], l[i][1])));
    plans.push(l);
  }
  if (!plans.length) return;
  if (ask.size > ELE_MAX_ASK) { showSaveStatus('⚠️ 점이 너무 많아(' + ask.size + ') 고도 없이 저장합니다', false); return; }
  if (ask.size) {
    showSaveStatus('⛰ 고도 조회 중… (' + ask.size + '점)');
    const failed = await _eleAsk([...ask]);
    if (failed) showSaveStatus('⚠️ 고도 조회 일부 실패(' + failed + '점) — 그 부분은 앞뒤 값으로 채웁니다', false);
  }
  // 사이 점 채우기 — 앞뒤로 아는 점의 고도를 거리 비례로
  for (const l of plans) {
    const d = [0];
    for (let i = 1; i < l.length; i++) d.push(d[i - 1] + _routeHav(l[i - 1], l[i]));
    let prev = -1;
    for (let i = 0; i < l.length; i++) {
      if (_eleOf(l[i][0], l[i][1]) == null) continue;
      if (prev < 0) { for (let k = 0; k < i; k++) _eleSet(l[k][0], l[k][1], _eleOf(l[i][0], l[i][1])); }
      else if (i - prev > 1) {
        const e0 = _eleOf(l[prev][0], l[prev][1]), e1 = _eleOf(l[i][0], l[i][1]), span = (d[i] - d[prev]) || 1;
        for (let k = prev + 1; k < i; k++) _eleSet(l[k][0], l[k][1], e0 + (e1 - e0) * (d[k] - d[prev]) / span);
      }
      prev = i;
    }
    if (prev >= 0) for (let k = prev + 1; k < l.length; k++) _eleSet(l[k][0], l[k][1], _eleOf(l[prev][0], l[prev][1]));
  }
}

// ══════════════════════════════════════════════════
//  🔎 검색 표시 — 핀 + 토지 경계 + 말풍선 (2026-12-22, 웹캐드 map.js M.markTag 와 같은 방식)
//   · 주소·지명을 검색하면 그 자리에 핀, 그 점이 든 필지 경계(빨강 + 흰 테두리 + 옅은 면)를 임시로 그리고
//     핀 위에 말풍선(이름 · 지번 · 도로명 · 면적)을 띄운다. 목록에는 넣지 않는다(예전 2026-10-16~ 은 목록 트랙).
//   · 말풍선 × = 핀·경계·말풍선 모두 지움(searchClear). 지도 빈 곳 클릭 = 말풍선만 닫힘, 핀을 누르면 다시 열림.
//     핀 우클릭 = 모두 지움(예전처럼). 새로 검색하면 바뀜, 화면 초기화(Ctrl+Delete)로도 지움.
//   · 경계: ① PC 서버(사진위치표시) 연속지적도 SHP — ws 'parcel_at' → 'parcel'
//           ② 서버가 없거나 SHP 에 없으면 브이월드 연속지적(LP_PA_CBND_BUBUN, 점 필터, JSONP)
//     리·동만 검색한 경우(카카오 address_type REGION)는 경계 없이 핀·말풍선만.
//   · 페이지 어댑터: _srchMarkerPut(lat,lng) / _srchMarkerErase() · _srchParcelDraw(rings[[[lat,lng]..]..]) / _srchParcelErase()
//                    _srchTagPut(el, lat, lng) / _srchTagErase() — 핀 클릭은 srchTagToggle(), 지도 빈 곳 클릭은 srchTagClose()
// ══════════════════════════════════════════════════
var _parcelSeq = 0, _srch = null, _srchTagEl = null;
var PARCEL_STYLE = { color: '#FF0000', width: 4, fill: '#FF0000', fillOpacity: 0.15,
  liveFillOpacity: 0.1 };   // 검색·엑셀 PNU 셀 임시 경계 채움(살짝만 — 2026-11-20 사용자 요청), 테두리는 그대로
function _srchEsc(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
// d = 검색 결과 { name, addr, road, lat, lng, atype } (브이월드 검색은 lat·lng 만), q = 입력한 글자
function searchShow(d, q){
  searchClear();
  const addr = sanJoin(d.addr || ''), road = d.road || '';
  _srch = { lat: d.lat, lng: d.lng, title: d.name || addr || road || q || '검색한 위치',
            addr: addr, road: road, area: 0, rings: null, wait: d.atype !== 'REGION', open: true };
  try { _srchMarkerPut(d.lat, d.lng); } catch (e) { console.warn(e); }
  _srchTagRender();
  parcelShowAt(d.lat, d.lng, d.atype);
}
// 🏠 여기 주소 (빈 곳 우클릭 메뉴, 2026-12-25) — 우클릭한 자리를 검색한 것처럼 핀 + 토지 경계 + 말풍선으로.
//   보던 화면은 그대로(keep — 페이지의 _srchParcelDraw 가 필지에 맞춰 확대하지 않음).
//   주소 = 카카오 역지오코딩(페이지 어댑터 _ctxGeocoder), 지번이 없으면 행정구역(리까지).
//   경계를 브이월드에서 받았으면 그 필지의 지번을 우선(_parcelGot) — 경계와 지번이 어긋나지 않게.
async function hereAddrShow(lat, lng){
  searchShow({ lat: lat, lng: lng, name: '주소 찾는 중…' });
  const S = _srch;
  S.here = true; S.keep = true; S.wait = false;
  _srchTagRender();
  const gc = await _ctxGeocoder();
  let d = null;
  if (gc) d = await new Promise(res => {
    const t = setTimeout(() => res(null), 8000), done = v => { clearTimeout(t); res(v); };
    try {
      gc.coord2Address(lng, lat, (r, st) => {
        const a = st === kakao.maps.services.Status.OK && r && r[0];
        if (a && a.address) { const o = a.road_address; done({ addr: a.address.address_name, road: (o && o.address_name) || '', bld: (o && o.building_name) || '' }); }
        else _kakaoRegionAddr(gc, lng, lat, name => done({ addr: name, road: '', bld: '' }));
      });
    } catch (e) { done(null); }
  });
  if (S !== _srch) return;   // 그 사이 닫았거나 다른 곳을 찾음
  if (d) { S.addr = S.addr || sanJoin(d.addr); S.road = d.road; S.bld = d.bld; }
  S.got = true;
  _hereTitle(S); _srchTagRender();
}
function _hereTitle(S){ S.title = S.bld || S.addr || S.road || (S.got ? '주소 없음' : '주소 찾는 중…'); }
function searchClear(){
  _parcelSeq++;
  if (!_srch && !_srchTagEl) return;
  _srch = null;
  try { _srchMarkerErase(); } catch (e) {}
  try { _srchParcelErase(); } catch (e) {}
  try { _srchTagErase(); } catch (e) {}
  _srchTagEl = null;
}
function srchTagToggle(on){
  if (!_srch) return;
  _srch.open = on == null ? !_srch.open : !!on;
  _srchTagRender();
}
function srchTagClose(){ if (_srch && _srch.open) srchTagToggle(false); }
function _srchTagRender(){
  const S = _srch; if (!S) return;
  if (!_srchTagEl) {
    // 크기 0 인 바깥 상자 = 핀 자리, 말풍선은 그 위 가운데(translateX -50%) — 글자 길이가 바뀌어도 꼬리가 핀을 가리킴.
    //   핀 높이만큼 띄우는 값은 페이지가 --srch-up 으로 준다
    const box = document.createElement('div');
    box.style.cssText = 'position:relative;width:0;height:0;';
    const el = document.createElement('div');
    el.className = 'jty-srchtag';
    box.appendChild(el);
    el.style.cssText = 'position:absolute;left:0;bottom:var(--srch-up,12px);transform:translateX(-50%);background:#fff;border:1px solid #c0392b;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.35);'
      + 'padding:4px 8px 5px;font:12px/1.45 "맑은 고딕",sans-serif;color:#222;white-space:nowrap;max-width:360px;cursor:default;';
    el.innerHTML = '<div style="display:flex;align-items:center;gap:8px;font-weight:bold;font-size:13px;">'
      + '<span class="t" style="overflow:hidden;text-overflow:ellipsis;"></span>'
      + '<button type="button" title="닫기 — 검색 핀과 토지 경계도 지움" style="margin-left:auto;border:none;background:none;font-size:16px;line-height:1;cursor:pointer;color:#666;padding:0 0 0 4px;">×</button></div>'
      + '<div class="r"></div>'
      + '<div style="position:absolute;left:50%;bottom:-7px;width:12px;height:12px;margin-left:-6px;background:#fff;border-right:1px solid #c0392b;border-bottom:1px solid #c0392b;transform:rotate(45deg);"></div>';
    ['mousedown', 'pointerdown', 'click', 'dblclick', 'contextmenu', 'touchstart', 'wheel'].forEach(t => el.addEventListener(t, ev => ev.stopPropagation()));
    el.querySelector('button').onclick = ev => { ev.preventDefault(); ev.stopPropagation(); searchClear(); };
    _srchTagEl = el;
    try { _srchTagPut(box, S.lat, S.lng); } catch (e) { console.warn(e); }
  }
  const el = _srchTagEl;
  el.querySelector('.t').textContent = S.title;
  const rows = [];
  if (S.addr && S.addr !== S.title) rows.push(['지번', S.addr]);
  else if (!S.addr && S.wait) rows.push(['지번', '찾는 중…']);
  if (S.road && S.road !== S.title) rows.push(['도로명', S.road]);
  if (S.area) rows.push(['면적', _parcelFmtArea(S.area)]);
  el.querySelector('.r').innerHTML = rows.map(r => '<div><b style="color:#c0392b;margin-right:6px;">' + r[0] + '</b>' + _srchEsc(r[1]) + '</div>').join('');
  el.style.display = S.open ? '' : 'none';
}
function parcelShowAt(lat, lng, atype){
  const my = ++_parcelSeq;
  if (atype === 'REGION') { if (_srch) { _srch.wait = false; _srchTagRender(); } return; }
  if (window.__wsReady && window.__wsReady()) {
    window.__wsSend({ type: 'parcel_at', reqid: 'p' + my, lat: lat, lng: lng });
    setTimeout(() => { if (my === _parcelSeq && _srch && !_srch.rings && !_srch._vw) _parcelVworld(lat, lng, my); }, 6000);   // 서버가 늦으면
  } else _parcelVworld(lat, lng, my);
}
// 기다리던 조회 취소 (새로 검색하면 늦게 온 옛 응답은 버린다)
function parcelClear(){ _parcelSeq++; }
function _parcelFmtArea(m2){
  return (m2 >= 1e6 ? (m2 / 1e6).toFixed(3) + ' ㎢' : Math.round(m2).toLocaleString() + ' ㎡')
    + ' (' + Math.round(m2 / 3.305785).toLocaleString() + '평)';
}
// 링 [[lat,lng]..] 들의 넓이(㎡) — 첫 링 = 바깥, 나머지 = 구멍. 필지 크기라 평면 근사로 충분
function _ringsAreaM2(rings){
  const lat0 = rings[0][0][0] * Math.PI / 180, ky = 110540, kx = 111320 * Math.cos(lat0);
  return Math.abs(rings.reduce((sum, r, i) => {
    let a = 0;
    for (let k = 0; k < r.length; k++) { const p = r[k], q = r[(k + 1) % r.length]; a += (p[1] * kx) * (q[0] * ky) - (q[1] * kx) * (p[0] * ky); }
    return sum + (i ? -1 : 1) * Math.abs(a) / 2;
  }, 0));
}
function _parcelGot(rings, area, my, extra){
  if (my !== _parcelSeq || !_srch || _srch.rings) return;
  _srch.rings = rings; _srch.wait = false;
  _srch.area = area || _ringsAreaM2(rings);
  if (extra && extra.addr && (_srch.here || !_srch.addr)) _srch.addr = sanJoin(extra.addr);
  if (_srch.here) _hereTitle(_srch);
  try { _srchParcelDraw(rings); } catch (e) { console.warn(e); }
  _srchTagRender();
  showSaveStatus('🟥 토지 경계 · ' + _parcelFmtArea(_srch.area) + ' (말풍선 × = 지우기)');
}
function _parcelNone(my, why){
  if (my !== _parcelSeq || !_srch) return;
  _srch.wait = false; _srchTagRender();
  if (why) showSaveStatus(why, false);
}
// 브이월드 연속지적(점이 든 필지) — 데이터 API 는 github.io 도메인 + Referer 없음(_vwJsonp, 2026-11-23 키 규칙)
async function _parcelVworld(lat, lng, my){
  if (_srch) _srch._vw = true;
  const key = _vwKey();
  if (!key) { _parcelNone(my, '토지 경계: 브이월드 키가 없고 PC 서버(사진위치표시)도 연결되지 않았습니다'); return; }
  const url = 'https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LP_PA_CBND_BUBUN&key=' + key
    + '&domain=' + encodeURIComponent('https://junty75.github.io') + '&geomFilter=POINT(' + (+lng).toFixed(7) + ' ' + (+lat).toFixed(7) + ')'
    + '&crs=EPSG:4326&format=json&size=5&page=1&geometry=true&attribute=true';
  const j = await _vwJsonp(url, 10000), r = j && j.response;
  if (my !== _parcelSeq) return;
  const f = r && r.status === 'OK' && r.result && r.result.featureCollection && r.result.featureCollection.features[0];
  if (!f || !f.geometry) { _parcelNone(my, r && r.status === 'NOT_FOUND' ? '토지 경계: 이 위치에 필지가 없습니다' : '토지 경계를 찾지 못했습니다'); return; }
  const g = f.geometry, polys = g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
  const rings = [];
  polys.forEach(poly => poly.forEach(rr => { const pts = rr.map(c => [c[1], c[0]]); if (pts.length > 3) rings.push(pts); }));
  if (!rings.length) { _parcelNone(my, '토지 경계를 찾지 못했습니다'); return; }
  const pr = f.properties || {};
  _parcelGot(rings, 0, my, { addr: pr.addr || '' });
}
window.__onParcel = d => {
  const my = +String(d.reqid || '').slice(1);
  if (my !== _parcelSeq || !_srch || _srch.rings) return;          // 다른 곳을 다시 검색한 뒤 늦게 온 응답
  if (d.found && d.rings && d.rings.length) { _parcelGot(d.rings, d.area || 0, my); return; }
  if (!_srch._vw) _parcelVworld(_srch.lat, _srch.lng, my);         // SHP 가 없거나 범위 밖 → 브이월드로
};

// ══════════════════════════════════════════════════
//  📐 DXF 내보내기·가져오기 (2026-10-17)
//   · 내보내기: 페이지 어댑터 _exportKml(선택만?) 이 KMZ 와 같은 KML(사진 빼고)을 주면 → 좌표계로 바꿔 DXF(R12, ASCII) 로.
//       레이어 MAP_LINE(선)·MAP_AREA(면)·MAP_MARKER(마커 점+이름)·MAP_TEXT(문자). 색은 ACI 에 가장 가까운 색.
//       한글은 \U+XXXX 로 적는다(파일은 ASCII — 캐드 버전·코드페이지와 상관없이 읽힘).
//   · 가져오기: DXF → KML 로 바꿔 페이지의 loadKMZ 에 넘긴다(.dxf 열기·끌어놓기). 선은 레이어+색마다 한 항목(MultiGeometry).
//       LINE·LWPOLYLINE·POLYLINE·ARC·CIRCLE·SPLINE·SOLID·POINT·TEXT·MTEXT, 블록(INSERT)·치수선(DIMENSION *D 블록)은 펼친다
//       — 치수 규칙은 캐드 Vector_Convert.py flatten_entities 와 같게(정의점 제외, 글자는 치수선 방향, 치수선은 얇게).
//   · 좌표계는 캐드 쪽 Vector_Convert.py 의 CRS_LIST 와 같은 목록. 고른 값은 localStorage 'jty_dxf_crs' 에 기억.
//     변환은 proj4js(cdnjs, 처음 쓸 때 한 번 불러옴). 벳셀(구 좌표계)은 우리나라 7변수(towgs84) 사용.
// ══════════════════════════════════════════════════
var DXF_CRS = [
  ['5186', 'EPSG:5186 - 중부원점 (GRS80)', '+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs'],
  ['5185', 'EPSG:5185 - 서부원점 (GRS80)', '+proj=tmerc +lat_0=38 +lon_0=125 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs'],
  ['5187', 'EPSG:5187 - 동부원점 (GRS80)', '+proj=tmerc +lat_0=38 +lon_0=129 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs'],
  ['5188', 'EPSG:5188 - 동해(울릉)원점 (GRS80)', '+proj=tmerc +lat_0=38 +lon_0=131 +k=1 +x_0=200000 +y_0=600000 +ellps=GRS80 +units=m +no_defs'],
  ['5174', 'EPSG:5174 - 중부원점 (Bessel, 구)', '+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'],
  ['5173', 'EPSG:5173 - 서부원점 (Bessel, 구)', '+proj=tmerc +lat_0=38 +lon_0=125.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'],
  ['5175', 'EPSG:5175 - 제주원점 (Bessel, 구)', '+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=550000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'],
  ['5176', 'EPSG:5176 - 동부원점 (Bessel, 구)', '+proj=tmerc +lat_0=38 +lon_0=129.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'],
  ['5177', 'EPSG:5177 - 동해(울릉)원점 (Bessel, 구)', '+proj=tmerc +lat_0=38 +lon_0=131.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'],
  ['4326', 'EPSG:4326 - 위경도 (WGS84)', '+proj=longlat +datum=WGS84 +no_defs']
];
var _proj4P = null;
function _dxfProj4(){
  if (window.proj4) return Promise.resolve(window.proj4);
  if (_proj4P) return _proj4P;
  _proj4P = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/proj4js/2.9.0/proj4.js';
    s.onload = () => res(window.proj4);
    s.onerror = () => { _proj4P = null; rej(new Error('proj4 를 불러오지 못했습니다(인터넷 연결 확인)')); };
    document.head.appendChild(s);
  });
  return _proj4P;
}
// 좌표 변환기 {fwd:[lat,lng]→[x,y], inv:[x,y]→[lat,lng], geo:위경도인지}
async function _dxfConv(code){
  const P = await _dxfProj4();
  const def = (DXF_CRS.find(c => c[0] === code) || DXF_CRS[0])[2];
  if (code === '4326') return { geo: true, fwd: p => [p[1], p[0]], inv: q => [q[1], q[0]] };
  const t = P('+proj=longlat +datum=WGS84 +no_defs', def);
  return { geo: false, fwd: p => t.forward([p[1], p[0]]), inv: q => { const r = t.inverse([q[0], q[1]]); return [r[1], r[0]]; } };
}
// 좌표계 고르기 창 → 고른 코드(문자열) 또는 null. hint = 창에 보일 한 줄 설명, guess = 기본값 대신 쓸 코드
function _dxfAskCrs(title, hint, guess){
  return new Promise(res => {
    let last = '5186';
    try { last = localStorage.getItem('jty_dxf_crs') || '5186'; } catch (e) {}
    const cur = guess || last;
    const bg = document.createElement('div');
    bg.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;';
    bg.innerHTML = '<div style="background:#fff;border-radius:10px;padding:16px 18px;min-width:330px;box-shadow:0 6px 24px rgba(0,0,0,.3);font-size:14px;">'
      + '<div style="font-weight:bold;margin-bottom:8px;">' + title + '</div>'
      + (hint ? '<div style="color:#666;font-size:12px;margin-bottom:8px;">' + hint + '</div>' : '')
      + '<select class="dc-sel" style="width:100%;padding:6px;font-size:14px;">'
      + DXF_CRS.map(c => '<option value="' + c[0] + '"' + (c[0] === cur ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select>'
      + '<div style="text-align:right;margin-top:12px;"><button class="dc-ok" style="padding:6px 16px;margin-right:6px;">확인</button><button class="dc-no" style="padding:6px 16px;">취소</button></div></div>';
    document.body.appendChild(bg);
    const sel = bg.querySelector('.dc-sel');
    const done = v => { bg.remove(); document.removeEventListener('keydown', key, true); if (v) { try { localStorage.setItem('jty_dxf_crs', v); } catch (e) {} } res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); done(null); } else if (e.key === 'Enter') { e.preventDefault(); done(sel.value); } };
    document.addEventListener('keydown', key, true);
    bg.querySelector('.dc-ok').onclick = () => done(sel.value);
    bg.querySelector('.dc-no').onclick = () => done(null);
    sel.focus();
  });
}
// 연속지적도 같이 불러올지 묻는 창 (2026-10-18) — 기본값 = 빼고 불러오기. Enter 를 연달아 누르면 '빼고' → 좌표계 확인으로 바로 열림.
// true = 같이 불러옴, false = 빼고 불러옴(Enter), null = 열기 취소(Esc)
function _dxfAskCadLoad(fname, info){
  return new Promise(res => {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const bg = document.createElement('div');
    bg.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;';
    bg.innerHTML = '<div style="background:#fff;border-radius:10px;padding:16px 18px;min-width:330px;max-width:520px;box-shadow:0 6px 24px rgba(0,0,0,.3);font-size:14px;">'
      + '<div style="font-weight:bold;margin-bottom:8px;">🗺 연속지적도가 들어 있습니다 — ' + esc(fname) + '</div>'
      + '<div style="color:#555;font-size:12px;margin-bottom:10px;">' + info.split('<br>').map(esc).join('<br>') + '</div>'
      + '<div style="margin-bottom:4px;">지적도도 같이 불러올까요? <span style="color:#888;font-size:12px;">(지적도는 \'지적도 삽입\' 버튼으로 따로 넣을 수 있습니다)</span></div>'
      + '<div style="text-align:right;margin-top:12px;"><button class="ca-skip" style="padding:6px 14px;margin-right:6px;font-weight:bold;">지적도 빼고 불러오기 (Enter)</button>'
      + '<button class="ca-load" style="padding:6px 14px;margin-right:6px;">같이 불러오기</button><button class="ca-no" style="padding:6px 14px;">열기 취소</button></div></div>';
    document.body.appendChild(bg);
    const done = v => { bg.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(document.activeElement === bg.querySelector('.ca-load') ? true : false); }
    };
    document.addEventListener('keydown', key, true);
    bg.querySelector('.ca-skip').onclick = () => done(false);
    bg.querySelector('.ca-load').onclick = () => done(true);
    bg.querySelector('.ca-no').onclick = () => done(null);
    bg.querySelector('.ca-skip').focus();
  });
}

// ── 색: #RRGGBB ↔ ACI(캐드 색 번호) ──
function _aciRgb(i){
  const base = { 1: 'ff0000', 2: 'ffff00', 3: '00ff00', 4: '00ffff', 5: '0000ff', 6: 'ff00ff', 7: 'ffffff', 8: '808080', 9: 'c0c0c0' };
  if (base[i]) return base[i];
  if (i >= 250 && i <= 255) { const g = Math.round(51 + (i - 250) * 40.8).toString(16).padStart(2, '0'); return g + g + g; }
  if (i < 10 || i > 249) return 'ffffff';
  // 10~249: 색상환 24칸 × 밝기 5단계(짝수=진하게, 홀수=옅게) 어림
  const h = Math.floor((i - 10) / 10) * 15, k = (i - 10) % 10, lv = [1, 1, .65, .65, .5, .5, .3, .3, .15, .15][k], pale = k % 2 === 1;
  const f = n => { const kk = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(kk, 4 - kk, 1)); };
  return [f(5), f(3), f(1)].map(v => { let c = v * lv; if (pale) c = c + (lv - c) * 0.5; return Math.round(c * 255).toString(16).padStart(2, '0'); }).join('');
}
var _aciCache = null;
function _rgbAci(hex){
  hex = String(hex || '').replace('#', '').toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(hex)) return 7;
  if (!_aciCache) { _aciCache = []; for (let i = 1; i <= 255; i++) _aciCache.push([i, _aciRgb(i)]); }
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  let best = 7, bd = 1e9;
  for (const [i, h] of _aciCache) {
    const d = (r - parseInt(h.slice(0, 2), 16)) ** 2 + (g - parseInt(h.slice(2, 4), 16)) ** 2 + (b - parseInt(h.slice(4, 6), 16)) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
// 한글 등 → \U+XXXX (DXF 안은 ASCII 만)
function _dxfStr(s){
  return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
}

// ── 내보내기 ──
// asDwg = true 면 같은 DXF 를 PC 서버(사진위치표시)가 캐드 변환기로 DWG 로 바꿔 저장 (2026-10-17)
async function exportDXF(selected, asDwg){
  if (asDwg && !(window.__wsReady && window.__wsReady())) { alert('DWG 저장은 PC 프로그램(사진위치표시)이 켜져 있을 때만 됩니다.\n(캐드 변환 엔진을 PC 에서 돌립니다 — DXF 저장은 그냥 됩니다)'); return; }
  const kml = _exportKml(selected);
  if (!kml) return;
  const code = await _dxfAskCrs('📐 DXF 좌표계', '캐드 도면에 쓸 좌표계를 고르세요 (다음에도 이 값으로 시작)');
  if (!code) return;
  let cv;
  try { cv = await _dxfConv(code); } catch (e) { alert(e.message); return; }
  const doc = new DOMParser().parseFromString(kml, 'application/xml');
  const styles = {};
  doc.querySelectorAll('Style').forEach(st => {
    const lc = st.querySelector('LineStyle > color'), pc = st.querySelector('PolyStyle > color');
    const k2h = c => { c = (c || '').trim(); return c.length === 8 ? c.slice(6, 8) + c.slice(4, 6) + c.slice(2, 4) : ''; };
    styles[st.getAttribute('id')] = { line: lc ? k2h(lc.textContent) : '', poly: pc ? k2h(pc.textContent) : '' };
  });
  const nf = cv.geo ? (v => v.toFixed(9)) : (v => v.toFixed(4));
  const mh = cv.geo ? 2 / 111000 : 2;   // 마커 이름·크기 없는 문자 높이 (2m)
  const out = [];
  const g = (c, v) => { out.push(c, v); };
  const xy = (lng, lat, cx, cy) => { const q = cv.fwd([lat, lng]); g(cx || 10, nf(q[0])); g(cy || 20, nf(q[1])); g((cx || 10) + 20, '0.0'); };
  const parseCoords = t => (t || '').trim().split(/\s+/).map(s => s.split(',').map(Number)).filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1]));
  const poly = (pts, layer, aci, closed) => {
    if (pts.length < 2) return;
    g(0, 'POLYLINE'); g(8, layer); g(62, aci); g(66, 1); g(70, closed ? 1 : 0); g(10, '0.0'); g(20, '0.0'); g(30, '0.0');
    pts.forEach(p => { g(0, 'VERTEX'); g(8, layer); xy(p[0], p[1]); });
    g(0, 'SEQEND'); g(8, layer);
  };
  let nLine = 0, nArea = 0, nMk = 0, nTx = 0;
  doc.querySelectorAll('Placemark').forEach(pm => {
    const name = (pm.querySelector(':scope > name') || {}).textContent || '';
    const su = ((pm.querySelector('styleUrl') || {}).textContent || '').replace('#', '');
    const st = styles[su] || {};
    const data = {}; pm.querySelectorAll('ExtendedData Data').forEach(d => { data[d.getAttribute('name')] = (d.querySelector('value') || {}).textContent; });
    pm.querySelectorAll('LineString').forEach(ls => { poly(parseCoords((ls.querySelector('coordinates') || {}).textContent), 'MAP_LINE', _rgbAci(st.line), false); nLine++; });
    pm.querySelectorAll('Polygon').forEach(pg => {
      pg.querySelectorAll('LinearRing').forEach(r => {
        const c = parseCoords((r.querySelector('coordinates') || {}).textContent);
        if (c.length > 2 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1]) c.pop();
        poly(c, 'MAP_AREA', _rgbAci(st.line || st.poly), true);
      });
      nArea++;
    });
    const pt = pm.querySelector('Point coordinates');
    if (!pt) return;
    const c = parseCoords(pt.textContent)[0]; if (!c) return;
    if (data.kind === 'text') {
      const h = +data.h > 0 ? (cv.geo ? +data.h / 111000 : +data.h) : mh;
      const ax = +data.ax || 0, ay = +data.ay || 0;
      const h72 = ax > 0.75 ? 2 : ax > 0.25 ? 1 : 0, v73 = ay > 0.75 ? 3 : ay > 0.25 ? 2 : 0;
      g(0, 'TEXT'); g(8, 'MAP_TEXT'); g(62, _rgbAci(data.color)); xy(c[0], c[1]); g(40, nf(h)); g(1, _dxfStr(name)); g(50, (+data.rot || 0).toFixed(3));
      if (h72 || v73) { g(72, h72); xy(c[0], c[1], 11, 21); g(73, v73); }
      nTx++;
    } else {
      g(0, 'POINT'); g(8, 'MAP_MARKER'); g(62, 1); xy(c[0], c[1]);
      if (name) { g(0, 'TEXT'); g(8, 'MAP_MARKER'); g(62, 1); const q = cv.fwd([c[1], c[0]]); g(10, nf(q[0] + mh * 0.6)); g(20, nf(q[1] + mh * 0.3)); g(30, '0.0'); g(40, nf(mh)); g(1, _dxfStr(name)); }
      nMk++;
    }
  });
  if (!out.length) { alert('DXF 로 내보낼 객체가 없습니다.'); return; }
  const layers = [['MAP_LINE', 3], ['MAP_AREA', 30], ['MAP_MARKER', 1], ['MAP_TEXT', 2]];
  const head = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$DWGCODEPAGE', '3', 'ANSI_949', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0', '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', String(layers.length)];
  layers.forEach(l => head.push('0', 'LAYER', '2', l[0], '70', '0', '62', String(l[1]), '6', 'CONTINUOUS'));
  head.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const txt = head.concat(out.map(String), ['0', 'ENDSEC', '0', 'EOF']).join('\r\n') + '\r\n';
  const now = new Date(), ds = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  const dest = await askSaveDest(defaultSaveName(ds + (selected ? '_선택' : '_지도')), asDwg ? '.dwg' : '.dxf');
  if (!dest) return;
  if (asDwg) {
    if (!dest.folder) { alert('DWG 저장 위치를 받지 못했습니다(사진위치표시 연결 확인).'); return; }
    showSaveStatus('📐 DWG 로 바꾸는 중… (캐드 엔진, 몇 초)');
    const r = await _dwgConv({ type: 'dxf_to_dwg', folder: dest.folder, filename: dest.filename, data: txt });
    if (!r.ok) { alert('DWG 저장 실패: ' + (r.error || '')); showSaveStatus('❌ DWG 저장 실패', false); return; }
    showSaveStatus('📐 DWG 저장: ' + r.path + ' — 선 ' + nLine + ' · 면 ' + nArea + ' · 마커 ' + nMk + ' · 문자 ' + nTx);
    return;
  }
  saveBlobTo(dest, new Blob([txt], { type: 'application/dxf' }));
  showSaveStatus('📐 DXF (' + (DXF_CRS.find(c => c[0] === code) || [0, code])[1] + ') — 선 ' + nLine + ' · 면 ' + nArea + ' · 마커 ' + nMk + ' · 문자 ' + nTx);
}

// ── 가져오기: DXF 파일 → KML File (페이지가 loadKMZ 로 연다). 취소·실패면 null ──
function _dxfDecode(buf){
  const u8 = new Uint8Array(buf);
  let t;
  try { t = new TextDecoder('utf-8', { fatal: true }).decode(u8); }
  catch (e) { t = new TextDecoder('euc-kr').decode(u8); }   // 옛 도면(ANSI_949)
  return t.replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
}
function _mtextPlain(s){
  return String(s || '').replace(/\\P/g, '\n').replace(/\\[ACFHQTW][^;]*;/gi, '').replace(/\\[LlOoKk]/g, '')
    .replace(/\\S([^;]*);/g, (m, a) => a.replace(/[#^]/, '/')).replace(/[{}]/g, '').replace(/\\~/g, ' ').replace(/\\\\/g, '\\').trim();
}
// 엑셀 PNU 주소 라벨 — 우클릭하면 라벨만 지운다(경계는 그대로, 2026-10-20). 지도 우클릭 메뉴로 넘어가지 않게 막는다.
//   el = 라벨 요소, remove = 페이지별 지우기(카카오 ov.setMap(null) / 브이월드 removeOverlay)
function _liveLabelRightClickRemove(el, remove){
  if (!el) return;
  el.style.pointerEvents = 'auto'; el.style.cursor = 'context-menu';
  el.title = '우클릭 = 주소 라벨 지우기';
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach(ev =>
    el.addEventListener(ev, e => { if (e.button === 2) e.stopPropagation(); }));
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); try { remove(); } catch (er) {} });
}

// 거리별 묶기 기준 — 조각 사이가 이보다 멀면 다른 곳, 조각이 이보다 많으면(길게 이어진 도면·지적도) 레이어별 그대로
var DXF_SITE_GAP_M = 500, DXF_SITE_MAX_PARTS = 2000;
// 선 조각들을 '곳'으로 나눈다(범위 사이 거리 gap 이하면 같은 곳 — 이어진 것끼리 한 덩어리).
//   반환: 곳이 2개 이상일 때만 [{ids:[[group, 조각번호],..], b:[minx,miny,maxx,maxy]}] (서→동), 아니면 null
function _dxfSites(groups, gap){
  const P = [];
  groups.forEach(gr => gr.boxes.forEach((b, j) => P.push([gr, j, b])));
  if (P.length < 2 || P.length > DXF_SITE_MAX_PARTS) return null;
  const par = P.map((_, k) => k);
  const root = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const cells = new Map();   // gap 크기 칸에 범위를 넣어 가까운 것끼리만 비교
  P.forEach(([, , b], k) => {
    for (let gx = Math.floor(b[0] / gap); gx <= Math.floor(b[2] / gap); gx++)
      for (let gy = Math.floor(b[1] / gap); gy <= Math.floor(b[3] / gap); gy++) {
        const key = gx + ',' + gy; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(k);
      }
  });
  const near = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3])) <= gap;
  cells.forEach((list, key) => {
    const [gx, gy] = key.split(',').map(Number);
    const cand = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const l = cells.get((gx + dx) + ',' + (gy + dy)); if (l) cand.push(...l); }
    list.forEach(a => cand.forEach(c => { if (a < c && root(a) !== root(c) && near(P[a][2], P[c][2])) par[root(a)] = root(c); }));
  });
  const m = new Map();
  P.forEach((p, k) => { const r = root(k); if (!m.has(r)) m.set(r, { ids: [], b: [Infinity, Infinity, -Infinity, -Infinity] });
    const s = m.get(r); s.ids.push([p[0], p[1]]);
    s.b = [Math.min(s.b[0], p[2][0]), Math.min(s.b[1], p[2][1]), Math.max(s.b[2], p[2][2]), Math.max(s.b[3], p[2][3])]; });
  if (m.size < 2) return null;
  return [...m.values()].sort((a, b) => (a.b[0] + a.b[2]) - (b.b[0] + b.b[2]));
}

async function dxfToKmlFile(file, forceCode, cadName){   // forceCode = 좌표계 창 없이 쓸 코드, cadName = 지적도 이름(지적도 삽입)
  if (!file) return null;
  const text = _dxfDecode(await file.arrayBuffer());
  if (/^\s*AutoCAD Binary DXF/.test(text)) { alert('바이너리 DXF 는 읽지 못합니다. 캐드에서 ASCII DXF 로 저장해 주세요.'); return null; }
  const L = text.split(/\r\n|\r|\n/);
  const pairs = [];
  for (let i = 0; i + 1 < L.length; i += 2) pairs.push([parseInt(L[i], 10), L[i + 1]]);
  // ── 구역별로 읽기: 레이어 색(TABLES), 블록(BLOCKS — 치수선 *D 블록 포함), 객체(ENTITIES) ──
  const layerAci = {}, layerOff = {}, layerFrz = {}, blocks = {}, ents = [];
  let sec = '', curBlk = null;
  for (let i = 0; i < pairs.length; i++) {
    const [c, v0] = pairs[i];
    if (c !== 0) continue;
    const v = (v0 || '').trim();
    if (v === 'SECTION') { sec = ((pairs[i + 1] || [])[1] || '').trim(); continue; }
    if (v === 'ENDSEC') { sec = ''; continue; }
    const e = { type: v, g: [] };
    for (let j = i + 1; j < pairs.length && pairs[j][0] !== 0; j++) e.g.push(pairs[j]);
    if (sec === 'TABLES' && v === 'LAYER') {
      let nm = '', col = 7, off = false, frz = false;
      e.g.forEach(p => { if (p[0] === 2) nm = p[1].trim(); if (p[0] === 62) { const a = parseInt(p[1], 10); col = Math.abs(a) || 7; off = a < 0; } if (p[0] === 70) frz = (parseInt(p[1], 10) & 1) === 1; });
      layerAci[nm] = col;
      if (off) layerOff[nm] = 1;   // 꺼진 레이어(색 번호가 음수)
      if (frz) layerFrz[nm] = 1;   // 동결된 레이어(70 의 1 비트)
    } else if (sec === 'BLOCKS') {
      if (v === 'BLOCK') {
        const nm = ((e.g.find(p => p[0] === 2) || [])[1] || '').trim();
        const bx = parseFloat((e.g.find(p => p[0] === 10) || [])[1]) || 0, by = parseFloat((e.g.find(p => p[0] === 20) || [])[1]) || 0;
        curBlk = blocks[nm] = { base: [bx, by], ents: [] };
      } else if (v === 'ENDBLK') curBlk = null;
      else if (curBlk) curBlk.ents.push(e);
    } else if (sec === 'ENTITIES') ents.push(e);
  }
  const val = (e, c) => { const p = e.g.find(x => x[0] === c); return p ? p[1] : undefined; };
  const num = (e, c, d) => { const v = parseFloat(val(e, c)); return isFinite(v) ? v : d; };
  const pts2 = (e, cx, cy) => { const xs = e.g.filter(p => p[0] === cx).map(p => parseFloat(p[1])), ys = e.g.filter(p => p[0] === cy).map(p => parseFloat(p[1])); return xs.map((x, k) => [x, ys[k]]); };
  // ── 좌표계 고르기 — 위경도로 보이면 4326, 아니면 DwgOut.lsp 처럼 Y(북) 20만대 → 5174(구 중부), 30만대 이상 → 5186 계열 ──
  let sample = null;
  for (const e of ents) { if (String(val(e, 67) || '').trim() === '1') continue; const x = num(e, 10, NaN), y = num(e, 20, NaN); if (isFinite(x) && isFinite(y) && (x || y)) { sample = [x, y]; break; } }
  let guess = null, why = '';
  if (sample && Math.abs(sample[0]) <= 180 && Math.abs(sample[1]) <= 90) { guess = '4326'; why = ' (위경도로 보입니다)'; }
  else if (sample && sample[1] >= 150000 && sample[1] < 300000) { guess = '5174'; why = ' (Y 20만대 → 구 중부원점으로 추정)'; }
  else if (sample && sample[1] >= 300000 && sample[1] < 700000) {
    let last = ''; try { last = localStorage.getItem('jty_dxf_crs') || ''; } catch (e) {}
    guess = /^518[5-8]$/.test(last) ? last : '5186'; why = ' (Y 30만대 이상 → GRS80 원점으로 추정)';
  }
  // 연속지적도 레이어(지적/LSMD/KMAP/LDREG)가 다른 레이어와 같이 들어 있으면 같이 불러올지 묻는다 (2026-10-18 —
  // 지적도는 무거워서 '지적도 삽입' 버튼으로 따로 넣는 게 낫다). 지적도만 든 파일·지적도 삽입 버튼(cadName)은 묻지 않음
  const skipCad = {};
  if (!cadName) {
    // 블록 안까지 본다 — 설계 도면은 연속지적도를 블록(「천천면_연평리」 등)으로 '계획' 레이어에 넣고,
    // 블록 안 객체가 KMAP_연속지적도 레이어인 경우가 많다(2026-10-18 실제 도면). 블록 안 '0' 레이어는 바깥 레이어를 따름
    const CADLY = /지적|LSMD|KMAP|LDREG/i, cadCnt = {}, cadBlk = {};
    const NODRAW = /^(VERTEX|SEQEND|ATTDEF|ATTRIB|IMAGE|WIPEOUT|VIEWPORT|ACAD_PROXY_ENTITY|PDFUNDERLAY|DWFUNDERLAY|DGNUNDERLAY)$/;
    let other = false;
    const scan = (list, outer, depth, bname) => {
      if (depth > 12) return;
      for (const e of list) {
        if (NODRAW.test(e.type)) continue;
        if (!depth && String(val(e, 67) || '').trim() === '1') continue;
        let ly = (val(e, 8) || '0').trim(); if (ly === '0' && outer) ly = outer;
        if (e.type === 'INSERT') {
          if (layerFrz[ly]) continue;
          const bn = (val(e, 2) || '').trim(), b = blocks[bn];
          if (b) scan(b.ents, ly, depth + 1, bn);
          continue;
        }
        if (layerOff[ly] || layerFrz[ly]) continue;
        if (CADLY.test(ly)) { cadCnt[ly] = (cadCnt[ly] || 0) + 1; if (bname) cadBlk[bname] = 1; }
        else if (ly.toLowerCase() !== 'defpoints') other = true;
      }
    };
    scan(ents, '', 0, '');
    const cl = Object.keys(cadCnt), bl = Object.keys(cadBlk);
    if (cl.length && other) {
      const n = cl.reduce((a, k) => a + cadCnt[k], 0);
      const ok = await _dxfAskCadLoad(file.name, cl.slice(0, 6).join(', ') + (cl.length > 6 ? ' 외 ' + (cl.length - 6) + '개' : '')
        + '  (객체 ' + n.toLocaleString() + '개)' + (bl.length ? '<br>블록: ' + bl.slice(0, 4).join(', ') + (bl.length > 4 ? ' 외 ' + (bl.length - 4) + '개' : '') : ''));
      if (ok === null) return null;
      if (!ok) cl.forEach(k => { skipCad[k] = 1; });
    }
  }
  const code = forceCode || await _dxfAskCrs('📐 DXF 좌표계 — ' + file.name,
    sample ? '도면 좌표 예: X ' + sample[0].toFixed(3) + ', Y ' + sample[1].toFixed(3) + why : '', guess);
  if (!code) return null;
  let cv;
  try { cv = await _dxfConv(code); } catch (e) { alert(e.message); return null; }
  const toLL = (x, y) => { const p = cv.inv([x, y]); return p[1].toFixed(8) + ',' + p[0].toFixed(8) + ',0'; };

  const groups = new Map();   // 레이어|색|치수 → {layer, color, dim, parts:[좌표문자열]}
  const texts = [], points = [];
  const cnt = { skipped: 0, blocks: 0, dims: 0, hidden: 0, paper: 0, cad: 0 };
  // 블록 변환: 블록 안 좌표 → 바깥 좌표
  const mkXf = (parent, ins, base, sx, sy, rotDeg) => {
    const r = rotDeg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    const f = p => { const x = (p[0] - base[0]) * sx, y = (p[1] - base[1]) * sy; return parent.f([ins[0] + x * cs - y * sn, ins[1] + x * sn + y * cs]); };
    return { f: f, rot: parent.rot + rotDeg, s: parent.s * Math.abs(sx) };
  };
  const ID = { f: p => p, rot: 0, s: 1 };
  const arcPts = (cx, cy, r, a0, a1) => {
    if (a1 <= a0) a1 += 360;
    const n = Math.max(8, Math.ceil((a1 - a0) / 10)), out = [];
    for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return out;
  };
  // ctx: {xf, layer(바깥 레이어 — 블록 안 '0' 레이어는 이걸 따름), color(BYBLOCK 색), dim(치수 유래), dimRot(치수 글자 각도)}
  const layerOf = (e, ctx) => { const ly = (val(e, 8) || '0').trim(); return (ly === '0' && ctx.layer) ? ctx.layer : ly; };
  const colorOf = (e, ctx) => {
    const tc = val(e, 420); if (tc !== undefined) return (parseInt(tc, 10) & 0xffffff).toString(16).padStart(6, '0');
    const a = parseInt(val(e, 62), 10);
    if (a === 0 && ctx.color) return ctx.color;                     // BYBLOCK
    if (a > 0 && a < 256) return _aciRgb(a);
    const ly = layerOf(e, ctx);                                     // BYLAYER
    if ((ly === (val(e, 8) || '0').trim() || !ctx.color) && layerAci[ly]) return _aciRgb(layerAci[ly]);
    return ctx.color || _aciRgb(layerAci[ly] || 7);
  };
  const addPart = (e, ctx, xys, closed) => {
    if (xys.length < 2) return;
    if (closed) xys = xys.concat([xys[0]]);
    const ly = layerOf(e, ctx), col = colorOf(e, ctx), k = ly + '|' + col + '|' + (ctx.dim ? 1 : 0);
    if (!groups.has(k)) groups.set(k, { layer: ly, color: col, dim: ctx.dim, parts: [], boxes: [] });
    const gr = groups.get(k), b = [Infinity, Infinity, -Infinity, -Infinity];
    gr.parts.push(xys.map(p => { const q = ctx.xf.f(p);
      if (q[0] < b[0]) b[0] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] > b[3]) b[3] = q[1];
      return toLL(q[0], q[1]); }).join(' '));
    gr.boxes.push(b);   // 도면 좌표 범위 — 거리별 묶기(_dxfSites)용
  };
  // 꺼진·동결 레이어는 지도에 안 올린다 (2026-10-17) — 캐드 화면에 안 보이는 것은 빼고, 블록 안 '0' 레이어는 블록 레이어를 따름.
  // 블록(INSERT)이 동결 레이어면 통째로, 꺼진 레이어면 안의 '0' 레이어 것만 빠진다(캐드와 같음)
  const hiddenLy = ly => !!(layerOff[ly] || layerFrz[ly]);
  const walk = (list, ctx, depth) => {
    if (depth > 12) return;
    for (let i = 0; i < list.length; i++) {
      const e = list[i], t = e.type;
      if (t !== 'VERTEX' && t !== 'SEQEND' && t !== 'ATTDEF') {
        const ly = layerOf(e, ctx);
        const paper = !depth && String(val(e, 67) || '').trim() === '1';   // 배치탭(도면 공간) 객체 — 모형탭만 올린다
        if (paper || skipCad[ly] || (t === 'INSERT' ? !!layerFrz[ly] : hiddenLy(ly))) {
          if (paper) cnt.paper++; else if (skipCad[ly]) cnt.cad++; else cnt.hidden++;
          if (t === 'POLYLINE') while (i + 1 < list.length && list[i + 1].type === 'VERTEX') i++;
          else if (t === 'INSERT') while (i + 1 < list.length && (list[i + 1].type === 'ATTRIB' || list[i + 1].type === 'SEQEND')) i++;
          continue;
        }
      }
      if (t === 'LINE') addPart(e, ctx, [[num(e, 10, 0), num(e, 20, 0)], [num(e, 11, 0), num(e, 21, 0)]], false);
      else if (t === 'LWPOLYLINE') addPart(e, ctx, pts2(e, 10, 20), (parseInt(val(e, 70), 10) & 1) === 1);
      else if (t === 'POLYLINE') {
        const closed = (parseInt(val(e, 70), 10) & 1) === 1, vs = [];
        for (i++; i < list.length && list[i].type === 'VERTEX'; i++) vs.push([num(list[i], 10, 0), num(list[i], 20, 0)]);
        addPart(e, ctx, vs, closed);   // i 는 SEQEND
      } else if (t === 'ARC') addPart(e, ctx, arcPts(num(e, 10, 0), num(e, 20, 0), num(e, 40, 0), num(e, 50, 0), num(e, 51, 360)), false);
      else if (t === 'CIRCLE') addPart(e, ctx, arcPts(num(e, 10, 0), num(e, 20, 0), num(e, 40, 0), 0, 360), false);
      else if (t === 'SOLID' || t === 'TRACE' || t === '3DFACE') {   // 치수 화살촉 등 — 꼭짓점 순서 1,2,4,3
        const a = [num(e, 10, 0), num(e, 20, 0)], b = [num(e, 11, 0), num(e, 21, 0)], c = [num(e, 12, 0), num(e, 22, 0)], d = [num(e, 13, c[0]), num(e, 23, c[1])];
        addPart(e, ctx, t === '3DFACE' ? [a, b, c, d] : [a, b, d, c], true);
      } else if (t === 'SPLINE') {
        let p = pts2(e, 11, 21); if (p.length < 2) p = pts2(e, 10, 20);
        addPart(e, ctx, p, false);
      } else if (t === 'POINT') {
        const ly = layerOf(e, ctx);
        if (ctx.dim || ly.toLowerCase() === 'defpoints') continue;   // 치수 정의점·Defpoints 는 뺀다 (Vector_Convert.py 와 같음)
        const q = ctx.xf.f([num(e, 10, 0), num(e, 20, 0)]);
        points.push({ e: e, x: q[0], y: q[1], name: '' });
      } else if (t === 'TEXT' || t === 'MTEXT' || t === 'ATTRIB') {
        const ly = layerOf(e, ctx);
        let s = t !== 'MTEXT' ? (val(e, 1) || '') : _mtextPlain(e.g.filter(p => p[0] === 3).map(p => p[1]).join('') + (val(e, 1) || ''));
        s = s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoO]/g, '');
        if (!s.trim()) continue;
        // 이 프로그램이 내보낸 마커 이름(MAP_MARKER 레이어, 점 바로 뒤) → 마커 이름으로
        const prev = points[points.length - 1];
        if (!depth && ly === 'MAP_MARKER' && prev && !prev.name && i > 0 && list[i - 1] === prev.e) { prev.name = s; continue; }
        let x = num(e, 10, 0), y = num(e, 20, 0), ax = 0, ay = 0, rot = num(e, 50, 0);
        if (t !== 'MTEXT') {
          const h72 = parseInt(val(e, 72), 10) || 0, v73 = parseInt(val(e, t === 'ATTRIB' ? 74 : 73), 10) || 0;
          if ((h72 || v73) && val(e, 11) !== undefined) { x = num(e, 11, x); y = num(e, 21, y); }
          ax = h72 === 1 || h72 === 4 ? 0.5 : h72 === 2 ? 1 : 0; ay = v73 === 3 ? 1 : v73 === 2 || h72 === 4 ? 0.5 : 0;
        } else {
          const ap = parseInt(val(e, 71), 10) || 1;
          ax = [0, 0.5, 1][(ap - 1) % 3]; ay = [1, 0.5, 0][Math.floor((ap - 1) / 3)];
          if (val(e, 50) === undefined && val(e, 11) !== undefined) rot = Math.atan2(num(e, 21, 0), num(e, 11, 1)) * 180 / Math.PI;
        }
        if (ctx.dimRot != null) rot = ctx.dimRot - ctx.xf.rot;   // 치수 글자는 치수선 방향으로
        const q = ctx.xf.f([x, y]);
        const h = num(e, 40, 0) * ctx.xf.s * (cv.geo ? 111000 : 1);
        texts.push({ s, x: q[0], y: q[1], h, rot: rot + ctx.xf.rot, ax, ay, color: colorOf(e, ctx), ly });
      } else if (t === 'INSERT') {
        const b = blocks[(val(e, 2) || '').trim()]; if (!b) continue;
        cnt.blocks++;
        const sx = num(e, 41, 1), sy = num(e, 42, sx);
        const sub = { xf: mkXf(ctx.xf, [num(e, 10, 0), num(e, 20, 0)], b.base, sx, sy, num(e, 50, 0)),
          layer: layerOf(e, ctx), color: colorOf(e, ctx), dim: ctx.dim, dimRot: ctx.dimRot };
        walk(b.ents, sub, depth + 1);
        // 블록 속성값(ATTRIB) — INSERT 뒤에 따라온다 (이미 바깥 좌표)
        for (; i + 1 < list.length && (list[i + 1].type === 'ATTRIB' || list[i + 1].type === 'SEQEND'); i++)
          if (list[i + 1].type === 'ATTRIB' && !(parseInt(val(list[i + 1], 70), 10) & 1)) walk([list[i + 1]], ctx, depth + 1);
      } else if (/DIMENSION$/.test(t) || t === 'LEADER') {
        if (t === 'LEADER') { addPart(e, ctx, pts2(e, 10, 20), false); continue; }
        // 치수선 — 그림은 *D 블록에 들어 있다(블록 좌표 = 도면 좌표). 치수 정의점은 빼고, 글자는 치수선 방향으로
        const b = blocks[(val(e, 2) || '').trim()]; if (!b) { cnt.skipped++; continue; }
        cnt.dims++;
        let dimRot = null;
        const dt = (parseInt(val(e, 70), 10) || 0) & 7;
        if (dt === 0 || dt === 1) {
          let a = val(e, 50) !== undefined ? num(e, 50, 0) : null;
          if (a === null) a = Math.atan2(num(e, 24, 0) - num(e, 23, 0), num(e, 14, 0) - num(e, 13, 0)) * 180 / Math.PI;
          a = ((a % 360) + 360) % 360;
          if (a > 90 && a <= 270) a -= 180;   // 글자 뒤집힘 방지
          dimRot = a + ctx.xf.rot;
        }
        walk(b.ents, { xf: ctx.xf, layer: layerOf(e, ctx), color: colorOf(e, ctx), dim: true, dimRot: dimRot }, depth + 1);
      } else if (t !== 'SEQEND' && t !== 'VERTEX' && t !== 'ATTDEF') cnt.skipped++;
    }
  };
  walk(ents, { xf: ID, layer: '', color: '', dim: false, dimRot: null }, 0);

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const kcol = h => 'ff' + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2);
  // 지적도 도면(레이어·파일 이름에 지적/LSMD/KMAP/LDREG)이면 이름을 「○○리 지적도」로 짧게, 열어도 화면(줌) 그대로 (2026-10-17)
  const CADRE = /지적|LSMD|KMAP|LDREG/i;
  const forcedName = !!cadName;
  const isCad = !!cadName || CADRE.test(file.name) || [...groups.values()].some(g => CADRE.test(g.layer));
  if (isCad && !cadName) {
    const src = [file.name.replace(/\.[^.]+$/, '')].concat([...groups.values()].map(g => g.layer)).join(' ');
    const m = src.match(/[가-힣]+[리동가](?=[^가-힣]|$)/g);
    cadName = (m ? m[m.length - 1] + ' ' : '') + '지적도';
  }
  let kml = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(cadName || file.name) + '</name>\n';
  let si = 0, ci = 0;
  // 거리별 묶기 (2026-10-20) — 조각이 적고 여러 곳(500m 넘게 떨어짐)에 흩어진 설계 도면(소규모 농로·포장 여러 개소)은
  //   레이어 대신 '곳'마다 한 항목(파일이름 1, 2 … 서→동). 길게 이어진 도면·지적도는 예전처럼 레이어별.
  const sites = (forcedName || isCad) ? null : _dxfSites([...groups.values()], cv.geo ? DXF_SITE_GAP_M / 111000 : DXF_SITE_GAP_M);
  const siteName = k => file.name.replace(/\.[^.]+$/, '') + ' ' + (k + 1);
  if (sites) {
    sites.forEach((st, k) => {
      const id = 'dx' + (si++);
      // 한 항목은 한 색 — 조각이 가장 많은 색(치수 아닌 것 먼저), 다 치수면 얇게
      const tally = {};
      st.ids.forEach(([gr]) => { const w = gr.dim ? 1 : 1000; tally[gr.color] = (tally[gr.color] || 0) + w; });
      const color = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
      const allDim = st.ids.every(([gr]) => gr.dim);
      kml += '<Style id="' + id + '"><LineStyle><color>' + kcol(color) + '</color><width>' + (allDim ? 1 : 2) + '</width></LineStyle></Style>\n';
      kml += '<Placemark><name>' + esc(siteName(k)) + '</name><styleUrl>#' + id + '</styleUrl><MultiGeometry>'
        + st.ids.map(([gr, j]) => '<LineString><coordinates>' + gr.parts[j] + '</coordinates></LineString>').join('') + '</MultiGeometry></Placemark>\n';
    });
    // 문자는 가장 가까운 곳의 항목에 딸리게 (항목을 지우면 같이 지워짐)
    texts.forEach(t => {
      let best = 0, bd = Infinity;
      sites.forEach((st, k) => { const d = Math.hypot(Math.max(0, st.b[0] - t.x, t.x - st.b[2]), Math.max(0, st.b[1] - t.y, t.y - st.b[3])); if (d < bd) { bd = d; best = k; } });
      t.ly = siteName(best);
    });
  }
  if (!sites) for (const gr of groups.values()) {
    const id = 'dx' + (si++);
    // 치수선은 얇게(1) — Vector_Convert.py KMZ_DIM_WIDTH 와 같음
    kml += '<Style id="' + id + '"><LineStyle><color>' + kcol(gr.color) + '</color><width>' + (gr.dim ? 1 : 2) + '</width></LineStyle></Style>\n';
    // 항목 이름 = 레이어 이름 (2026-10-18 — 지적도 도면도 레이어별로 구분되게). 지적도 삽입 버튼(cadName 지정)만 「○○리 지적도」
    const gname = (forcedName ? cadName + (ci++ ? ' ' + ci : '') : (gr.layer || '0')) + (gr.dim ? ' (치수)' : '');
    kml += '<Placemark><name>' + esc(gname) + '</name><styleUrl>#' + id + '</styleUrl><MultiGeometry>'
      + gr.parts.map(p => '<LineString><coordinates>' + p + '</coordinates></LineString>').join('') + '</MultiGeometry></Placemark>\n';
  }
  points.slice(0, 2000).forEach(p => { kml += '<Placemark><name>' + esc(p.name || '점') + '</name><Point><coordinates>' + toLL(p.x, p.y) + '</coordinates></Point></Placemark>\n'; });
  texts.forEach(t => {
    kml += '<Placemark><name>' + esc(t.s) + '</name><ExtendedData><Data name="kind"><value>text</value></Data>'
      + '<Data name="rot"><value>' + t.rot.toFixed(2) + '</value></Data><Data name="color"><value>#' + t.color + '</value></Data>'
      + '<Data name="h"><value>' + (+t.h.toFixed(3)) + '</value></Data><Data name="ax"><value>' + t.ax + '</value></Data><Data name="ay"><value>' + t.ay + '</value></Data>'
      + '<Data name="layer"><value>' + esc(forcedName ? cadName : t.ly) + '</value></Data>'   // 문자가 딸린 선 항목(=레이어 이름) — 항목을 지우면 같이 지움
      + '</ExtendedData><Point><coordinates>' + toLL(t.x, t.y) + '</coordinates></Point></Placemark>\n';
  });
  kml += '</Document></kml>';
  if (!groups.size && !points.length && !texts.length) { alert('DXF 에서 읽을 수 있는 선·점·문자가 없습니다.' + (cnt.skipped ? '\n(읽지 못한 객체 ' + cnt.skipped + '개)' : '') + (cnt.hidden ? '\n(꺼짐·동결 레이어 객체 ' + cnt.hidden + '개는 뺐습니다)' : '') + (cnt.paper ? '\n(배치탭 객체 ' + cnt.paper + '개는 뺐습니다 — 모형탭만 올립니다)' : '')); return null; }
  showSaveStatus('📐 DXF 읽음 — ' + (sites ? '떨어진 곳 ' + sites.length + '개(거리별 묶음)' : '선 묶음 ' + groups.size) + ' · 점 ' + Math.min(points.length, 2000) + ' · 문자 ' + texts.length
    + (cnt.dims ? ' · 치수 ' + cnt.dims : '') + (cnt.blocks ? ' · 블록 ' + cnt.blocks : '')
    + (points.length > 2000 ? ' (점은 2000개까지)' : '') + (cnt.skipped ? ' · 못 읽은 객체 ' + cnt.skipped + '개' : '') + (cnt.hidden ? ' · 꺼짐·동결 레이어 ' + cnt.hidden + '개 뺌' : '') + (cnt.paper ? ' · 배치탭 ' + cnt.paper + '개 뺌' : '') + (cnt.cad ? ' · 연속지적도 ' + cnt.cad + '개 뺌' : ''));
  const kf = new File([kml], file.name.replace(/\.dxf$/i, '') + '.kml', { type: 'application/vnd.google-earth.kml+xml' });
  if (isCad) { kf._keepView = true; kf._cadName = cadName; }
  return kf;
}
// DXF·DWG 에서 바꾼 KML 열기 — 도면이 지금 화면에 걸쳐 보이면 화면 그대로, 화면 밖이면 도면이 보이게 옮김 (2026-10-17)
function openConvertedKml(f){
  if (!f) return;
  return _cadLoadKeepView(f);
}

// ══════════════════════════════════════════════════
//  📁 폴더 메뉴 + 🗺 지적도 불러오기 (2026-10-17)
//   · 📁 버튼 → 메뉴: 임시트랙 저장폴더 지정 / 지적도 경로 지정 / 위치로 검색 폴더 지정 (모두 PC 서버 대화상자, 서버가 기억)
//   · '지적도' 버튼 → 지도 가운데가 든 리의 연속지적도를 불러온다(서버 cadastral_load). SHP 면 리 단위로 잘라 오고,
//     리별 DXF 폴더면 이름이 맞는 파일(dxfToKmlFile, 5186). 선은 노랑 1px 한 항목('지적도 ○○면 ○○리'), 지번은 문자(높이 2m).
//   · 사진위치표시(PC 서버)가 켜져 있을 때만 된다(사용자 결정).
//   · 페이지 어댑터: _mapCenterLL() → [lat,lng], _loadKmlFile(File)
// ══════════════════════════════════════════════════
function _folderMenuClose(){ const m = document.getElementById('folderMenu'); if (m) m.remove(); document.removeEventListener('mousedown', _folderMenuOut, true); }
function _folderMenuOut(e){ const m = document.getElementById('folderMenu'); if (m && !m.contains(e.target)) _folderMenuClose(); }
function folderMenu(btn){
  _folderMenuClose();
  const m = document.createElement('div');
  m.id = 'folderMenu';
  m.style.cssText = 'position:fixed;z-index:100000;background:#fff;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.25);overflow:hidden;min-width:190px;font-size:14px;';
  [['🗂 임시트랙 저장폴더 지정', setTempTrackDir], ['🗺 지적도 경로 지정', setCadastralDir], ['🧭 위치로 검색 폴더 지정', setSearchDirs], ['🛰 항공영상 저장폴더 지정', setTileDir]].forEach(([t, fn]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t;
    b.style.cssText = 'display:block;width:100%;padding:9px 16px;border:none;background:none;text-align:left;font-size:14px;cursor:pointer;font-family:inherit;';
    b.onmouseenter = () => { b.style.background = '#e8f0fe'; };
    b.onmouseleave = () => { b.style.background = 'none'; };
    b.onclick = e => { e.stopPropagation(); _folderMenuClose(); fn(); };
    m.appendChild(b);
  });
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), w = m.getBoundingClientRect().width;
  m.style.left = Math.max(4, Math.min(r.left, innerWidth - w - 6)) + 'px';
  m.style.top = (r.bottom + 4) + 'px';
  setTimeout(() => document.addEventListener('mousedown', _folderMenuOut, true), 0);
}
// 📁 메뉴 — 위치로 검색 폴더 지정 (2026-10-18): 서버가 위치로 검색의 폴더 목록 창을 [저장] 모드로 띄운다(검색은 안 함)
function setSearchDirs(){
  if (!(window.__wsReady && window.__wsReady())) { alert('위치로 검색 폴더는 PC 프로그램(사진위치표시)과 연결된 상태에서 지정할 수 있습니다.'); return; }
  if (window.__setBadge) window.__setBadge(true, '🧭 위치로 검색 폴더 지정...');
  window.__wsSend({ type: 'search_dirs_dialog' });
}
// ── 지도창이 여러 개 떠 있으면 알림 배너 (2026-10-27) ──
// 지도창마다 서버에 웹소켓으로 붙어 사진·엑셀 방송을 모두 받으므로, 여러 개면 사진 인식이 느려진다.
// 서버(사진위치표시)가 연결·해제 때마다 map_count 를 방송 → 2개 이상이면 배너로 정리를 권한다.
// 2026-12-17: 안내는 이 브라우저에서 처음 한 번만(localStorage jty_mapcount_told) — 새 창을 열 때마다 뜨던 것
var _mapCountIgnore = 1;        // 이 수까지는 안내 안 함(✕ 로 닫으면 그때 수를 기억)
var _mapCountMine = false;      // 이 창에서 띄운 안내인가(떠 있는 동안 개수만 고침)
function _mapCountBanner(n, web){
  let el = document.getElementById('mapCountWarn');
  if (!el) {
    el = document.createElement('div');
    el.id = 'mapCountWarn';
    el.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:100002;'
      + 'background:#fff3cd;color:#664d03;border:1px solid #e0b400;border-radius:8px;'
      + 'box-shadow:0 3px 12px rgba(0,0,0,.25);padding:8px 12px;font-size:13px;line-height:1.5;'
      + 'max-width:92vw;display:flex;align-items:center;gap:10px;';
    document.body.appendChild(el);
  }
  el.innerHTML = '<span class="mcw-txt"></span>'
    + '<button class="mcw-close" style="padding:4px 10px;font-weight:bold;white-space:nowrap;">이 창 닫기</button>'
    + '<button class="mcw-x" title="이 안내 닫기" style="padding:4px 8px;">✕</button>';
  el.querySelector('.mcw-txt').textContent = '⚠️ 지도창이 ' + n + '개 열려 있습니다'
    + (web ? ' (인터넷 지도 ' + web + '개)' : '') + ' — 사진 인식이 느려집니다. 쓰지 않는 창을 닫아 주세요.';
  el.querySelector('.mcw-x').onclick = () => { _mapCountIgnore = n; el.remove(); };
  el.querySelector('.mcw-close').onclick = () => {
    try { window.close(); } catch (e) {}
    // 스크립트가 열지 않은 탭은 크롬이 close() 를 막는다 → 직접 닫도록 안내
    setTimeout(() => {
      if (!document.getElementById('mapCountWarn')) return;
      el.querySelector('.mcw-txt').textContent = '⚠️ 이 창은 브라우저가 스스로 닫지 못합니다 — 탭을 직접 닫아 주세요 (Ctrl+W).';
      el.querySelector('.mcw-close').remove();
    }, 600);
  };
}
window.__onMapCount = d => {
  const n = +d.count || 0;
  if (n <= 1) { _mapCountIgnore = 1; const el = document.getElementById('mapCountWarn'); if (el) el.remove(); return; }
  if (n <= _mapCountIgnore) return;          // ✕ 로 닫은 뒤 더 늘지 않았으면 다시 띄우지 않음
  if (!(_mapCountMine && document.getElementById('mapCountWarn'))) {
    let told = _mapCountMine; try { told = told || localStorage.getItem('jty_mapcount_told') === '1'; localStorage.setItem('jty_mapcount_told', '1'); } catch (e) {}
    if (told) return;
    _mapCountMine = true;
  }
  _mapCountBanner(n, +d.web || 0);
};

window.__onSearchDirs = d => {
  if (!window.__setBadge) return;
  if (!d.saved) window.__setBadge(true, '위치로 검색 폴더 — 바꾸지 않음');
  else window.__setBadge(true, '🧭 위치로 검색 폴더 저장 — 검색할 폴더 ' + d.dirs.length + '개' + (d.total > d.dirs.length ? ' (목록 ' + d.total + '개)' : ''));
};
function setCadastralDir(){
  if (!(window.__wsReady && window.__wsReady())) { alert('지적도 경로는 PC 프로그램(사진위치표시)과 연결된 상태에서 지정할 수 있습니다.'); return; }
  if (window.__setBadge) window.__setBadge(true, '🗺 지적도 폴더 선택...');
  window.__wsSend({ type: 'set_cadastral_dir' });
}
window.__onCadastralDir = d => {
  const say = t => { if (window.__setBadge) window.__setBadge(true, t); };
  if (d.folder) say('🗺 지적도 폴더: ' + d.folder);
  else say(d.current ? '🗺 지적도 폴더 그대로: ' + d.current : '지적도 폴더 지정 취소');
};
var _cadSeq = 0, _cadWait = null;
function loadCadastral(){
  if (!(window.__wsReady && window.__wsReady())) { alert('지적도 불러오기는 PC 프로그램(사진위치표시)이 켜져 있을 때만 됩니다.'); return; }
  const c = _mapCenterLL(); if (!c) return;
  const send = (emd, ri) => {
    _cadWait = { id: 'c' + (++_cadSeq), name: [emd, ri].filter(Boolean).join(' '), ri: ri || '' };
    showSaveStatus('🗺 지적도 불러오는 중… (' + (_cadWait.name || '지도 가운데') + ')');
    window.__wsSend({ type: 'cadastral_load', reqid: _cadWait.id, lat: c[0], lng: c[1], emd: emd || '', ri: ri || '' });
  };
  // 리 이름(리별 DXF 파일 찾기·항목 이름용) — 카카오 법정동 조회
  try {
    new kakao.maps.services.Geocoder().coord2RegionCode(c[1], c[0], (res, st) => {
      const b = st === kakao.maps.services.Status.OK && res.find(x => x.region_type === 'B');
      send(b ? b.region_3depth_name : '', b ? b.region_4depth_name : '');
    });
  } catch (e) { send('', ''); }
}
window.__onCadastral = async d => {
  if (!_cadWait || d.reqid !== _cadWait.id) return;
  const name = ((_cadWait.ri || _cadWait.name || d.li || '') + ' 지적도').trim();   // 「장수리 지적도」 (SHP·DXF 같음)
  _cadWait = null;
  if (!d.ok) {
    if (d.reason === 'no_dir') { if (confirm('지적도 경로가 지정되지 않았습니다.\n지금 지정할까요? (📁 → 지적도 경로 지정)')) setCadastralDir(); }
    else if (d.reason === 'too_big') alert('지적도 파일이 너무 큽니다: ' + (d.file || ''));
    else alert('이 위치의 지적도를 지적도 폴더에서 찾지 못했습니다.\n폴더: ' + (d.current || '') + '\n(연속지적도 SHP+DBF 또는 「읍면_리.dxf」 파일)');
    showSaveStatus('🗺 지적도 없음', false);
    return;
  }
  if (allItems.some(i => i.name === name)) { showSaveStatus('🗺 이미 불러온 지적도입니다 — ' + name); return; }
  if (d.kind === 'dxf') {
    const bin = atob(d.data), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const f = await dxfToKmlFile(new File([u8], d.file), '5186', name);
    if (f) await _cadLoadKeepView(f);
    return;
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let kml = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + esc(name) + '</name>\n'
    + '<Style id="cad"><LineStyle><color>ff00d4ff</color><width>1</width></LineStyle></Style>\n'
    + '<Placemark><name>' + esc(name) + '</name><styleUrl>#cad</styleUrl><MultiGeometry>';
  d.parcels.forEach(p => p.r.forEach(r => { kml += '<LineString><coordinates>' + r.map(q => q[1] + ',' + q[0] + ',0').join(' ') + '</coordinates></LineString>'; }));
  kml += '</MultiGeometry></Placemark>\n';
  d.parcels.forEach(p => {
    if (!p.j) return;
    kml += '<Placemark><name>' + esc(p.j) + '</name><ExtendedData><Data name="kind"><value>text</value></Data><Data name="rot"><value>0</value></Data>'
      + '<Data name="color"><value>#FFFF00</value></Data><Data name="h"><value>2</value></Data><Data name="ax"><value>0.5</value></Data><Data name="ay"><value>0.5</value></Data>'
      + '</ExtendedData><Point><coordinates>' + p.c[1] + ',' + p.c[0] + ',0</coordinates></Point></Placemark>\n';
  });
  kml += '</Document></kml>';
  await _cadLoadKeepView(new File([kml], name + '.kml'));
  showSaveStatus('🗺 ' + name + ' — ' + d.parcels.length.toLocaleString() + '필지 (' + d.file + ')');
};
// 도면·지적도 삽입 화면 (2026-10-17 사용자 요청): 삽입한 객체가 지금 화면 안에 조금이라도 보이면 보던 화면(줌·위치) 그대로,
// 화면 밖에만 있으면 loadKMZ 가 맞춘 대로(객체 전체가 보이게) 둔다.
// 어댑터 _viewSave() / _viewRestore(v) / _viewLLBounds() → [남, 서, 북, 동]
function _kmlBBox(text){
  let s = 90, w = 180, n = -90, e = -180, any = false;
  const re = /<coordinates>([^<]*)<\/coordinates>/g; let m;
  while ((m = re.exec(text))) {
    const t = m[1].trim().split(/\s+/);
    for (const c of t) {
      const p = c.split(','), lng = parseFloat(p[0]), lat = parseFloat(p[1]);
      if (!isFinite(lat) || !isFinite(lng)) continue;
      any = true; if (lat < s) s = lat; if (lat > n) n = lat; if (lng < w) w = lng; if (lng > e) e = lng;
    }
  }
  return any ? [s, w, n, e] : null;
}
async function _cadLoadKeepView(f){
  const v = _viewSave();
  let vb = null, bb = null;
  try { vb = _viewLLBounds(); } catch (e) {}
  try { bb = _kmlBBox(await f.text()); } catch (e) {}
  const seen = !bb || !vb || (bb[0] <= vb[2] && bb[2] >= vb[0] && bb[1] <= vb[3] && bb[3] >= vb[1]);
  try { await _loadKmlFile(f); }
  finally { if (seen) { _viewRestore(v); setTimeout(() => _viewRestore(v), 300); } }
}

// 주소 클릭 = 주소 글자만 복사 (2026-10-17). 위경도+주소 복사·번호 마커는 Ctrl+C 에만 남김(copyAndMarkLocation / copyAndMark).
function copyAddressOnly(text){
  const el = document.getElementById('address-display');
  text = String(text || '').trim();
  if (!text || text === '주소 없음' || text === '✅ 복사됨') return;
  const done = () => { const prev = el.innerText; el.innerText = '✅ 복사됨'; setTimeout(() => { if (el.innerText === '✅ 복사됨') el.innerText = prev; }, 1200); };
  navigator.clipboard.writeText(text).then(done).catch(() => {
    const t = document.createElement('textarea'); t.value = text; t.style = 'position:fixed;opacity:0;';
    document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); done();
  });
}

// ══════════════════════════════════════════════════
//  📐 DWG 열기 (2026-10-17) — PC 서버가 캐드 변환기(DWG2DXF.py)로 DXF 로 바꿔 돌려주면 dxfToKmlFile 로 (좌표계 창 그대로)
//   ws 'dwg_to_dxf'(name, data=base64) → 'dwg_conv'. DWG 저장은 exportDXF(selected, true).
//   사진위치표시가 꺼져 있으면 안내만. 페이지는 .dwg 를 dwgToKmlFile(file) → loadKMZ.
// ══════════════════════════════════════════════════
var _dwgSeq = 0, _dwgWait = {};
function _dwgConv(msg){
  return new Promise(res => {
    const id = 'g' + (++_dwgSeq);
    const t = setTimeout(() => { delete _dwgWait[id]; res({ ok: false, error: '시간 초과(5분)' }); }, 300000);
    _dwgWait[id] = d => { clearTimeout(t); delete _dwgWait[id]; res(d); };
    if (!window.__wsSend(Object.assign({ reqid: id }, msg))) { clearTimeout(t); delete _dwgWait[id]; res({ ok: false, error: 'PC 서버 연결 없음' }); }
  });
}
window.__onDwgConv = d => { const f = _dwgWait[d.reqid]; if (f) f(d); };
function _b64(buf){
  const u8 = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
async function dwgToKmlFile(file){
  if (!(window.__wsReady && window.__wsReady())) { alert('DWG 열기는 PC 프로그램(사진위치표시)이 켜져 있을 때만 됩니다.\n(캐드에서 DXF 로 저장해 올리면 그냥 됩니다)'); return null; }
  if (file.size > 36 * 1024 * 1024) { alert('DWG 가 너무 큽니다(36MB 넘음). 캐드에서 DXF 로 저장해 올리세요.'); return null; }
  showSaveStatus('📐 DWG → DXF 바꾸는 중… ' + file.name + ' (캐드 엔진, 몇 초)');
  const r = await _dwgConv({ type: 'dwg_to_dxf', name: file.name, data: _b64(await file.arrayBuffer()) });
  if (!r.ok) { alert('DWG 열기 실패: ' + (r.error || '')); showSaveStatus('❌ DWG 열기 실패', false); return null; }
  const bin = atob(r.data), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return dxfToKmlFile(new File([u8], file.name.replace(/\.dwg$/i, '') + '.dxf'));
}

// ══════════════════════════════════════════════════
//  CAD 문자(지번 등)를 선 항목에 딸리게 (2026-10-18)
//  지적도 삽입·DXF 열기로 들어온 문자는 목록 항목이 아니라 따로 남아, 항목을 지워도 지도에 그대로였다.
//  → loadKMZ 가 문자마다 주인 항목(_owner)을 붙여 두고, renderList 때마다 주인이 목록에 없으면 숨기고
//    (되돌리기 등으로) 다시 생기면 되살린다. 그래서 사이드바 삭제·Delete·지우개·선 메뉴 삭제·되돌리기 모두 따라간다.
//  주인 = 문자의 layer 와 이름이 같은 새 항목('레이어 (치수)' 포함), 없으면 이번에 들어온 선 항목이 하나뿐일 때 그것.
//  페이지 어댑터: _textHideMany(labels) · _textShowMany(labels) · _textShownSet()
// ══════════════════════════════════════════════════
let _ownedTexts = [];
function _textOwnerLink(labels, tracks) {
  if (!labels.length || !tracks.length) return;
  const byName = {};
  tracks.forEach(it => { if (!(it.name in byName)) byName[it.name] = it; });
  for (const l of labels) {
    const ly = l._layer || '';
    const o = (ly && (byName[ly] || byName[ly + ' (치수)'])) || (tracks.length === 1 ? tracks[0] : null);
    if (o) { l._owner = o; _ownedTexts.push(l); }
  }
}
// 항목 색을 바꾸면 딸린 문자도 같은 색으로 (2026-10-18) — 어댑터 _textRecolorMany(labels, color)
function _recolorOwnedTexts(item, color) {
  const ls = _ownedTexts.filter(l => l._owner === item);
  if (ls.length) _textRecolorMany(ls, color);
}
function _syncOwnedTexts() {
  if (!_ownedTexts.length) return;
  const alive = new Set(allItems), hide = [], show = [];
  let shown = null;
  for (const l of _ownedTexts) {
    const a = alive.has(l._owner);
    if (!a && !l._orph) {
      if (!shown) shown = _textShownSet();
      if (shown.has(l)) { l._orph = true; hide.push(l); }   // 따로 지운 문자는 그대로 둔다(나중에 되살리지 않게)
      else l._owner = null;
    }
    else if (a && l._orph) { l._orph = false; show.push(l); }
  }
  if (hide.length) _textHideMany(hide);
  if (show.length) _textShowMany(show);
  _ownedTexts = _ownedTexts.filter(l => l._owner);
}

// ══════════════════════════════════════════════════
//  🛰 지도저장 · 오프라인 항공영상 (2026-10-18)
//  · 📁 메뉴 '항공영상 저장폴더 지정' → 서버 set_tile_dir → 그 폴더의 항공영상.mbtiles(MBTiles = SQLite 한 파일)
//  · 🛰 지도저장 버튼 → 지금 화면 범위 × 고른 줌 범위의 브이월드 위성 타일을 서버가 받아 같은 파일에 더한다(있는 건 건너뜀)
//  · 저장 타일은 서버 http://127.0.0.1:8766/tile/{z}/{x}/{y} 로 나오고, 브이월드 판은 배경 아래 층으로 깔아 둔다
//    → 인터넷이 끊겨 배경 영상이 안 오면 저장해 둔 영상이 보인다. 카카오 판은 격자가 달라 표시는 안 함(저장만).
//  · 인터넷이 없을 때 사진위치표시를 켜면 로컬 주소(127.0.0.1:8766/map/Vmap)의 브이월드 지도가 열린다(서버가 받아 둔 페이지).
//  · 페이지 어댑터: _viewLLBounds() → [남,서,북,동], _viewZoomWM() → 웹메르카토르 줌, _offlineTileLayer(port, on)
// ══════════════════════════════════════════════════
var TILE_PORT = 8766, _tileInfo = null, _tileAsked = false, _tilePlanCb = null, _tileProgBox = null;
function _tileSrvOk(){ return !!(window.__wsReady && window.__wsReady()); }
function _tileBadge(t){ if (window.__setBadge) window.__setBadge(true, t); }
function setTileDir(){
  if (!_tileSrvOk()) { alert('항공영상 저장폴더는 PC 프로그램(사진위치표시)과 연결된 상태에서 지정할 수 있습니다.'); return; }
  _tileBadge('🛰 항공영상 저장폴더 선택...');
  window.__wsSend({ type: 'set_tile_dir' });
}
setInterval(function(){
  if (!_tileSrvOk()) { _tileAsked = false; return; }
  if (!_tileAsked) { _tileAsked = true; window.__wsSend({ type: 'tile_info' }); }
}, 2000);
function _tileMB(n){ return n * 0.02; }   // 장당 약 20KB (장수 실측 평균)
window.__onTileMsg = function(d){
  if (d.type === 'tile_info') {
    _tileInfo = d;
    if (d.picked !== undefined) _tileBadge(d.picked ? '🛰 항공영상 저장폴더: ' + d.picked + (d.count ? ' (이미 ' + d.count.toLocaleString() + '장)' : '') : '항공영상 저장폴더 — 바꾸지 않음');
    if (d.switched) _tileBadge('🗺 맵: ' + (d.name || '') + ' (' + (d.count || 0).toLocaleString() + '장)');
    if (typeof _offlineTileLayer === 'function') _offlineTileLayer(TILE_PORT, d.count > 0, !!d.switched);
  } else if (d.type === 'tile_data') {
    const cb = _tileReqCb[d.id]; delete _tileReqCb[d.id];
    if (cb) cb(d.d ? (d.d.slice(0, 5) === 'iVBOR' ? 'data:image/png;base64,' : 'data:image/jpeg;base64,') + d.d : null);
  } else if (d.type === 'tile_files') {
    _tileMenuFill(d);
  } else if (d.type === 'tile_auto_stat') {
    _tileAutoStat = d;
    const now = Date.now();
    if (_tileInfo && !_tileInfo.count) window.__wsSend({ type: 'tile_info' });          // 빈 파일에 처음 들어옴 → 층 만들기
    else if (_tileTop() && typeof _offlineTileLayer === 'function' && now - (window._tileRefAt || 0) > 10000) {
      window._tileRefAt = now; _offlineTileLayer(TILE_PORT, true, true);             // 맨 위 보기면 새 영상이 보이게
    }
  } else if (d.type === 'tile_plan') {
    if (_tilePlanCb) _tilePlanCb(d);
  } else if (d.type === 'tile_progress') {
    _tileProg(d.busy ? '🛰 이미 지도저장 중입니다' : '🛰 지도저장 ' + d.done.toLocaleString() + ' / ' + d.total.toLocaleString()
      + ' (저장 ' + d.saved.toLocaleString() + (d.failed ? ' · 실패 ' + d.failed : '') + ')', true);
  } else if (d.type === 'tile_done') {
    _tileInfo = d.info || _tileInfo;
    const why = { no_key: '브이월드 키가 없습니다', no_dir: '항공영상 저장폴더를 먼저 지정하세요', too_many: '타일이 너무 많습니다(' + (d.need || 0).toLocaleString() + '장)', error: '오류 ' + (d.error || '') };
    _tileAutoLast = '';
    _tileProg(d.ok ? '🛰 지도저장 ' + (d.cancelled ? '중단' : '완료') + ' — 새로 ' + (d.saved || 0).toLocaleString() + '장' + (d.failed ? ' · 실패 ' + d.failed : '')
      + (_tileInfo ? ' · 파일 전체 ' + (_tileInfo.count || 0).toLocaleString() + '장' + (_tileInfo.mb != null ? ' (' + _tileInfo.mb + ' MB)' : '') : '')
      + (d.offline ? ' · 오프라인 지도 준비됨' : '')
      : '🛰 지도저장 못 함 — ' + (why[d.reason] || d.reason), false);
    setTimeout(function(){ if (_tileProgBox && !_tileProgBox._busy) { _tileProgBox.remove(); _tileProgBox = null; } }, 8000);
    if (typeof _offlineTileLayer === 'function') _offlineTileLayer(TILE_PORT, !!(_tileInfo && _tileInfo.count), true);
  }
};
function _tileProg(text, busy){
  if (!_tileProgBox) {
    _tileProgBox = document.createElement('div');
    _tileProgBox.style.cssText = 'position:fixed;left:50%;bottom:46px;transform:translateX(-50%);z-index:100000;background:rgba(0,0,0,.78);color:#fff;'
      + 'padding:8px 12px;border-radius:8px;font-size:13px;display:flex;gap:10px;align-items:center;';
    _tileProgBox.innerHTML = '<span></span><button type="button" style="padding:2px 10px;font-size:12px;">중단</button>';
    _tileProgBox.querySelector('button').onclick = function(){
      if (_tileProgBox._busy) { window.__wsSend({ type: 'tile_cancel' }); this.textContent = '중단 중…'; }
      else { _tileProgBox.remove(); _tileProgBox = null; }
    };
    document.body.appendChild(_tileProgBox);
  }
  _tileProgBox._busy = busy;
  _tileProgBox.querySelector('span').textContent = text;
  _tileProgBox.querySelector('button').textContent = busy ? '중단' : '닫기';
}
// 🛰 지도저장 — 지금 화면 범위, 줌 범위를 골라 받을 타일 수를 보고 저장
function saveMapTiles(){
  if (!_tileSrvOk()) { alert('지도저장은 PC 프로그램(사진위치표시)이 켜져 있어야 합니다 — 타일은 그 PC 의 저장폴더에 들어갑니다.'); return; }
  const b = _viewLLBounds(), bbox = [b[1], b[0], b[3], b[2]];   // [서,남,동,북]
  const cur = Math.round(_viewZoomWM() || 14);
  const zMax0 = Math.min(19, Math.max(cur + 3, 17)), zMin0 = 6;   // 브이월드 위성은 줌 6부터
  const opts = (sel) => { let s = ''; for (let z = 6; z <= 19; z++) s += '<option value="' + z + '"' + (z === sel ? ' selected' : '') + '>' + z + '</option>'; return s; };
  const bg = document.createElement('div');
  bg.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;';
  bg.innerHTML = '<div style="background:#fff;border-radius:10px;padding:16px 18px;min-width:360px;max-width:520px;box-shadow:0 6px 24px rgba(0,0,0,.3);font-size:14px;">'
    + '<div style="font-weight:bold;margin-bottom:8px;">🛰 지도저장 — 지금 화면의 항공영상</div>'
    + '<div class="ts-dir" style="color:#555;font-size:12px;margin-bottom:10px;word-break:break-all;"></div>'
    + '<div>줌 <select class="ts-z0">' + opts(zMin0) + '</select> ~ <select class="ts-z1">' + opts(zMax0) + '</select>'
    + ' <span style="color:#888;font-size:12px;">(지금 ' + cur + ', 클수록 자세함 · 19 = 가장 자세함)</span></div>'
    + '<div class="ts-cnt" style="margin-top:10px;color:#333;">계산 중…</div>'
    + '<div style="text-align:right;margin-top:14px;"><button class="ts-dirbtn" style="padding:6px 12px;margin-right:auto;float:left;">📁 저장폴더</button>'
    + '<button class="ts-ok" style="padding:6px 16px;margin-right:6px;font-weight:bold;">저장 (Enter)</button><button class="ts-no" style="padding:6px 16px;">취소</button></div></div>';
  document.body.appendChild(bg);
  const $ = s => bg.querySelector(s);
  let plan = null, seq = 0;
  const showDir = () => { $('.ts-dir').textContent = (_tileInfo && _tileInfo.dir) ? '저장: ' + _tileInfo.dir + '\\항공영상.mbtiles' + (_tileInfo.count ? ' (지금 ' + _tileInfo.count.toLocaleString() + '장 — 여기에 더합니다)' : '') : '⚠ 저장폴더가 아직 없습니다 — [📁 저장폴더] 로 먼저 지정하세요'; };
  const ask = () => {
    let z0 = +$('.ts-z0').value, z1 = +$('.ts-z1').value;
    if (z0 > z1) { $('.ts-z1').value = z0; z1 = z0; }
    plan = null; $('.ts-cnt').textContent = '계산 중…'; $('.ts-ok').disabled = true;
    const my = ++seq;
    _tilePlanCb = d => {
      if (my !== seq) return;
      plan = d; showDir();
      if (d.error) { $('.ts-cnt').textContent = '계산 실패: ' + d.error; return; }
      $('.ts-cnt').innerHTML = '받을 타일 <b>' + d.need.toLocaleString() + '</b>장 (전체 ' + d.total.toLocaleString() + ' · 이미 있음 ' + d.have.toLocaleString() + ')'
        + ' · 약 ' + Math.max(1, Math.round(_tileMB(d.need))).toLocaleString() + ' MB'
        + (d.need > d.max ? '<br><span style="color:#c62828;">한 번에 ' + d.max.toLocaleString() + '장까지 — 줌 범위를 줄이거나 화면을 좁혀 주세요</span>' : '');
      $('.ts-ok').disabled = !(d.dir && d.need > 0 && d.need <= d.max);
    };
    window.__wsSend({ type: 'tile_plan', bbox: bbox, zmin: z0, zmax: z1, reqid: String(my) });
  };
  const done = go => {
    bg.remove(); document.removeEventListener('keydown', key, true); _tilePlanCb = null;
    if (!go) return;
    window.__wsSend({ type: 'tile_save', bbox: bbox, zmin: +$('.ts-z0').value, zmax: +$('.ts-z1').value });
    _tileProg('🛰 지도저장 시작…', true);
  };
  const key = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
    else if (e.key === 'Enter' && !$('.ts-ok').disabled && e.target.tagName !== 'SELECT') { e.preventDefault(); e.stopPropagation(); done(true); }
  };
  document.addEventListener('keydown', key, true);
  $('.ts-z0').onchange = ask; $('.ts-z1').onchange = ask;
  $('.ts-ok').onclick = () => done(true);
  $('.ts-no').onclick = () => done(false);
  $('.ts-dirbtn').onclick = () => { setTileDir(); const w = setInterval(() => { if (_tileInfo && _tileInfo.picked !== undefined) { clearInterval(w); delete _tileInfo.picked; ask(); } }, 400); setTimeout(() => clearInterval(w), 120000); };
  showDir(); ask();
  $('.ts-ok').focus();
}

// ── 🗺 맵선택 · 보는 화면 자동 저장 (2026-10-18) ──
//  · 🗺 맵선택 버튼 → 저장폴더의 .mbtiles 목록에서 쓸 파일 고르기 / 새 파일 / 자동 저장 켜기·끄기 / (브이월드) 저장 영상 맨 위에 보기 / 저장폴더 바꾸기
//  · 자동 저장: 화면이 바뀌면 보이는 범위의 타일 번호(지금 줌부터 줌 6까지)를 서버로 → 없는 건 받아 넣고 30일 지난 건 새로 받아 바꿈(서버 tile_auto)
//  · 설정: localStorage jty_tile_auto ('0' = 끔, 기본 켬), jty_tile_top ('1' = 저장 영상 맨 위, 브이월드만)
//  2026-12-22 사용자 요청: 기본 켬 — 예전 키(jty_tile_auto)에 남은 '끔'은 한 번 무시하고 새 키 jty_tile_auto2 로 기억
function _tileAutoOn(){ try { return localStorage.getItem('jty_tile_auto2') !== '0'; } catch (e) { return true; } }
function _tileTop(){ try { return localStorage.getItem('jty_tile_top') === '1'; } catch (e) { return false; } }
function _wmTile(lon, lat, z){
  const n = Math.pow(2, z), la = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180;
  return [Math.max(0, Math.min(n - 1, Math.floor((lon + 180) / 360 * n))),
          Math.max(0, Math.min(n - 1, Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)))];
}
var _tileAutoLast = '', _tileAutoStat = null;
setInterval(function(){
  if (!_tileSrvOk() || !_tileInfo || !_tileInfo.dir || !_tileAutoOn()) return;
  if (typeof _viewLLBounds !== 'function' || typeof _viewZoomWM !== 'function') return;
  let b, z;
  try { b = _viewLLBounds(); z = Math.min(19, Math.round(_viewZoomWM())); } catch (e) { return; }
  if (!b || !(z >= 6)) return;
  const sig = z + ':' + b.map(v => v.toFixed(4)).join(',');
  if (sig === _tileAutoLast) return;
  _tileAutoLast = sig;
  for (let zz = z; zz >= 6; zz--) {   // 지금 줌부터 6(브이월드 위성 최소)까지 — 아래 단계는 몇 장 안 됨
    const a = _wmTile(b[1], b[2], zz), c = _wmTile(b[3], b[0], zz);   // 서북 · 동남
    window.__wsSend({ type: 'tile_auto', z: zz, x0: a[0], x1: c[0], y0: a[1], y1: c[1] });
  }
}, 2500);
var _tileMenuEl = null;
function _tileMenuClose(){ if (_tileMenuEl) { _tileMenuEl.remove(); _tileMenuEl = null; } document.removeEventListener('mousedown', _tileMenuOut, true); }
function _tileMenuOut(e){ if (_tileMenuEl && !_tileMenuEl.contains(e.target)) _tileMenuClose(); }
function tileMapMenu(btn){
  if (!_tileSrvOk()) { alert('맵선택은 PC 프로그램(사진위치표시)이 켜져 있어야 합니다 — 저장 영상은 그 PC 에 있습니다.'); return; }
  _tileMenuClose();
  const m = document.createElement('div');
  m.style.cssText = 'position:fixed;z-index:100000;background:#fff;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.25);min-width:280px;max-width:420px;font-size:13px;padding:6px 0;';
  m.innerHTML = '<div style="padding:6px 14px;color:#888;">불러오는 중…</div>';
  document.body.appendChild(m);
  _tileMenuEl = m;
  const r = btn.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(r.left, innerWidth - 430)) + 'px';
  m.style.top = (r.bottom + 4) + 'px';
  setTimeout(() => document.addEventListener('mousedown', _tileMenuOut, true), 0);
  window.__wsSend({ type: 'tile_files' });
}
function _tileMenuFill(d){
  const m = _tileMenuEl; if (!m) return;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const row = 'display:block;width:100%;padding:7px 14px;border:none;background:none;text-align:left;font-size:13px;cursor:pointer;font-family:inherit;';
  let h = '';
  if (!d.dir) h += '<div style="padding:6px 14px;color:#c62828;">저장폴더가 아직 없습니다</div>';
  else {
    h += '<div style="padding:4px 14px 6px;color:#888;font-size:12px;word-break:break-all;">' + esc(d.dir) + '</div>';
    if (!d.files.length) h += '<div style="padding:4px 14px;color:#888;">저장 파일 없음 — 지도저장·자동 저장을 하면 ' + esc(d.active) + ' 이 생깁니다</div>';
    d.files.forEach(f => {
      const on = f.name === d.active;
      h += '<button type="button" class="tm-file" data-n="' + esc(f.name) + '" style="' + row + (on ? 'font-weight:bold;background:#e8f0fe;' : '') + '">'
        + (on ? '✔ ' : '　 ') + esc(f.name) + ' <span style="color:#888;font-weight:normal;">' + (f.count != null ? f.count.toLocaleString() + '장 · ' : '') + f.mb + ' MB</span></button>';
    });
    h += '<button type="button" class="tm-new" style="' + row + '">➕ 새 파일 만들기</button>';
  }
  h += '<div style="border-top:1px solid #eee;margin:4px 0;"></div>';
  h += '<label style="' + row + '"><input type="checkbox" class="tm-auto"' + (_tileAutoOn() ? ' checked' : '') + '> 보는 화면 자동 저장 (없으면 추가 · 30일 지나면 갱신)</label>';
  if (typeof _offlineTileLayer === 'function')
    h += '<label style="' + row + '"><input type="checkbox" class="tm-top"' + (_tileTop() ? ' checked' : '') + '> 저장 영상을 맨 위에 보기 (끄면 인터넷 영상이 1초 안에 안 올 때만 보임)</label>';
  if (typeof _mbFastApply === 'function')
    h += '<label style="' + row + '"><input type="checkbox" class="tm-fast"' + (_mbFastOn() ? ' checked' : '') + '> 저장 영상 우선 — 인터넷 지도 대신 저장 영상만 (없는 곳은 받아서 저장)'
      + '<br><span style="color:#888;font-size:12px;margin-left:20px;">기본 켬 · 저장 파일에 그 지도가 없으면 인터넷 지도 · 끄면 다시 켤 때까지 꺼짐</span></label>';
  if (_tileAutoStat) h += '<div style="padding:2px 14px 4px;color:#888;font-size:12px;">이번 실행 자동 저장: 새로 ' + _tileAutoStat.saved.toLocaleString() + ' · 갱신 ' + _tileAutoStat.updated.toLocaleString() + '장</div>';
  h += '<div style="border-top:1px solid #eee;margin:4px 0;"></div>';
  h += '<button type="button" class="tm-dir" style="' + row + '">📁 저장폴더 ' + (d.dir ? '바꾸기' : '지정') + '</button>';
  m.innerHTML = h;
  m.querySelectorAll('.tm-file').forEach(b => {
    b.onmouseenter = () => { if (!b.style.fontWeight) b.style.background = '#f3f6fb'; };
    b.onmouseleave = () => { if (!b.style.fontWeight) b.style.background = 'none'; };
    b.onclick = () => { window.__wsSend({ type: 'tile_use', name: b.dataset.n }); _tileMenuClose(); };
  });
  const nb = m.querySelector('.tm-new');
  if (nb) nb.onclick = () => {
    _tileMenuClose();
    const n = prompt('새 저장 파일 이름 (예: 장수군_2026)', '');
    if (n && n.trim()) window.__wsSend({ type: 'tile_use', name: n.trim() });
  };
  m.querySelector('.tm-auto').onchange = e => { try { localStorage.setItem('jty_tile_auto2', e.target.checked ? '1' : '0'); } catch (er) {} _tileAutoLast = ''; };
  const tp = m.querySelector('.tm-top');
  if (tp) tp.onchange = e => {
    try { localStorage.setItem('jty_tile_top', e.target.checked ? '1' : '0'); } catch (er) {}
    _offlineTileLayer(TILE_PORT, !!(_tileInfo && _tileInfo.count), true);
  };
  m.querySelector('.tm-dir').onclick = () => { _tileMenuClose(); setTileDir(); };
  const fs = m.querySelector('.tm-fast');
  if (fs) fs.onchange = e => _mbFastSet(e.target.checked, e.target.checked ? '직접 켬' : '');
}

// ══════════════════════════════════════════════════
//  🛰 저장 영상 우선 모드 (2026-12-15 사용자 요청: '지도 이미지 표시가 너무 늦음')
//  · 인터넷 지도 타일이 느리게 오면(MB_SLOW_MS 넘게 걸린 타일이 MB_SLOW_N 장, 최근 MB_SLOW_WIN 안) 저장 영상(.mbtiles)만 쓰는 모드로 바꾼다.
//    판단 = 브라우저 Resource Timing(PerformanceObserver) — 지도 SDK 가 받는 타일 그림의 걸린 시간.
//  · 한 번 켜지면 브라우저를 다시 켤 때까지 유지: localStorage 'jty_mbfast_<카카오|브이월드>' = 마지막으로 살아 있던 시각,
//    열린 지도창이 1분마다 갱신 → 지도창이 모두 닫힌 지 MB_FAST_ALIVE_MS(10분) 지나면 풀림(브라우저 종료를 직접 알 수 없어서).
//  · 켜져 있으면 페이지 어댑터 _mbFastApply(true) 가 저장 영상 층을 깔고(브이월드는 인터넷 위성·지명 층을 끔),
//    타일마다 ws tile_get { lays, dl } — 파일에 없으면 서버가 받아 파일에 넣고 돌려준다(사진위치표시 tile_get_dl).
//  · 서버가 끊기거나 저장 파일에 그 지도 영상이 없으면 저절로 인터넷 지도로(_mbFastApply(false)).
//  · 🗺 맵선택 메뉴에서 직접 켜고 끌 수 있다. 끄면 이 창에서는 다시 저절로 켜지지 않는다.
//  페이지 어댑터: _MB_PROV ('kakao' | 'vw') · _mbHasData(info) · _mbFastApply(on) · _MB_TILE_RE (인터넷 타일 주소)
// ══════════════════════════════════════════════════
var MB_SLOW_MS = 1500, MB_SLOW_N = 4, MB_SLOW_WIN = 30000, MB_FAST_ALIVE_MS = 10 * 60 * 1000;
var _mbSlowTimes = [], _mbUserOff = false, _mbApplied = null;
function _mbKey(){ return 'jty_mbfast_' + (typeof _MB_PROV === 'string' ? _MB_PROV : 'map'); }
//  2026-12-22 사용자 요청: 기본 켬 — 맵선택에서 직접 끈 경우만 끔('jty_mbfast_off_<지도>' = '1', 다시 켤 때까지 유지).
//  저장 파일에 그 지도 영상이 없거나 서버가 끊기면 예전처럼 저절로 인터넷 지도(_mbCan).
function _mbOffKey(){ return 'jty_mbfast_off_' + (typeof _MB_PROV === 'string' ? _MB_PROV : 'map'); }
function _mbFastOn(){
  try { return localStorage.getItem(_mbOffKey()) !== '1'; } catch (e) { return true; }
}
function _mbFastSet(on, why){
  try { if (on) { localStorage.setItem(_mbKey(), String(Date.now())); localStorage.removeItem(_mbOffKey()); }
        else { localStorage.removeItem(_mbKey()); localStorage.setItem(_mbOffKey(), '1'); } } catch (e) {}
  _mbUserOff = !on;
  if (!on) _mbSlowTimes = [];
  if (on) _tileBadge('🛰 저장 영상 우선' + (why ? ' (' + why + ')' : '') + ' — 저장 파일의 영상을 바로 보여 주고, 없는 곳만 받아 저장합니다');
  else _tileBadge('🛰 저장 영상 우선 끔 — 인터넷 지도');
  _mbSync();
}
function _mbCan(){ return _tileSrvOk() && !!_tileInfo && typeof _mbHasData === 'function' && _mbHasData(_tileInfo); }
function _mbSync(){
  if (typeof _mbFastApply !== 'function') return;
  const want = _mbFastOn() && _mbCan();
  try { _mbFastApply(want); } catch (e) { console.warn('저장 영상 우선', e); }
  _mbApplied = want;
}
function _mbSlowHit(ms){
  if (_mbUserOff || _mbFastOn() || !_mbCan()) return;
  const now = Date.now();
  _mbSlowTimes.push(now);
  _mbSlowTimes = _mbSlowTimes.filter(t => now - t < MB_SLOW_WIN);
  if (_mbSlowTimes.length >= MB_SLOW_N) {
    console.log('인터넷 지도 타일이 느림(' + Math.round(ms) + 'ms 등 ' + _mbSlowTimes.length + '장) → 저장 영상 우선');
    _mbFastSet(true, '인터넷 지도가 느려 자동으로 켬');
  }
}
try {
  new PerformanceObserver(function(list){
    if (typeof _MB_TILE_RE === 'undefined') return;
    list.getEntries().forEach(function(e){
      if (e.duration > MB_SLOW_MS && _MB_TILE_RE.test(e.name)) _mbSlowHit(e.duration);
    });
  }).observe({ type: 'resource', buffered: true });
} catch (e) {}
setInterval(function(){
  if (_mbFastOn()) { try { localStorage.setItem(_mbKey(), String(Date.now())); } catch (e) {} }   // 살아 있음
}, 60000);
setInterval(_mbSync, 1000);

// ── 저장 영상 타일을 웹소켓으로 받기 (2026-10-18) ──
//  깃허브(https) 페이지에서는 크롬이 http://127.0.0.1:8766 그림을 막는다(혼합 콘텐츠 + 로컬 네트워크 접근 — 실측).
//  그래서 이미 붙어 있는 웹소켓으로 한 장씩 받는다: ws tile_get {z,x,y,id} → tile_data {id, d: base64 JPEG | ''}.
//  웹소켓이 없으면(오프라인 로컬 페이지 등) 같은 출처인 로컬 HTTP 주소로.
var _tileReqSeq = 0, _tileReqCb = {};
var TILE_EMPTY = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
//  opt = { lays: 찾을 층 순서(없으면 브이월드 위성), dl: 파일에 없으면 서버가 인터넷에서 받아 넣을 층 } (2026-12-15)
function _tileFetch(z, x, y, cb, opt){
  if (_tileSrvOk()) {
    const id = ++_tileReqSeq;
    _tileReqCb[id] = cb;
    setTimeout(() => { if (_tileReqCb[id]) { delete _tileReqCb[id]; cb(null); } }, opt && opt.dl ? 25000 : 15000);
    const m = { type: 'tile_get', z: z, x: x, y: y, id: id };
    if (opt && opt.lays) m.lays = opt.lays;
    if (opt && opt.dl) m.dl = opt.dl;
    window.__wsSend(m);
  } else if (!(opt && opt.lays) && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    cb('http://127.0.0.1:' + TILE_PORT + '/tile/' + z + '/' + x + '/' + y);
  } else cb(null);
}

// ══════════════════════════════════════════════════
//  사이드바 트랙 우클릭 — 🔗 묶기 · ✂ 묶음 풀기 (2026-11-17)
//  · 여러 트랙을 고르고(Ctrl·Shift) 우클릭 → 한 항목(묶음객체)으로. 선·면·색은 그대로, 이름은 첫 트랙.
//  · 묶음객체 우클릭 → 조각(선 하나·면 하나)마다 한 항목으로. 이름 '원래이름 1, 2…'.
//  · 되돌리기(Ctrl+Z) 됨. 지번 등 딸린 문자: 묶으면 새 항목에 딸리고, 풀면 따로 남는다(지도에 그대로).
//  페이지 어댑터: _bundlePieceCount(item) · _trackGroupNew(items) · _trackUngroupNew(item)
//               · _trackItemsOff(items) · _trackItemsOn(items)
// ══════════════════════════════════════════════════
function _sideCtxClose() {
  const m = document.getElementById('sideCtxMenu'); if (m) m.remove();
  document.removeEventListener('mousedown', _sideCtxOutside, true);
  document.removeEventListener('keydown', _sideCtxKey, true);
}
function _sideCtxOutside(e) { const m = document.getElementById('sideCtxMenu'); if (m && !m.contains(e.target)) _sideCtxClose(); }
function _sideCtxKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); _sideCtxClose(); } }
function _sideCtxShow(e, rows) {
  _sideCtxClose();
  const m = document.createElement('div'); m.id = 'sideCtxMenu';
  m.style.cssText = 'position:fixed;z-index:9700;background:#fff;border:1px solid #bbb;border-radius:6px;'
    + 'box-shadow:0 4px 14px rgba(0,0,0,.3);padding:4px 0;font-size:12px;min-width:170px;';
  rows.forEach(([txt, fn, tip]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (tip) b.title = tip;
    b.style.cssText = 'display:block;width:100%;text-align:left;border:none;background:none;padding:6px 12px;font-size:12px;white-space:nowrap;'
      + 'cursor:' + (fn ? 'pointer' : 'default') + ';color:' + (fn ? '#1a5276' : '#999') + ';';
    if (fn) {
      b.onmouseenter = () => b.style.background = '#d6eaf8';
      b.onmouseleave = () => b.style.background = 'none';
      b.onclick = () => { _sideCtxClose(); fn(); };
    }
    m.appendChild(b);
  });
  document.body.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(2, Math.min(e.clientX, innerWidth - r.width - 4)) + 'px';
  m.style.top = Math.max(2, Math.min(e.clientY, innerHeight - r.height - 4)) + 'px';
  setTimeout(() => {
    document.addEventListener('mousedown', _sideCtxOutside, true);
    document.addEventListener('keydown', _sideCtxKey, true);
  }, 0);
}
// 두 페이지 renderList 의 트랙 줄 oncontextmenu
function sideTrackCtxMenu(e, item, idx) {
  e.preventDefault(); e.stopPropagation();
  if (!selectedItems.has(idx)) {
    selectedItems.clear(); selectedItems.add(idx); anchorIdx = idx; lastClickedIdx = idx;
    document.querySelectorAll('#photoTbody tr').forEach((r, i) => r.classList.toggle('selected', selectedItems.has(i)));
    try { updateTrackHighlights(); } catch (er) {}
  }
  const f = getFilteredItems();
  const sel = [...selectedItems].sort((a, b) => a - b).map(i => f[i]).filter(it => it && it.type === 'track' && !it._live);
  const rows = [];
  if (sel.length >= 2) rows.push(['🔗 선택한 트랙 ' + sel.length + '개 묶기', () => _trackGroupRun(sel),
    '한 항목(묶음객체)으로 묶습니다 — 선·면·색은 그대로, 이름은 첫 트랙 (Ctrl+Z 되돌리기)']);
  const n = _bundlePieceCount(item);
  if (n >= 2) rows.push(['✂ 묶음 풀기 (' + n + '조각 → 각각 트랙)', () => _trackUngroupRun(item, n),
    '조각(선 하나·면 하나)마다 한 항목으로 나눕니다 (Ctrl+Z 되돌리기)']);
  if (!rows.length) rows.push(['묶기: Ctrl·Shift 로 트랙을 여러 개 고른 뒤 우클릭', null]);
  _sideCtxShow(e, rows);
}
// 딸린 문자 주인 바꾸기 기록 — to=null 이면 딸림을 끊어 지도에 그대로 남긴다
function _ownedMoveRec(froms, to) {
  const set = new Set(froms), ls = _ownedTexts.filter(l => set.has(l._owner)), prev = ls.map(l => l._owner);
  const lset = new Set(ls);
  return {
    redo() {
      ls.forEach(l => { l._owner = to; l._orph = false; });
      if (!to) _ownedTexts = _ownedTexts.filter(l => !lset.has(l));
      else ls.forEach(l => { if (!_ownedTexts.includes(l)) _ownedTexts.push(l); });
    },
    undo() { ls.forEach((l, i) => { l._owner = prev[i]; l._orph = false; if (!_ownedTexts.includes(l)) _ownedTexts.push(l); }); }
  };
}
function _trackSwapDo(rm, ad, ownFn) {
  ownFn();
  _trackItemsOff(rm); _trackItemsOn(ad);
  let pos = allItems.length;
  rm.forEach(it => { const k = allItems.indexOf(it); if (k >= 0 && k < pos) pos = k; });
  const rs = new Set(rm);
  for (let k = allItems.length - 1; k >= 0; k--) if (rs.has(allItems[k])) allItems.splice(k, 1);
  allItems.splice(Math.min(pos, allItems.length), 0, ...ad);
  selectedItems.clear(); anchorIdx = -1; lastClickedIdx = -1;
  const f = getFilteredItems();
  ad.forEach(it => { const k = f.indexOf(it); if (k >= 0) selectedItems.add(k); });
  renderList();
}
function _trackSwap(olds, news, ownTo) {
  const own = _ownedMoveRec(olds, ownTo);
  _trackSwapDo(olds, news, own.redo);
  pushHistory({ undo() { _trackSwapDo(news, olds, own.undo); }, redo() { _trackSwapDo(olds, news, own.redo); } });
}
function _trackGroupRun(items) {
  const nu = _trackGroupNew(items); if (!nu) return;
  _trackSwap(items, [nu], nu);
  showSaveStatus('🔗 트랙 ' + items.length + '개를 한 항목(묶음객체)으로 묶었습니다 — 되돌리기 Ctrl+Z');
}
function _trackUngroupRun(item, n) {
  if (n > 300 && !confirm('조각이 ' + n.toLocaleString() + '개입니다. 목록에 ' + n.toLocaleString() + '줄이 생깁니다.\n\n그래도 풀까요?')) return;
  const news = _trackUngroupNew(item); if (!news || news.length < 2) return;
  _trackSwap([item], news, null);
  try { queueAddrFetch(news); } catch (e) {}
  showSaveStatus('✂ 묶음을 ' + news.length + '개 트랙으로 풀었습니다 — 되돌리기 Ctrl+Z');
}

// ══════════════════════════════════════════════════
//  사이드바 「문자」 탭 (2026-11-17)
//  지도 위 문자(메모·CAD 문자·지번)를 목록으로. 항목(allItems)이 아니라 따로 그린다.
//  클릭 = 그 문자로 이동(🔒 Hold 면 이동 안 함)·잠깐 강조, 더블클릭·우클릭 = 수정창(수정·✥ 이동·삭제).
//  🔲 필터가 켜져 있으면 화면 안 문자만. 체크칸 = 지도에 문자 보이기/숨기기.
//  페이지 어댑터: _textAll() · _textInfo(o) → {t, col, lat, lng} · _textFocus(o) · _textEdit(o) · _textSetVisible(on)
//  문자 수가 바뀌는 곳에서 _textCountRefresh() 를 부른다(묶어서 한 번만 다시 그림).
// ══════════════════════════════════════════════════
let _textCountTimer = null, _textSel = null;
function _textCountRefresh() {
  if (_textCountTimer) return;
  _textCountTimer = setTimeout(() => {
    _textCountTimer = null;
    if (typeof currentFilter !== 'undefined' && currentFilter === 'text') { try { renderList(); } catch (e) {} return; }
    const sp = document.querySelector('.ftab[data-f="text"] span');
    if (sp) sp.textContent = _textTabLabel();
  }, 60);
}
function _textTabLabel() { return '문자(' + _textAll().length + ')'; }
function _textRowsFiltered() {
  let ls = _textAll();
  if (typeof viewFilterOn !== 'undefined' && viewFilterOn) {
    try {
      const b = _viewLLBounds();
      ls = ls.filter(o => { const i = _textInfo(o); return i.lat >= b[0] && i.lat <= b[2] && i.lng >= b[1] && i.lng <= b[3]; });
    } catch (e) {}
  }
  return ls;
}
// renderList 가 문자 탭일 때 부른다 — 번호 칸 + 나머지 칸을 합친 한 칸(색·글자)
function _renderTextRows(tbody) {
  const ls = _textRowsFiltered();
  const badge = document.getElementById('itemCountBadge'); if (badge) badge.textContent = ls.length;
  const ncol = Math.max(2, document.querySelectorAll('#photoTable thead th').length);
  const MAX = 5000;
  if (_textSel && !ls.includes(_textSel)) _textSel = null;
  const frag = document.createDocumentFragment();
  ls.slice(0, MAX).forEach((o, i) => {
    const inf = _textInfo(o);
    const tr = document.createElement('tr');
    tr._textObj = o;
    if (o === _textSel) tr.classList.add('selected');
    const numTd = document.createElement('td');
    numTd.textContent = i + 1;
    numTd.style.cssText = 'text-align:center;color:#777;font-size:11px;';
    const nameTd = document.createElement('td');
    nameTd.colSpan = ncol - 1;
    const one = String(inf.t || '').replace(/\s*\n\s*/g, ' / ');
    const sw = document.createElement('span');
    sw.style.cssText = 'display:inline-block;width:12px;height:12px;border-radius:2px;margin-right:6px;vertical-align:middle;'
      + 'border:1px solid rgba(0,0,0,.45);background:' + (inf.col || '#FFEB00') + ';';
    const nm = document.createElement('span'); nm.className = 'item-name'; nm.textContent = one || '(빈 문자)';
    nameTd.append(sw, nm);
    nameTd.title = (inf.t || '') + '\n— 클릭: 그 자리로 이동 · 더블클릭/우클릭: 수정·이동·삭제 · 지도에서 길게 눌러 끌면 옮김';
    tr.append(numTd, nameTd);
    tr.onclick = () => {
      _textSel = o;
      tbody.querySelectorAll('tr').forEach(r => r.classList.toggle('selected', r._textObj === o));
      _textFocus(o);
    };
    tr.ondblclick = e => { e.stopPropagation(); _textEdit(o); };
    tr.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); tr.onclick(); _textEdit(o); };
    frag.appendChild(tr);
  });
  if (ls.length > MAX) {
    const tr = document.createElement('tr'), td = document.createElement('td');
    td.colSpan = ncol; td.style.cssText = 'color:#888;text-align:center;';
    td.textContent = '… ' + (ls.length - MAX).toLocaleString() + '개 더 있음 (🔲 필터로 화면 안 문자만 보세요)';
    tr.appendChild(td); frag.appendChild(tr);
  }
  tbody.appendChild(frag);
}
// 문자 탭 체크칸 — 두 페이지 applyVisibility 맨 앞에서
function _textVisApply(on) {
  _textSetVisible(on);
  document.querySelectorAll('.ftab[data-f="text"]').forEach(b => b.classList.toggle('hidden-type', !on));
  renderList();
}

/* ════════════════════════════════════
   촬영연도 — 연도별 항공사진 공통 (국토지리정보원, 2026-12-25 Vmap 에서 옮김 — 두 지도가 같이 씀)
   그리는 방법만 페이지마다 다르다: 브이월드 = OpenLayers WMTS 층, 카카오 = Tileset 덧층(캔버스에 재투영)
════════════════════════════════════ */
const NGII_AIR_URL  = 'https://map.ngii.go.kr/airmapprime/map/wmts';
// NGIS_AIR 매트릭스셋 해상도(m/px) — 국토정보맵 wmts_ngiiMap 스크립트와 동일
const NGII_AIR_RES  = [66846.72,33423.36,16711.68,8355.84,4177.92,2088.96,1044.48,522.24,
                       261.12,130.56,65.28,32.64,16.32,8.16,4.08,2.04,1.02,0.51,0.255,0.1275,0.06375];
const NGII_AIR_ORIG = [-200000, 4000000];
// 목록 API 가 막히면 쓰는 기본값 (2011년부터 매년 제공)
const NGII_AIR_YEARS_FALLBACK = [2024,2023,2022,2021,2020,2019,2018,2017,2016,2015,2014,2013,2012,2011];
/* 연도별로 제공되는 최대 타일 레벨(2026-08-03 전국 실측):
     2011~2019 -> 17 (0.51 m/px) / 2020~2024 -> 18 (0.255 m/px)
   이보다 확대해서 요청하면 404 가 떠서 '영상 없음' 으로 잘못 판정됐다.
   → 타일격자를 해당 레벨까지만 만들어 두면 OpenLayers 가 가장 깊은 레벨을
     끌어올려(확대해서) 그려준다. 더 확대해도 화면이 비지 않는다.
   ※ 나중에 19레벨이 생겨도 404 는 안 나므로(덜 선명할 뿐) 안전한 기본값이다. */
function ngiiAirMaxLevel(year) { return Number(year) >= 2020 ? 18 : 17; }

// 횡메르카토르(GRS80) 정/역투영 급수식 — 5179(국토정보) · 5181(카카오). [경도,위도](도) ↔ [x,y](m)
function _tmProj(K0, LON0D, X0, Y0) {
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP2 = E2 / (1 - E2),
        LAT0 = 38 * Math.PI / 180, LON0 = LON0D * Math.PI / 180, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const M = p => A * ((1 - E2/4 - 3*E2*E2/64 - 5*E2*E2*E2/256) * p
                    - (3*E2/8 + 3*E2*E2/32 + 45*E2*E2*E2/1024) * Math.sin(2*p)
                    + (15*E2*E2/256 + 45*E2*E2*E2/1024) * Math.sin(4*p)
                    - (35*E2*E2*E2/3072) * Math.sin(6*p));
  const M0 = M(LAT0);
  // [경도,위도](도) -> [x,y](m)
  function fwd(c) {
    const phi = c[1] * D2R, lam = c[0] * D2R;
    const s = Math.sin(phi), co = Math.cos(phi), t = Math.tan(phi);
    const N = A / Math.sqrt(1 - E2 * s * s), T = t * t, C = EP2 * co * co;
    const a1 = (lam - LON0) * co, a2 = a1*a1, a3 = a2*a1, a4 = a2*a2, a5 = a4*a1, a6 = a4*a2;
    return [
      K0 * N * (a1 + (1 - T + C) * a3 / 6
                + (5 - 18*T + T*T + 72*C - 58*EP2) * a5 / 120) + X0,
      K0 * (M(phi) - M0 + N * t * (a2 / 2
                + (5 - T + 9*C + 4*C*C) * a4 / 24
                + (61 - 58*T + T*T + 600*C - 330*EP2) * a6 / 720)) + Y0
    ];
  }
  // [x,y](m) -> [경도,위도](도)
  function inv(c) {
    const xx = c[0] - X0, yy = c[1] - Y0;
    const Mv = M0 + yy / K0, se = Math.sqrt(1 - E2), e1 = (1 - se) / (1 + se);
    const mu = Mv / (A * (1 - E2/4 - 3*E2*E2/64 - 5*E2*E2*E2/256));
    const p1 = mu + (3*e1/2 - 27*e1*e1*e1/32) * Math.sin(2*mu)
                  + (21*e1*e1/16 - 55*Math.pow(e1,4)/32) * Math.sin(4*mu)
                  + (151*e1*e1*e1/96) * Math.sin(6*mu)
                  + (1097*Math.pow(e1,4)/512) * Math.sin(8*mu);
    const s = Math.sin(p1), co = Math.cos(p1), t = Math.tan(p1);
    const C1 = EP2 * co * co, T1 = t * t;
    const N1 = A / Math.sqrt(1 - E2 * s * s);
    const R1 = A * (1 - E2) / Math.pow(1 - E2 * s * s, 1.5);
    const D = xx / (N1 * K0), D2 = D*D, D3 = D2*D, D4 = D2*D2, D5 = D4*D, D6 = D4*D2;
    const phi = p1 - (N1 * t / R1) * (D2 / 2
          - (5 + 3*T1 + 10*C1 - 4*C1*C1 - 9*EP2) * D4 / 24
          + (61 + 90*T1 + 298*C1 + 45*T1*T1 - 252*EP2 - 3*C1*C1) * D6 / 720);
    const lam = LON0 + (D - (1 + 2*T1 + C1) * D3 / 6
          + (5 - 2*C1 + 28*T1 - 3*C1*C1 + 8*EP2 + 24*T1*T1) * D5 / 120) / co;
    return [lam * R2D, phi * R2D];
  }
  return { fwd, inv };
}

// 화면에 그 해 영상이 없는 곳이 있으면 아래쪽 가운데에 안내 (c = {ok, bad} 타일 수)
function _airMsgShow(year, c) {
  const el = document.getElementById('airYearMsg');
  if (!el) return;
  if (!c || c.bad === 0) { el.style.display = 'none'; return; }
  if (c.ok === 0) { el.className = 'none';    el.textContent = year + '년 항공사진이 이 지역에는 없습니다'; }
  else            { el.className = 'partial'; el.textContent = '빈 곳은 ' + year + '년 촬영본이 없는 구역입니다'; }
  el.style.display = 'block';
}

// 연도 목록 채우기 (실패하면 기본 목록)
function loadAirYears() {
  const sel = document.getElementById('airYear');
  if (!sel) return;
  const fill = ys => ys.forEach(y => {
    const o = document.createElement('option');
    o.value = y; o.textContent = y + '년';
    sel.appendChild(o);
  });
  fetch('https://map.ngii.go.kr/openapi/AirPhotoYearList.do', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'TYPE=STORE&API=WMTS&REQUEST=LIST'
  }).then(r => r.json()).then(j => {
    const ys = (j && j.SUCCESS && Array.isArray(j.RESULT))
      ? j.RESULT.map(o => o.year).filter(Boolean).sort((a, b) => b - a) : [];
    fill(ys.length ? ys : NGII_AIR_YEARS_FALLBACK);
  }).catch(() => fill(NGII_AIR_YEARS_FALLBACK));
}
