#!/usr/bin/env node
/*
 * ai-news-digest — 의존성 없는 AI 뉴스 다이제스트 수집기 (Node 18+ 내장 fetch) — on-demand
 * - RSS/Atom + Discourse JSON(c/<cat>/<id>.json) 피드를 모아 키워드 필터/태깅
 * - 결과: ./digest/YYYY-MM-DD_raw.md  (수집=결정론적 1단계)
 * - 우선 소스(priority)는 최근 N시간 제한 없이 최신 N개를 별도 섹션에 전부 노출
 * - 피드별 실패는 격리·건너뜀(한 피드 죽어도 전체 진행), 쿠키/인증 미사용(공개 엔드포인트만)
 * 사용: node digest.js            (보고 싶을 때 그때 실행)
 *       DIGEST_HOURS=48 node digest.js
 * 이후(2단계, 선택): 사람/LLM이 raw를 읽고 ./digest/YYYY-MM-DD.md(요약본) 작성 — maker≠checker
 */
const fs = require('fs');
const path = require('path');

const OUT_DIR = path.join(__dirname, 'digest');             // 표준 출력 폴더 (standalone)
const HOURS = Number(process.env.DIGEST_HOURS || 24);
const PRIORITY_MAX = Number(process.env.DIGEST_PRIORITY_MAX || 20);
const NOW = Date.now();

// ── 편집 가능: 구독 피드. type 'discourse'면 Discourse JSON, 없으면 RSS/Atom. priority면 우선 노출 ──
const FEEDS = [
  { name: 'PyTorch KR News', cat: '국내', type: 'discourse', priority: true, url: 'https://discuss.pytorch.kr/c/news/14.json?page=1' },
  { name: 'GeekNews', cat: '국내', priority: true, url: 'https://news.hada.io/rss/news' },
  { name: 'AI타임스 (aitimes.com)', cat: '국내', priority: true, url: 'https://cdn.aitimes.com/rss/gn_rss_allArticle.xml' },
  { name: 'AI타임스 (aitimes.kr)', cat: '국내', priority: true, url: 'https://www.aitimes.kr/rss/allArticle.xml' },
  { name: 'Simon Willison', cat: '뉴스레터', url: 'https://simonwillison.net/atom/everything/' },
  { name: 'Import AI',      cat: '뉴스레터', url: 'https://importai.substack.com/feed' },
  { name: 'Ahead of AI',    cat: '뉴스레터', url: 'https://magazine.sebastianraschka.com/feed' },
  { name: 'Latent Space',   cat: '뉴스레터', url: 'https://www.latent.space/feed' },
  { name: 'HF Blog',        cat: '논문/기술', url: 'https://huggingface.co/blog/feed.xml' },
  { name: 'arXiv cs.CL',    cat: '논문/기술', url: 'http://export.arxiv.org/rss/cs.CL' },
  { name: 'arXiv cs.LG',    cat: '논문/기술', url: 'http://export.arxiv.org/rss/cs.LG' },
  { name: 'r/LocalLLaMA',   cat: '커뮤니티',  url: 'https://www.reddit.com/r/LocalLLaMA/.rss' },
  { name: 'r/ClaudeAI',     cat: '커뮤니티',  url: 'https://www.reddit.com/r/ClaudeAI/.rss' },
  { name: 'OpenAI News',    cat: '공식',      url: 'https://openai.com/news/rss.xml' },
  { name: 'Google DeepMind',cat: '공식',      url: 'https://deepmind.google/blog/rss.xml' },
];

// ── 관심 키워드 (제목+요약 매칭 수가 관심도 점수) ──
const KEYWORDS = ['claude','codex','mcp','agent','agentic','rag','retrieval','llm','gpt','gemini',
  'llama','mistral','fine-tun','embedding','vector','prompt','ocr','pdf','document ai','automation',
  'workflow','loop','skill','obsidian','knowledge','crawl','scrap','seo','gpu','quantiz','ollama',
  'vllm','reasoning','에이전트','자동화','크롤','문서','블로그'];

const decode = s => !s ? '' : s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')
  .replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/&#x27;/gi,"'").replace(/&nbsp;/g,' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g,' ').trim();

const grab = (re, block) => { const m = block.match(re); return m ? m[1] : ''; };

function parseRss(xml, feed) {
  const out = [];
  const blocks = xml.match(/<(?:item|entry)[\s>][\s\S]*?<\/(?:item|entry)>/g) || [];
  for (const b of blocks) {
    const title = decode(grab(/<title[^>]*>([\s\S]*?)<\/title>/, b));
    let link = decode(grab(/<link[^>]*>([\s\S]*?)<\/link>/, b));
    if (!link) { const m = b.match(/<link[^>]*href=["']([^"']+)["']/); if (m) link = m[1]; }
    if (!link) { const g = b.match(/<id[^>]*>(https?:\/\/[^<]+)<\/id>/); if (g) link = g[1].trim(); }
    let ds = ''; const dm = b.match(/<(?:pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/);
    if (dm) ds = dm[1].trim();
    const ts = ds ? Date.parse(ds) : NaN;
    const summary = decode(grab(/<(?:description|summary|content)[^>]*>([\s\S]*?)<\/(?:description|summary|content)>/, b)).slice(0, 280);
    if (title || link) out.push({ feed: feed.name, cat: feed.cat, priority: !!feed.priority, title, link, ts, dateStr: ds, summary });
  }
  return out;
}

function parseDiscourse(text, feed) {
  let j; try { j = JSON.parse(text); } catch { return []; }
  const topics = (j.topic_list && j.topic_list.topics) || [];
  const origin = new URL(feed.url).origin;
  return topics.filter(t => !t.pinned).map(t => {
    const ds = t.created_at || t.bumped_at || t.last_posted_at || '';
    const tags = (t.tags || []).map(x => typeof x === 'string' ? x : (x && x.name) || '').filter(Boolean).join(', ');
    const ex = decode(t.excerpt || '');
    return {
      feed: feed.name, cat: feed.cat, priority: !!feed.priority,
      title: decode(t.title || ''),
      link: `${origin}/t/${t.slug}/${t.id}`,
      ts: ds ? Date.parse(ds) : NaN, dateStr: ds,
      summary: (ex ? ex + ' ' : '') + (tags ? `[태그: ${tags}]` : '') + (t.posts_count ? ` (댓글 ${t.posts_count - 1})` : ''),
    };
  });
}

const score = it => {
  const hay = (it.title + ' ' + it.summary).toLowerCase();
  const hits = KEYWORDS.filter(k => hay.includes(k));
  return { n: hits.length, hits };
};

const fmtDate = ds => ds ? ds.slice(0, 16).replace('T', ' ') : '';

(async () => {
  const ok = [], fail = []; let all = [];
  await Promise.all(FEEDS.map(async f => {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(f.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (ai-digest)', 'Accept': f.type === 'discourse' ? 'application/json' : 'application/rss+xml, application/xml, */*' },
        redirect: 'follow', signal: ctrl.signal,
      });
      clearTimeout(t);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const body = await res.text();
      const items = f.type === 'discourse' ? parseDiscourse(body, f) : parseRss(body, f);
      all.push(...items); ok.push(`${f.name} (${items.length})`);
    } catch (e) { fail.push(`${f.name} — ${e.message}`); }
  }));

  const dedupe = arr => { const s = new Set(); return arr.filter(it => { const k = it.link || it.title; if (!k || s.has(k)) return false; s.add(k); return true; }); };

  // 우선 소스: 소스별로 최신 PRIORITY_PER개씩 (시간 제한 없음)
  const PRIORITY_PER = Number(process.env.DIGEST_PRIORITY_PER || 12);
  const priGroups = {};
  dedupe(all.filter(it => it.priority)).forEach(it => { (priGroups[it.feed] = priGroups[it.feed] || []).push(it); });
  let priority = [];
  for (const f of Object.keys(priGroups)) priority.push(...priGroups[f].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, PRIORITY_PER));
  // 일반 소스: 최근 HOURS시간
  const cutoff = NOW - HOURS * 3600 * 1000;
  let recent = dedupe(all.filter(it => !it.priority && (isNaN(it.ts) ? true : it.ts >= cutoff)));
  recent.forEach(it => { const s = score(it); it.score = s.n; it.hits = s.hits; });
  const hot = recent.filter(it => it.score > 0).sort((a, b) => b.score - a.score || (b.ts || 0) - (a.ts || 0));

  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, `${date}_raw.md`);

  let md = `---\nid: digest-raw-${date}\ntype: digest-raw\ntitle: "AI 다이제스트 raw — ${date}"\nstatus: draft\ncreated: ${date}\ntags: [digest, raw, auto]\n---\n\n`;
  md += `# AI 다이제스트 (raw) — ${date}\n\n`;
  md += `> 🤖 \`digest.js\` 수집(on-demand). **다음: Claude Code에게 "오늘 다이제스트 요약해줘" → \`${date}.md\` 요약본.**\n`;
  md += `> 피드 ${FEEDS.length}(성공 ${ok.length}/실패 ${fail.length}) · 우선소스 ${priority.length} · 일반 최근 ${HOURS}h: 관심 ${hot.length}/전체 ${recent.length}\n\n`;

  if (priority.length) {
    md += `## 📌 우선 소스 (내가 직접 보는 곳)\n\n`;
    for (const f of Object.keys(priGroups)) {
      const items = priGroups[f].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, PRIORITY_PER);
      if (!items.length) continue;
      md += `### ${f}\n`;
      for (const it of items) {
        md += `- **[${it.title}](${it.link})** — ${it.dateStr ? fmtDate(it.dateStr) : ''}\n`;
        if (it.summary) md += `  - ${it.summary}\n`;
      }
      md += `\n`;
    }
  }

  md += `## ⭐ 관심도 높은 항목 (키워드 매칭순)\n\n`;
  for (const it of hot.slice(0, 40)) {
    md += `- **[${it.title}](${it.link})** — _${it.feed}_${it.dateStr ? ` · ${fmtDate(it.dateStr)}` : ''} · 🔑 ${it.hits.slice(0, 6).join(', ')}\n`;
    if (it.summary) md += `  - ${it.summary}\n`;
  }
  md += `\n## 📚 소스별 기타 (키워드 미매칭)\n\n`;
  const rest = recent.filter(it => it.score === 0), byCat = {};
  rest.forEach(it => { (byCat[it.cat] = byCat[it.cat] || []).push(it); });
  for (const cat of Object.keys(byCat)) {
    md += `### ${cat}\n`;
    for (const it of byCat[cat].slice(0, 25)) md += `- [${it.title}](${it.link}) — _${it.feed}_\n`;
    md += `\n`;
  }
  if (fail.length) { md += `## ⚠️ 수집 실패 피드 (URL 점검/교체 권장)\n`; fail.forEach(f => md += `- ${f}\n`); }
  md += `\n---\n*생성: ${new Date().toISOString()} · 쿠키/인증 미사용 · 피드 편집: \`tools/ai_digest/digest.js\`의 FEEDS 배열*\n`;

  fs.writeFileSync(outPath, md, 'utf-8');
  console.log('WROTE', outPath);
  console.log(`ok=${ok.length} fail=${fail.length} priority=${priority.length} hot=${hot.length} recent=${recent.length}`);
  if (fail.length) console.log('FAILED:', fail.join(' | '));
})();
