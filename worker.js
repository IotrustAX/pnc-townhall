const OWNER = 'IotrustAX';
const REPO = 'pnc-townhall';
const BRANCH = 'main';
const API = 'https://api.github.com';

// 큐시트 실시간 동기화 — 발표자 화면(hub.html)이 지금 몇 번째 순서인지 저장/조회하는 곳.
// 저장소는 비서봇(총무 Apps Script, 타운홀 자동화를 이미 담당 중)의 CacheService를 재활용한다.
// 이 URL 자체는 비밀이 아니고(ANYONE 배포), TOWNHALL_CUE_SECRET(Worker 비밀값)으로만 보호된다.
const TOWNHALL_CUE_WEBAPP =
  'https://script.google.com/macros/s/AKfycbyXO4EyeZokFs7gQ5YdWP8qgTnGSeJliWCfxHKahqvG9Nty6v-neBO5lSiNw6uKYLCBKQ/exec';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/upload' && request.method === 'POST') {
      try {
        return await handleUpload(request, env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    if (url.pathname === '/api/check-month' && request.method === 'GET') {
      try {
        return await handleCheckMonth(url, env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    if (url.pathname === '/api/cue-set' && request.method === 'POST') {
      try {
        return await handleCueSet(request, env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    if (url.pathname === '/api/cue-state' && request.method === 'GET') {
      try {
        return await handleCueState(env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    if (url.pathname === '/api/cue-cmd-set' && request.method === 'POST') {
      try {
        return await handleCueCmdSet(request, env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    if (url.pathname === '/api/cue-cmd-get' && request.method === 'GET') {
      try {
        return await handleCueCmdGet(env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    if (url.pathname === '/api/delete-month' && request.method === 'POST') {
      try {
        return await handleDeleteMonth(request, env);
      } catch (err) {
        return jsonResponse({ error: String((err && err.message) || err) }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};

// 발표자 화면(hub.html)이 연사를 넘길 때마다 호출 — 실패해도 발표 자체엔 영향 없게 조용히 무시한다.
async function handleCueSet(request, env) {
  if (!env.TOWNHALL_CUE_SECRET) return jsonResponse({ ok: false, error: 'not configured' }, 500);
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse({ ok: false, error: 'invalid body' }, 400);
  }
  const idx = parseInt(body.idx, 10);
  if (isNaN(idx) || idx < 0) return jsonResponse({ ok: false, error: 'invalid idx' }, 400);

  const u = TOWNHALL_CUE_WEBAPP +
    '?action=townhallCue&op=set&idx=' + idx +
    '&secret=' + encodeURIComponent(env.TOWNHALL_CUE_SECRET);
  const res = await fetch(u);
  const data = await res.json().catch(() => ({ ok: false, error: 'bad upstream response' }));
  return jsonResponse(data, res.ok ? 200 : 502);
}

// 큐시트 화면(cue.html)이 2~3초 간격으로 폴링해서 "지금 몇 번째 순서인지" 읽어오는 곳.
async function handleCueState(env) {
  if (!env.TOWNHALL_CUE_SECRET) return jsonResponse({ ok: false, error: 'not configured' }, 500);
  const u = TOWNHALL_CUE_WEBAPP +
    '?action=townhallCue&op=get&secret=' + encodeURIComponent(env.TOWNHALL_CUE_SECRET);
  const res = await fetch(u);
  const data = await res.json().catch(() => ({ ok: false, error: 'bad upstream response' }));
  return jsonResponse(data, res.ok ? 200 : 502);
}

// 공동호스트가 큐시트 화면에서 "다음/이전" 버튼을 눌렀을 때 호출 — 발표자 화면이 뒤이어
// cue-cmd-get으로 이 명령을 읽어가 실제로 넘긴다(아래 handleCueCmdGet).
async function handleCueCmdSet(request, env) {
  if (!env.TOWNHALL_CUE_SECRET) return jsonResponse({ ok: false, error: 'not configured' }, 500);
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse({ ok: false, error: 'invalid body' }, 400);
  }
  const type = body.type === 'prev' ? 'prev' : 'next';
  const u = TOWNHALL_CUE_WEBAPP +
    '?action=townhallCue&op=cmdSet&type=' + type +
    '&secret=' + encodeURIComponent(env.TOWNHALL_CUE_SECRET);
  const res = await fetch(u);
  const data = await res.json().catch(() => ({ ok: false, error: 'bad upstream response' }));
  return jsonResponse(data, res.ok ? 200 : 502);
}

// 발표자 화면(hub.html)이 2.5초 간격으로 폴링해서 공동호스트가 원격으로 넘긴 게 있는지 확인.
async function handleCueCmdGet(env) {
  if (!env.TOWNHALL_CUE_SECRET) return jsonResponse({ ok: false, error: 'not configured' }, 500);
  const u = TOWNHALL_CUE_WEBAPP +
    '?action=townhallCue&op=cmdGet&secret=' + encodeURIComponent(env.TOWNHALL_CUE_SECRET);
  const res = await fetch(u);
  const data = await res.json().catch(() => ({ ok: false, error: 'bad upstream response' }));
  return jsonResponse(data, res.ok ? 200 : 502);
}

function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeJsString(s) {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function formatMonthTitle(month) {
  const parts = month.split('-');
  return parts[0] + '년 ' + parseInt(parts[1], 10) + '월 타운홀';
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function gh(env, path, opts) {
  opts = opts || {};
  const headers = Object.assign(
    {
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'pnc-townhall-uploader',
    },
    opts.headers || {}
  );
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  return fetch(API + path, Object.assign({}, opts, { headers }));
}

async function ghJson(env, path, opts) {
  const res = await gh(env, path, opts);
  if (!res.ok) {
    const text = await res.text();
    throw new Error('GitHub API ' + path + ' 실패 (' + res.status + '): ' + text.slice(0, 300));
  }
  return res.json();
}

function decodeGhContent_(base64Content) {
  return new TextDecoder().decode(
    Uint8Array.from(atob(base64Content.replace(/\n/g, '')), (c) => c.charCodeAt(0))
  );
}

function unescapeJsString_(s) {
  return s.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

// hub.html의 SPEAKERS 배열에서 { name, fileName } 목록을 순서대로 뽑아낸다(인트로 포함).
function parseSpeakersFromHub_(hubHtml) {
  const re = /\{\s*name:\s*"((?:[^"\\]|\\.)*)",\s*file:\s*"speakers\/([^"]+)"\s*\}/g;
  const out = [];
  let m;
  while ((m = re.exec(hubHtml))) {
    out.push({ name: unescapeJsString_(m[1]), fileName: m[2] });
  }
  return out;
}

// cue.html의 AGENDA 배열에서 { name, note, duration, kind } 목록을 순서대로 뽑아낸다(인트로 포함).
// 구버전(26-11 이전) 회차는 cue.html 자체가 없을 수 있어, 그런 경우 호출 쪽에서 빈 배열로 처리한다.
function parseAgendaFromCue_(cueHtml) {
  const re = /\{\s*name:\s*"((?:[^"\\]|\\.)*)",\s*note:\s*"((?:[^"\\]|\\.)*)",\s*duration:\s*(null|\d+),\s*kind:\s*"(speaker|segment)"\s*\}/g;
  const out = [];
  let m;
  while ((m = re.exec(cueHtml))) {
    out.push({
      name: unescapeJsString_(m[1]),
      note: unescapeJsString_(m[2]),
      duration: m[3] === 'null' ? null : parseInt(m[3], 10),
      kind: m[4],
    });
  }
  return out;
}

async function handleCheckMonth(url, env) {
  const month = (url.searchParams.get('month') || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return jsonResponse({ error: '월 형식이 올바르지 않습니다' }, 400);
  }
  const hubRes = await gh(env, '/repos/' + OWNER + '/' + REPO + '/contents/events/' + month + '/hub.html');
  if (hubRes.status === 404) {
    return jsonResponse({ exists: false });
  }
  if (!hubRes.ok) {
    throw new Error('GitHub 조회 실패 (' + hubRes.status + ')');
  }
  const hubData = await hubRes.json();
  const speakersFull = parseSpeakersFromHub_(decodeGhContent_(hubData.content));

  // cue.html이 없는(이 기능 이전) 회차도 있으니, 없으면 메모·소요시간·구분 없이 조회만 된다.
  let agendaFull = [];
  const cueRes = await gh(env, '/repos/' + OWNER + '/' + REPO + '/contents/events/' + month + '/cue.html');
  if (cueRes.ok) {
    const cueData = await cueRes.json();
    agendaFull = parseAgendaFromCue_(decodeGhContent_(cueData.content));
  }

  // 인트로(0번)는 관리 화면에서 편집 대상이 아니라 제외하고, 나머지를 1:1 인덱스로 짝짓는다.
  const items = speakersFull.slice(1).map((s, i) => {
    const a = agendaFull[i + 1] || {};
    return {
      name: s.name,
      fileName: s.fileName,
      note: a.note || '',
      duration: typeof a.duration === 'number' ? a.duration : null,
      kind: a.kind || 'speaker',
    };
  });
  return jsonResponse({ exists: true, items, speakers: items.map((it) => it.name) });
}

async function handleUpload(request, env) {
  const form = await request.formData();
  const month = (form.get('month') || '').toString().trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return jsonResponse({ error: '월 형식이 올바르지 않습니다 (예: 2026-12)' }, 400);
  }

  // 각 줄은 ① 발표자료가 있는 '연사'거나 ② 자료 없이 이름만 있는 '세그먼트'(오프닝/Q&A/클로징 등)다.
  // 세그먼트는 안내 화면(SEGMENT_TEMPLATE)을 자동 생성해 끼워 넣어, hub.html 내비게이션엔 둘 다
  // 똑같이 "순서 하나"로 들어간다 — 그래야 큐시트 실시간 동기화(idx)가 세그먼트도 놓치지 않는다.
  const items = [];
  let i = 0;
  while (form.has('name_' + i)) {
    const name = (form.get('name_' + i) || '').toString().trim();
    const file = form.get('file_' + i);
    const note = (form.get('note_' + i) || '').toString().trim();
    const durationRaw = (form.get('duration_' + i) || '').toString().trim();
    const duration = durationRaw ? parseInt(durationRaw, 10) : null;
    const hasFile = file && typeof file === 'object' && 'arrayBuffer' in file;
    // 기존 회차를 "수정" 중일 때, 이 줄의 파일을 안 바꿨으면 관리 화면이 기존 파일명을 같이 보내온다.
    // 그러면 새로 안 올리고 기존 파일을 그대로 둔 채 이름만 재사용한다(덮어쓰기/재업로드 없음).
    const keepFileName = (form.get('keepFile_' + i) || '').toString().trim();

    if (name) {
      if (hasFile) {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        if (ext !== 'pdf' && ext !== 'html') {
          return jsonResponse({ error: name + ': PDF 또는 HTML 파일만 올릴 수 있습니다 (받은 파일: ' + file.name + ')' }, 400);
        }
        const safeFileName = 'speaker' + (i + 1) + '.' + ext;
        const buf = await file.arrayBuffer();
        items.push({ name, fileName: safeFileName, base64: toBase64(buf), note, duration, kind: 'speaker', keep: false });
      } else if (keepFileName) {
        items.push({ name, fileName: keepFileName, note, duration, kind: 'speaker', keep: true });
      } else {
        const safeFileName = 'segment' + (i + 1) + '.html';
        const segmentHtml = SEGMENT_TEMPLATE.replace(/__NAME__/g, escapeHtml(name)).replace('__NOTE__', escapeHtml(note));
        items.push({ name, fileName: safeFileName, html: segmentHtml, note, duration, kind: 'segment', keep: false });
      }
    }
    i++;
  }

  if (items.length === 0) {
    return jsonResponse({ error: '최소 1개의 순서가 필요합니다 (이름 + 자료, 또는 자료 없는 순서는 이름만)' }, 400);
  }

  const monthTitle = formatMonthTitle(month);

  // hub.html 내비게이션용 — 세그먼트도 연사와 똑같은 모양(name+file)으로 들어간다(기존 구조 그대로).
  const speakersArrayJs = items
    .map((s) => '    { name: "' + escapeJsString(s.name) + '", file: "speakers/' + s.fileName + '" },')
    .join('\n');
  const fullArrayJs = '    { name: "인트로", file: "speakers/intro.html" },\n' + speakersArrayJs;
  const hubHtml = HUB_TEMPLATE.replace('__SPEAKERS_ARRAY__', fullArrayJs);

  const agendaItems = items
    .map((s, idx) => '      <div class="item"><span class="num">' + (idx + 1) + '</span><span>' + escapeHtml(s.name) + '</span></div>')
    .join('\n');
  const introHtml = INTRO_TEMPLATE.replace(/__TITLE_MONTH__/g, monthTitle).replace('__AGENDA__', agendaItems);

  // 큐시트(cue.html)용 — 인트로를 포함해 hub.html의 idx와 1:1로 맞춘다(안 맞으면 동기화가 엉킨다).
  const cueAgendaJs = ['    { name: "인트로", note: "", duration: null, kind: "segment" },']
    .concat(items.map((s) =>
      '    { name: "' + escapeJsString(s.name) + '", note: "' + escapeJsString(s.note || '') +
      '", duration: ' + (s.duration ? s.duration : 'null') + ', kind: "' + s.kind + '" },'
    ))
    .join('\n');
  const cueHtml = CUE_TEMPLATE.replace(/__TITLE_MONTH__/g, monthTitle).replace('__AGENDA_ARRAY__', cueAgendaJs);

  const files = [
    { path: 'events/' + month + '/hub.html', content: hubHtml },
    { path: 'events/' + month + '/pdf-viewer.html', content: PDF_VIEWER_TEMPLATE },
    { path: 'events/' + month + '/speakers/intro.html', content: introHtml },
    { path: 'events/' + month + '/cue.html', content: cueHtml },
  ];
  for (const s of items) {
    if (s.keep) continue; // 기존 파일 그대로 유지 — 다시 올리지 않는다
    if (s.kind === 'segment') {
      files.push({ path: 'events/' + month + '/speakers/' + s.fileName, content: s.html });
    } else {
      files.push({ path: 'events/' + month + '/speakers/' + s.fileName, base64: s.base64 });
    }
  }

  const indexFile = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/contents/index.html?ref=' + BRANCH);
  const indexContent = decodeGhContent_(indexFile.content);
  const hubPath = 'events/' + month + '/hub.html';
  const cuePath = 'events/' + month + '/cue.html';
  let newIndexContent = indexContent;
  if (!indexContent.includes(hubPath)) {
    const linkLine =
      '    <li><a class="main-link" href="' + hubPath + '" target="_blank" rel="noopener">' + monthTitle + '</a>' +
      '<a class="cue-link" href="' + cuePath + '" target="_blank" rel="noopener">👀 큐시트</a></li>';
    newIndexContent = indexContent.replace('<ul>', '<ul>\n' + linkLine);
  }
  files.push({ path: 'index.html', content: newIndexContent });

  const commitSha = await commitFiles(env, files, monthTitle + ' 발표자료 업로드 (업로드 도구)');

  return jsonResponse({
    ok: true,
    month,
    speakerCount: items.length,
    commit: commitSha,
    url: 'https://pnc-townhall.recruit-9d6.workers.dev/' + hubPath,
    cueUrl: 'https://pnc-townhall.recruit-9d6.workers.dev/' + cuePath,
  });
}

async function commitFiles(env, files, message) {
  const ref = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/ref/heads/' + BRANCH);
  const latestCommitSha = ref.object.sha;
  const latestCommit = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/commits/' + latestCommitSha);
  const baseTreeSha = latestCommit.tree.sha;

  const treeItems = [];
  for (const f of files) {
    const body = f.base64
      ? JSON.stringify({ content: f.base64, encoding: 'base64' })
      : JSON.stringify({ content: f.content, encoding: 'utf-8' });
    const blob = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/blobs', { method: 'POST', body });
    treeItems.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
  }

  const tree = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
  });

  const commit = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/commits', {
    method: 'POST',
    body: JSON.stringify({ message, tree: tree.sha, parents: [latestCommitSha] }),
  });

  await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/refs/heads/' + BRANCH, {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha }),
  });

  return commit.sha;
}

// 회차(월) 전체를 통째로 삭제 — 그 폴더 밑 파일 전부를 트리에서 제거(sha:null)하고,
// index.html에서 그 회차로 가는 링크 줄도 같이 지워 한 커밋으로 반영한다.
// 깃 커밋 기록 자체에서 완전히 지우는 건 아니다(사용법.txt에 안내된 기존 운영 방식과 동일).
async function commitDeleteMonth_(env, month, newIndexContent) {
  const ref = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/ref/heads/' + BRANCH);
  const latestCommitSha = ref.object.sha;
  const latestCommit = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/commits/' + latestCommitSha);
  const baseTreeSha = latestCommit.tree.sha;

  const fullTree = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/trees/' + baseTreeSha + '?recursive=1');
  const prefix = 'events/' + month + '/';
  const toDelete = (fullTree.tree || []).filter((t) => t.type === 'blob' && t.path.indexOf(prefix) === 0);
  if (toDelete.length === 0) return null;

  const treeItems = toDelete.map((t) => ({ path: t.path, mode: t.mode, type: 'blob', sha: null }));

  const indexBlob = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/blobs', {
    method: 'POST',
    body: JSON.stringify({ content: newIndexContent, encoding: 'utf-8' }),
  });
  treeItems.push({ path: 'index.html', mode: '100644', type: 'blob', sha: indexBlob.sha });

  const tree = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
  });

  const commit = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/commits', {
    method: 'POST',
    body: JSON.stringify({ message: formatMonthTitle(month) + ' 자료 삭제 (관리 화면)', tree: tree.sha, parents: [latestCommitSha] }),
  });

  await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/git/refs/heads/' + BRANCH, {
    method: 'PATCH',
    body: JSON.stringify({ sha: commit.sha }),
  });

  return { commitSha: commit.sha, deletedCount: toDelete.length };
}

async function handleDeleteMonth(request, env) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse({ error: 'invalid body' }, 400);
  }
  const month = (body.month || '').toString().trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return jsonResponse({ error: '월 형식이 올바르지 않습니다' }, 400);
  }

  const indexFile = await ghJson(env, '/repos/' + OWNER + '/' + REPO + '/contents/index.html?ref=' + BRANCH);
  const indexContent = decodeGhContent_(indexFile.content);
  const hubPath = 'events/' + month + '/hub.html';
  const escPath = hubPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lineRe = new RegExp('\\n {4}<li>(?:(?!</li>).)*?' + escPath + '(?:(?!</li>).)*?</li>', 's');
  const newIndexContent = indexContent.replace(lineRe, '');

  const result = await commitDeleteMonth_(env, month, newIndexContent);
  if (!result) {
    return jsonResponse({ error: month + ' 회차 자료를 찾을 수 없습니다' }, 404);
  }

  return jsonResponse({ ok: true, month, deletedFiles: result.deletedCount, commit: result.commitSha });
}

const HUB_TEMPLATE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>타운홀미팅 발표자료</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>%F0%9F%8F%9B%EF%B8%8F</text></svg>">
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  #stage { position: fixed; inset: 0; }
  #stage iframe { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
  #empty-msg {
    position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
    color: #ccc; font-family: "Malgun Gothic", sans-serif; font-size: 20px; text-align: center; padding: 0 20px;
  }

  #bar {
    position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%);
    display: flex; align-items: center; gap: 14px;
    background: rgba(20,20,20,0.82); color: #fff;
    padding: 10px 18px; border-radius: 999px;
    font-family: "Malgun Gothic", sans-serif; font-size: 15px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.35);
    transition: opacity 0.2s, transform 0.2s;
    z-index: 10;
  }
  #bar.hidden { opacity: 0; transform: translateX(-50%) translateY(20px); pointer-events: none; }

  #bar button {
    background: #fff; color: #111; border: 0; border-radius: 999px;
    padding: 8px 16px; font-size: 15px; cursor: pointer; font-weight: 600;
  }
  #bar button:disabled { background: #555; color: #999; cursor: default; }
  #bar button:hover:not(:disabled) { background: #e5e5e5; }

  #label { min-width: 160px; text-align: center; white-space: nowrap; cursor: pointer; border-radius: 10px; padding: 4px 8px; }
  #label:hover { background: rgba(255,255,255,0.08); }
  #label .name { font-weight: 700; }
  #label .count { opacity: 0.7; font-size: 13px; margin-top: 2px; }

  #jumpMenu {
    position: fixed; left: 50%; bottom: 72px; transform: translateX(-50%);
    background: rgba(20,20,20,0.95); border-radius: 12px; padding: 8px;
    display: none; flex-direction: column; gap: 2px; min-width: 240px; max-height: 60vh; overflow-y: auto;
    box-shadow: 0 4px 16px rgba(0,0,0,0.4); z-index: 12;
    font-family: "Malgun Gothic", sans-serif;
  }
  #jumpMenu.open { display: flex; }
  #jumpMenu .item {
    display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 8px;
    color: #fff; font-size: 14px; cursor: pointer; white-space: nowrap;
  }
  #jumpMenu .item:hover { background: rgba(255,255,255,0.1); }
  #jumpMenu .item.current { background: rgba(255,255,255,0.18); font-weight: 700; }
  #jumpMenu .item .n { opacity: 0.5; width: 18px; flex-shrink: 0; }

  body.cursor-hidden, body.cursor-hidden * { cursor: none !important; }
</style>
</head>
<body>

<!--
  여기 목록만 고치면 됩니다.
  name  : 화면 하단에 표시될 연사 이름
  file  : speakers 폴더 안에 넣은 파일명 (html 또는 pdf)
  순서대로 상영되며, 아래쪽 "다음/이전" 버튼으로 넘깁니다.
-->
<script>
  const SPEAKERS = [
__SPEAKERS_ARRAY__
  ];
</script>

<div id="stage">
  <iframe id="frame"></iframe>
</div>
<div id="empty-msg" style="display:none;">발표자료가 아직 등록되지 않았습니다.<br>hub.html 안의 SPEAKERS 목록에 파일을 추가해 주세요.</div>

<div id="bar" class="hidden">
  <button id="prevBtn">◀ 이전 연사</button>
  <div id="label" title="연사 목록 보기">
    <div class="name" id="nameText">-</div>
    <div class="count" id="countText">-</div>
  </div>
  <button id="nextBtn">다음 연사 ▶</button>
  <button id="fsBtn" title="전체화면">⛶</button>
</div>
<div id="jumpMenu"></div>

<script>
  let idx = 0;
  const frame = document.getElementById('frame');
  const nameText = document.getElementById('nameText');
  const countText = document.getElementById('countText');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const bar = document.getElementById('bar');
  const fsBtn = document.getElementById('fsBtn');
  const emptyMsg = document.getElementById('empty-msg');
  const stage = document.getElementById('stage');
  const label = document.getElementById('label');
  const jumpMenu = document.getElementById('jumpMenu');

  // 일부 업로드 자료(예: speaker1.html)는 내부에 또 iframe을 품고 있어서,
  // 바깥쪽에만 포커스를 줘도 방향키가 그 안쪽까지 전달되지 않는다.
  // 보이는(화면에 표시된) 가장 안쪽 문서까지 재귀적으로 따라 들어가 포커스를 준다.
  function focusDeepest(win) {
    try {
      win.focus();
      const doc = win.document;
      for (const f of doc.querySelectorAll('iframe')) {
        const style = win.getComputedStyle(f);
        if (style.display !== 'none' && style.visibility !== 'hidden') {
          focusDeepest(f.contentWindow);
          return;
        }
      }
    } catch (e) { /* 접근 불가(다른 출처 등) 시 무시 */ }
  }
  function refocusFrame() {
    try { focusDeepest(frame.contentWindow); } catch (e) {}
  }

  // enterFromEnd: 이전 연사에서 "뒤로" 넘어온 경우, 마지막 페이지/슬라이드부터 보여준다.
  // PDF는 ?start=last 를 뷰어가 직접 처리하고, 커스텀 HTML 자료는 총 슬라이드 수를 hub.html이
  // 모르므로(각자 형식이 달라서) 같은 신호(?start=last)만 넘겨주고, 마지막으로 가는 건 그 자료
  // 자신의 스크립트가 처리한다(자료 쪽에 그 처리가 없으면 기존처럼 처음부터 보임).
  function resolveSrc(file, enterFromEnd) {
    const ext = file.split('.').pop().toLowerCase();
    if (ext === 'pdf') {
      let url = 'pdf-viewer.html?file=' + encodeURIComponent(file);
      if (enterFromEnd) url += '&start=last';
      return url;
    }
    return enterFromEnd ? file + '?start=last' : file;
  }

  function render(enterFromEnd) {
    if (SPEAKERS.length === 0) {
      stage.style.display = 'none';
      emptyMsg.style.display = 'flex';
      nameText.textContent = '-';
      countText.textContent = '-';
      prevBtn.disabled = true;
      nextBtn.disabled = true;
      return;
    }
    const s = SPEAKERS[idx];
    const src = resolveSrc(s.file, enterFromEnd);
    frame.src = src;
    nameText.textContent = s.name;
    countText.textContent = (idx + 1) + ' / ' + SPEAKERS.length;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === SPEAKERS.length - 1;

    // 공동호스트가 보는 큐시트(cue.html)가 "지금 몇 번째 순서인지" 따라가도록 조용히 알려준다.
    // 실패해도(네트워크 문제 등) 발표 자체엔 전혀 영향 없게 완전히 무시한다.
    try {
      fetch('/api/cue-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idx: idx }),
      }).catch(() => {});
    } catch (e) {}

    // 새 자료가 뜰 때 자동으로 포커스를 줘서, 화면을 한번 클릭하지 않아도
    // 바로 방향키/클리커가 먹히게 한다 (안 그러면 포커스가 이전 버튼 등에 남아있어
    // 방향키를 눌러도 반응이 없는 문제가 있었음).
    frame.onload = () => {
      try {
        refocusFrame();
        attachActivityListeners(frame.contentDocument);
      } catch (e) { /* 접근 불가 시 무시 */ }
    };
  }

  // speaker1.html처럼 내부에 또 iframe을 품은 자료는, 그 안쪽에서 마우스가 움직여도
  // 바깥(부모) 문서까지 전달되지 않는다. 모든 중첩 iframe까지 재귀적으로 따라 들어가
  // 마우스 감지 리스너를 걸어줘야, 안쪽 화면에서도 컨트롤 바가 제대로 나타난다.
  function attachActivityListeners(doc) {
    try {
      doc.addEventListener('mousemove', onActivity);
      if (document.body.classList.contains('cursor-hidden')) {
        doc.body.style.setProperty('cursor', 'none', 'important');
      }
      for (const f of doc.querySelectorAll('iframe')) {
        try { attachActivityListeners(f.contentDocument); } catch (e) {}
      }
    } catch (e) { /* 접근 불가(다른 출처 등) 시 무시 */ }
  }

  function goNext() {
    if (idx < SPEAKERS.length - 1) { idx++; render(false); }
  }
  function goPrev() {
    if (idx > 0) { idx--; render(true); }
  }

  prevBtn.addEventListener('click', goPrev);
  nextBtn.addEventListener('click', goNext);

  window.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.hubNav === 'next') goNext();
    else if (e.data.hubNav === 'prev') goPrev();
  });

  // 심플한 규칙: 마우스가 화면 아래쪽(컨트롤 바 높이)에 있으면 보이고, 벗어나면 바로 숨는다.
  // 연사 목록(jumpMenu)을 열어둔 채로 위쪽을 보고 있을 때는 바가 사라지면 안 되니 계속 보여준다.
  function showBar() { bar.classList.remove('hidden'); }
  function hideBarNow() { bar.classList.add('hidden'); }
  function updateBarVisibility(clientY) {
    if (jumpMenu.classList.contains('open') || clientY > window.innerHeight - 110) showBar();
    else hideBarNow();
  }
  document.addEventListener('mouseleave', hideBarNow);

  fsBtn.addEventListener('click', () => {
    const action = !document.fullscreenElement
      ? document.documentElement.requestFullscreen()
      : document.exitFullscreen();
    action.then(refocusFrame).catch(() => {});
  });

  // 가운데 이름 부분을 누르면 전체 연사 목록이 떠서, 순서 상관없이 바로 그 연사로 이동할 수 있다.
  function buildJumpMenu() {
    jumpMenu.innerHTML = '';
    SPEAKERS.forEach((s, i) => {
      const item = document.createElement('div');
      item.className = 'item' + (i === idx ? ' current' : '');
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = i + 1;
      const name = document.createElement('span');
      name.textContent = s.name;
      item.appendChild(n);
      item.appendChild(name);
      item.addEventListener('click', () => {
        idx = i;
        render(false);
        closeJumpMenu();
      });
      jumpMenu.appendChild(item);
    });
  }
  function closeJumpMenu() { jumpMenu.classList.remove('open'); }
  label.addEventListener('click', (e) => {
    e.stopPropagation();
    if (jumpMenu.classList.contains('open')) { closeJumpMenu(); refocusFrame(); }
    else { buildJumpMenu(); jumpMenu.classList.add('open'); }
  });
  document.addEventListener('click', (e) => {
    if (jumpMenu.classList.contains('open') && !jumpMenu.contains(e.target) && e.target !== label) {
      closeJumpMenu();
    }
  });
  // 메뉴가 열린 채로 화면(iframe) 쪽을 클릭하면 포커스가 iframe으로 넘어가면서
  // 부모 문서는 blur된다 — 그 경우도 메뉴를 닫아준다.
  window.addEventListener('blur', closeJumpMenu);

  // 전체화면일 때 3초간 마우스를 안 움직이면 커서를 숨긴다 (영상 플레이어와 동일한 방식).
  // 현재 보이는 자료가 iframe이라 그 안에서 움직이는 마우스는 따로 감지해줘야 한다.
  let cursorTimer = null;
  function setCursorRecursive(doc, hidden) {
    try {
      doc.body.style.cursor = hidden ? 'none' : '';
      if (hidden) doc.body.style.setProperty('cursor', 'none', 'important');
      for (const f of doc.querySelectorAll('iframe')) {
        try { setCursorRecursive(f.contentDocument, hidden); } catch (e) {}
      }
    } catch (e) {}
  }
  function showCursor() {
    document.body.classList.remove('cursor-hidden');
    setCursorRecursive(frame.contentDocument, false);
  }
  function hideCursor() {
    document.body.classList.add('cursor-hidden');
    setCursorRecursive(frame.contentDocument, true);
  }
  function resetCursorTimer() {
    showCursor();
    clearTimeout(cursorTimer);
    if (document.fullscreenElement) cursorTimer = setTimeout(hideCursor, 3000);
  }
  function onActivity(e) {
    resetCursorTimer();
    updateBarVisibility(e.clientY);
  }
  document.addEventListener('mousemove', onActivity);
  document.addEventListener('fullscreenchange', () => {
    clearTimeout(cursorTimer);
    if (document.fullscreenElement) resetCursorTimer();
    else showCursor();
  });

  // 공동호스트가 큐시트 화면에서 "다음/이전"을 눌렀을 때 이 화면에서도 실제로 넘겨준다.
  // 첫 조회는 실행 없이 기준값만 저장 — 안 그러면 전에 눌러둔(옛날) 명령이 새로고침할 때마다 재실행된다.
  let lastSeenCmdTs = null;
  async function pollRemoteCmd() {
    try {
      const res = await fetch('/api/cue-cmd-get', { cache: 'no-store' });
      const data = await res.json();
      if (!data || !data.ok) return;
      if (lastSeenCmdTs === null) { lastSeenCmdTs = data.ts || 0; return; }
      if (data.ts && data.ts > lastSeenCmdTs) {
        lastSeenCmdTs = data.ts;
        if (data.type === 'next') goNext();
        else if (data.type === 'prev') goPrev();
      }
    } catch (e) {}
  }
  pollRemoteCmd();
  setInterval(pollRemoteCmd, 2500);

  render();
</script>

</body>
</html>
`;

const INTRO_TEMPLATE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>타운홀미팅 안내</title>
<style>
  html, body { margin: 0; height: 100%; background: #0a0d0c; color: #fff;
    font-family: "Malgun Gothic", sans-serif; display: flex; align-items: center; justify-content: center;
    overflow: hidden; }
  .glow {
    position: absolute; width: 900px; height: 900px; border-radius: 50%;
    background: radial-gradient(circle, rgba(47,122,122,0.35) 0%, rgba(47,122,122,0) 70%);
  }
  .box { position: relative; text-align: center; }
  .eyebrow { color: #7fd1c5; letter-spacing: 4px; font-size: 16px; font-weight: 700; margin-bottom: 18px; }
  h1 { font-size: 52px; margin: 0 0 14px; }
  .sub { font-size: 20px; color: #aab; margin: 0 0 56px; }
  .agenda { display: inline-flex; flex-direction: column; gap: 14px; text-align: left; }
  .agenda .item { display: flex; align-items: baseline; gap: 14px; font-size: 20px; }
  .agenda .num { color: #2F7A7A; font-weight: 700; width: 24px; }
  .brand { position: fixed; left: 32px; bottom: 28px; font-weight: 700; letter-spacing: 2px; color: #fff; opacity: 0.85; }
</style>
</head>
<body>
  <div class="glow"></div>
  <div class="box">
    <div class="eyebrow">TOWN HALL MEETING</div>
    <h1>__TITLE_MONTH__</h1>
    <p class="sub">곧 시작합니다</p>
    <div class="agenda">
__AGENDA__
    </div>
  </div>
  <div class="brand">IOTRUST</div>

<script>
  function goNext() { parent.postMessage({ hubNav: 'next' }, '*'); }
  function goPrev() { parent.postMessage({ hubNav: 'prev' }, '*'); }
  document.addEventListener('keydown', (e) => {
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); goNext(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); goPrev(); }
  });
  document.addEventListener('click', (e) => {
    (e.clientX < window.innerWidth * 0.2 ? goPrev : goNext)();
  });
</script>
</body>
</html>
`;

const PDF_VIEWER_TEMPLATE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>PDF 뷰어</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #canvas-wrap { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; }
  #pageInfo {
    position: fixed; left: 16px; bottom: 16px; color: #fff; opacity: 0.5;
    font-family: "Malgun Gothic", sans-serif; font-size: 13px; pointer-events: none;
  }
  #loading {
    position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
    color: #777; font-family: "Malgun Gothic", sans-serif; font-size: 15px; text-align: center; padding: 0 20px;
  }
</style>
</head>
<body>
<div id="loading">불러오는 중…</div>
<div id="canvas-wrap"></div>
<div id="pageInfo"></div>

<script src="../../pdf.min.js"></script>
<script>
  pdfjsLib.GlobalWorkerOptions.workerSrc = '../../pdf.worker.min.js';

  const params = new URLSearchParams(location.search);
  const fileParam = params.get('file');
  const startLast = params.get('start') === 'last';
  const wrap = document.getElementById('canvas-wrap');
  const pageInfo = document.getElementById('pageInfo');
  const loading = document.getElementById('loading');

  let pdfDoc = null;
  let pageNum = 1;
  let rendering = false;

  function renderPage(num) {
    if (!pdfDoc) return;
    rendering = true;
    pdfDoc.getPage(num).then((page) => {
      const dpr = window.devicePixelRatio || 1;
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(window.innerWidth / base.width, window.innerHeight / base.height) * dpr;
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = (viewport.width / dpr) + 'px';
      canvas.style.height = (viewport.height / dpr) + 'px';

      page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise.then(() => {
        wrap.innerHTML = '';
        wrap.appendChild(canvas);
        pageInfo.textContent = num + ' / ' + pdfDoc.numPages;
        rendering = false;
      });
    });
  }

  function goTo(num) {
    if (!pdfDoc || rendering) return;
    if (num < 1) { parent.postMessage({ hubNav: 'prev' }, '*'); return; }
    if (num > pdfDoc.numPages) { parent.postMessage({ hubNav: 'next' }, '*'); return; }
    pageNum = num;
    renderPage(pageNum);
  }

  if (!fileParam) {
    loading.textContent = 'PDF 파일 경로(file 파라미터)가 없습니다.';
  } else {
    pdfjsLib.getDocument(fileParam).promise.then((doc) => {
      pdfDoc = doc;
      if (startLast) pageNum = pdfDoc.numPages;
      loading.style.display = 'none';
      renderPage(pageNum);
    }).catch((err) => {
      loading.textContent = 'PDF를 불러오지 못했습니다: ' + err.message;
    });
  }

  document.addEventListener('keydown', (e) => {
    if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) { goTo(pageNum + 1); e.preventDefault(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { goTo(pageNum - 1); e.preventDefault(); }
  });

  document.addEventListener('click', (e) => {
    if (e.clientX > window.innerWidth / 2) goTo(pageNum + 1);
    else goTo(pageNum - 1);
  });

  window.addEventListener('resize', () => renderPage(pageNum));
</script>
</body>
</html>
`;

// 자료 없는 순서(세그먼트: 오프닝/Q&A/클로징 등)용 안내 화면 — 인트로와 같은 느낌으로,
// 제목(순서 이름)만 크게 보여준다. 클릭/방향키로 다음 순서로 넘어간다(인트로와 동일 동작).
const SEGMENT_TEMPLATE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>__NAME__</title>
<style>
  html, body { margin: 0; height: 100%; background: #0a0d0c; color: #fff;
    font-family: "Malgun Gothic", sans-serif; display: flex; align-items: center; justify-content: center;
    overflow: hidden; }
  .glow {
    position: absolute; width: 900px; height: 900px; border-radius: 50%;
    background: radial-gradient(circle, rgba(47,122,122,0.35) 0%, rgba(47,122,122,0) 70%);
  }
  .box { position: relative; text-align: center; padding: 0 40px; }
  h1 { font-size: 56px; margin: 0; }
  .note { font-size: 20px; color: #aab; margin-top: 20px; }
  .brand { position: fixed; left: 32px; bottom: 28px; font-weight: 700; letter-spacing: 2px; color: #fff; opacity: 0.85; }
</style>
</head>
<body>
  <div class="glow"></div>
  <div class="box">
    <h1>__NAME__</h1>
    <p class="note">__NOTE__</p>
  </div>
  <div class="brand">IOTRUST</div>

<script>
  function goNext() { parent.postMessage({ hubNav: 'next' }, '*'); }
  function goPrev() { parent.postMessage({ hubNav: 'prev' }, '*'); }
  document.addEventListener('keydown', (e) => {
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); goNext(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); goPrev(); }
  });
  document.addEventListener('click', (e) => {
    (e.clientX < window.innerWidth * 0.2 ? goPrev : goNext)();
  });
</script>
</body>
</html>
`;

// 공동호스트용 큐시트 — 발표자 화면과 별도 주소(events/월/cue.html)로 열람한다.
// 발표자는 몰라도 되는 화면이라 hub.html에는 아무 링크도 넣지 않는다(index.html에만 노출).
const CUE_TEMPLATE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>__TITLE_MONTH__ 큐시트</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>%F0%9F%91%80</text></svg>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; min-height: 100%; background: #0f1115; color: #fff;
    font-family: "Malgun Gothic", sans-serif; }
  .wrap { max-width: 560px; margin: 0 auto; padding: 28px 20px 60px; }
  .topbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 4px; }
  h1 { font-size: 19px; margin: 0; }
  .status { font-size: 12px; color: #789; display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #2EB67D; flex-shrink: 0; }
  .dot.stale { background: #E8912D; }

  .elapsed { font-size: 12px; color: #789; margin: 10px 0 0; }
  .elapsed b { color: #cde; font-weight: 700; }

  .now-card {
    margin: 14px 0 14px; padding: 18px 20px; border-radius: 14px;
    background: linear-gradient(135deg, #17302e, #14161a); border: 1px solid #2F7A7A;
  }
  .now-label { font-size: 12px; color: #7fd1c5; font-weight: 700; letter-spacing: 1px; margin-bottom: 6px; }
  .now-name { font-size: 25px; font-weight: 700; word-break: keep-all; }
  .now-meta { font-size: 13px; color: #9aa; margin-top: 8px; }
  .now-note { font-size: 14px; color: #cde; margin-top: 10px; line-height: 1.6; white-space: pre-wrap; }

  .nav-row { display: flex; gap: 10px; margin-bottom: 8px; }
  .nav-btn {
    flex: 1; background: #1b1e24; border: 1px solid #2a2e37; color: #cde;
    border-radius: 10px; padding: 12px; font-size: 14px; font-weight: 700; cursor: pointer;
  }
  .nav-btn:hover:not(:disabled) { border-color: #2F7A7A; }
  .nav-btn:disabled { opacity: 0.4; cursor: default; }
  .nav-warn { font-size: 11px; color: #678; text-align: center; margin: 0 0 22px; }

  ul.agenda { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .item {
    display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-radius: 10px;
    background: #1b1e24; opacity: 0.55;
  }
  .item .n { width: 20px; flex-shrink: 0; font-size: 13px; color: #789; text-align: center; padding-top: 1px; }
  .item .main { flex: 1; min-width: 0; }
  .item .name { font-size: 15px; font-weight: 600; word-break: keep-all; }
  .item .note { font-size: 12px; color: #9aa; margin-top: 3px; line-height: 1.5; white-space: pre-wrap; }
  .item .dur { font-size: 12px; color: #789; flex-shrink: 0; padding-top: 1px; white-space: nowrap; }
  .item.current { opacity: 1; background: #1a2b2a; border: 1px solid #2F7A7A; }
  .item.next { opacity: 0.85; }
  .item.done .name { text-decoration: line-through; color: #667; }

  .err { margin-top: 16px; font-size: 13px; color: #ff8a8a; line-height: 1.6; }
</style>
</head>
<body>
<div class="wrap">
  <div class="topbar">
    <h1>__TITLE_MONTH__ 큐시트</h1>
    <div class="status"><span class="dot" id="dot"></span><span id="statusText">연결 중…</span></div>
  </div>
  <div class="elapsed" id="elapsed"></div>

  <div class="now-card">
    <div class="now-label">지금 순서 — <span id="nowCount">-</span></div>
    <div class="now-name" id="nowName">-</div>
    <div class="now-meta" id="nowMeta"></div>
    <div class="now-note" id="nowNote" style="display:none;"></div>
  </div>

  <div class="nav-row">
    <button class="nav-btn" id="prevBtn">◀ 이전 연사</button>
    <button class="nav-btn" id="nextBtn">다음 연사 ▶</button>
  </div>
  <div class="nav-warn">⚠ 누르면 발표자 화면도 그 연사로 통째로 넘어가요(슬라이드 한 장이 아님) — 꼭 필요할 때만 사용하세요</div>

  <ul class="agenda" id="agendaList"></ul>
  <div class="err" id="err" style="display:none;"></div>
</div>

<script>
  const AGENDA = [
__AGENDA_ARRAY__
  ];

  const listEl = document.getElementById('agendaList');
  const nowName = document.getElementById('nowName');
  const nowMeta = document.getElementById('nowMeta');
  const nowNote = document.getElementById('nowNote');
  const nowCount = document.getElementById('nowCount');
  const dot = document.getElementById('dot');
  const statusText = document.getElementById('statusText');
  const errEl = document.getElementById('err');
  const elapsedEl = document.getElementById('elapsed');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');

  const PLANNED_TOTAL = AGENDA.reduce((sum, a) => sum + (a.duration || 0), 0);
  let startedAt = 0;
  let curIdx = 0;

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function render(idx) {
    curIdx = idx;
    nowCount.textContent = (idx + 1) + ' / ' + AGENDA.length;
    const cur = AGENDA[idx] || {};
    nowName.textContent = cur.name || '-';
    nowMeta.textContent = cur.duration ? ('예상 ' + cur.duration + '분') : '';
    nowNote.textContent = cur.note || '';
    nowNote.style.display = cur.note ? 'block' : 'none';
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= AGENDA.length - 1;

    listEl.innerHTML = '';
    AGENDA.forEach((a, i) => {
      const li = document.createElement('li');
      li.className = 'item' + (i === idx ? ' current' : i === idx + 1 ? ' next' : i < idx ? ' done' : '');
      li.innerHTML =
        '<span class="n">' + (i + 1) + '</span>' +
        '<span class="main"><span class="name">' + escapeHtml(a.name) + '</span>' +
        (a.note ? '<div class="note">' + escapeHtml(a.note) + '</div>' : '') + '</span>' +
        (a.duration ? '<span class="dur">' + a.duration + '분</span>' : '');
      listEl.appendChild(li);
    });
  }

  function renderElapsed() {
    if (!startedAt) { elapsedEl.textContent = ''; return; }
    const mins = Math.max(0, Math.floor((Date.now() - startedAt) / 60000));
    elapsedEl.innerHTML = '⏱ 경과 <b>' + mins + '분</b>' + (PLANNED_TOTAL ? ' / 예정 ' + PLANNED_TOTAL + '분' : '');
  }
  setInterval(renderElapsed, 1000);

  async function sendCmd(type, btn) {
    const other = btn === prevBtn ? nextBtn : prevBtn;
    btn.disabled = true;
    other.disabled = true;
    try {
      await fetch('/api/cue-cmd-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
    } catch (e) {}
    setTimeout(() => render(curIdx), 2000); // 2초 뒤 경계(처음/끝) 기준으로 버튼 상태 복원
  }
  prevBtn.addEventListener('click', () => sendCmd('prev', prevBtn));
  nextBtn.addEventListener('click', () => sendCmd('next', nextBtn));

  async function poll() {
    try {
      const res = await fetch('/api/cue-state', { cache: 'no-store' });
      const data = await res.json();
      if (!data || data.ok === false) throw new Error((data && data.error) || '조회 실패');
      render(Math.max(0, Math.min(data.idx || 0, AGENDA.length - 1)));
      startedAt = data.startedAt || 0;
      renderElapsed();
      dot.className = 'dot';
      statusText.textContent = '실시간 연동 중';
      errEl.style.display = 'none';
    } catch (e) {
      dot.className = 'dot stale';
      statusText.textContent = '업데이트 지연 중';
      errEl.textContent = '⚠ 서버와 통신이 원활하지 않아요 — 마지막으로 받은 내용을 보여주고 있어요. (' + e.message + ')';
      errEl.style.display = 'block';
    }
  }

  let timer = null;
  function startPolling() {
    if (timer) return;
    poll();
    timer = setInterval(poll, 3000);
  }
  function stopPolling() {
    if (timer) { clearInterval(timer); timer = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPolling(); else startPolling();
  });
  render(0);
  startPolling();
</script>
</body>
</html>
`;
