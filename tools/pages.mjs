// 소개 페이지와 개인정보처리방침을 만든다. 직업·장·스킬 이름은 게임 데이터에서 가져온다.
//   node tools/pages.mjs ko    about.html, privacy.html
//   node tools/pages.mjs en    about-en.html, privacy-en.html (글은 tools/pages-en.mjs)
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), EN = process.argv[2] === 'en'; if (EN) { vm.runInThisContext(fs.readFileSync(R + '/js/text-en.js', 'utf8')); globalThis.ABYSS_LANG = 'en'; }
const { CLASSES, CLASS_ORDER, CHAPTERS, AREAS } = await import('../js/data.js'), { DEMONS } = await import('../js/story.js');
if (EN) { (await import('./pages-en.mjs')).make({ R, CLASSES, CLASS_ORDER, CHAPTERS, AREAS, DEMONS }); process.exit(0); }
const U = 'https://kkm8793-spec.github.io/abyss-bell/', H = ['쉬움', '보통', '어려움'];
const say = { knight: '맞을수록, 때릴수록 분노가 찹니다. 물러서지 않고 적진 한가운데에서 대검을 휘두릅니다.', mage: '불, 얼음, 번개를 번갈아 쓰면 공명이 쌓여 점점 세집니다. 멀리서 넓은 범위를 한꺼번에 터뜨립니다.', rogue: '단검으로 표식을 새기고, 등 뒤로 순간이동해 한꺼번에 터뜨립니다. 그 적이 쓰러지면 곧바로 다시 쓸 수 있습니다.', gunner: '멀리 있는 적일수록 아프게 때립니다. 덫을 깔고 물러서면서 싸울 자리를 직접 만듭니다.', witch: '해골 전사를 앞세우고 쓰러진 적의 시체를 터뜨립니다. 적이 많이 죽을수록 강해집니다.', lancer: '긴 창을 쓰고, 창끝으로 맞히면 더 아픕니다. 공격을 받아치면 그 자리에서 주변을 크게 벱니다.' };
const who = CLASS_ORDER.map(k => { const c = CLASSES[k], d = DEMONS[k]; return `      <li style="--c:${c.color}">
        <img src="page/c-${k}.webp" width="480" height="600" loading="lazy" alt="${c.name}">
        <div>
          <blockquote>${d.pick}<cite>${c.name}의 몸속에 있는 ${d.title}, ${d.name}</cite></blockquote>
          <h3>${c.name}</h3>
          <p>${say[k]}</p>
          <p class="sk"><span>스킬: ${c.skills.map(s => s.name).join(', ')}</span><span>다루기: ${H[c.diff - 1]}</span></p>
        </div>
      </li>`; }).join('\n');
const CH = [null, ['베어 놓은 악마가 아침이면 다시 걸어 다닙니다. 묘지기의 열쇠를 빼앗고 가라앉은 수도원을 지나, 군주를 흡수하러 갔다가 돌아오지 않은 거인을 찾아 내려갑니다.', '매달린 심장 아래에서 거인 모르반과 싸우는 원소술사'], ['탑 바닥이 꺼진 자리에 계단이 더 있습니다. 백 년 전에 가라앉은 도시에서 사람들은 걸어 다니면서도 자고 있습니다.', '물 고인 목욕탕에서 몽유병자들에게 둘러싸인 마탄사수'], ['잠의 군주를 흡수한 날 밤, 잠든 내 머릿속입니다. 지나온 곳들이 뒤틀려 있고, 잊으려고 잠가 둔 문이 하나 있습니다.', '깨진 거울이 있는 방에서 자기와 똑같이 생긴 적과 싸우는 혈기사']];
const ch = [1, 2, 3].map(i => `      <li>
        <img src="page/ch${i}.webp" width="960" height="600" loading="lazy" alt="${CH[i][1]}">
        <div>
          <h3><small>${CHAPTERS[i].name}</small>${CHAPTERS[i].title}</h3>
          <p>${CH[i][0]}</p>
          <p class="go">${CHAPTERS[i].areas.map(a => AREAS[a].name).join(', ')}</p>
        </div>
      </li>`).join('\n');
const head = (t, d, f, og) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>${t}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="${d}">
<meta name="theme-color" content="#0a0807">
<link rel="canonical" href="${U}${f}">
<link rel="alternate" hreflang="ko" href="${U}${f}">
<link rel="alternate" hreflang="en" href="${U}${f.replace('.html', '-en.html')}">
${og ? `<meta property="og:type" content="website">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${U}${f}">
<meta property="og:image" content="${U}page/og.jpg">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
` : ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&amp;family=Song+Myung&amp;display=swap">
<link rel="stylesheet" href="page/page.css">
</head>
`, foot = on => `<footer>
  <div class="wrap">
    <ul>
      <li><a href="./">게임 시작하기</a></li>
      <li>${on === 'about' ? '<a href="about.html" aria-current="page">게임 소개</a>' : '<a href="about.html">게임 소개</a>'}</li>
      <li>${on === 'privacy' ? '<a href="privacy.html" aria-current="page">개인정보처리방침</a>' : '<a href="privacy.html">개인정보처리방침</a>'}</li>
      <li><a href="https://github.com/kkm8793-spec/abyss-bell/issues">문의</a></li>
      <li><a href="${on}-en.html" lang="en" hreflang="en">English</a></li>
    </ul>
    <p>피와 괴물이 나오는 어두운 분위기의 게임입니다.${on === 'about' ? ' 이 페이지의 그림은 모두 게임이 그린 화면이고, 일부는 카메라 위치를 바꿔 찍었습니다.' : ''}</p>
  </div>
</footer>
</body>
</html>
`;
fs.writeFileSync(R + '/about.html', head('악마를 삼킨 자 | 폰과 PC에서 바로 하는 액션 RPG', '악마는 베어도 죽지 않습니다. 몸속에 악마를 하나씩 가둔 여섯 영웅 가운데 하나를 골라 땅 밑으로 내려가는 3D 액션 RPG. 설치 없이 브라우저에서 바로 합니다.', 'about.html', true) + `<body>
<header class="top">
  <img src="page/hero.webp" width="1600" height="900" fetchpriority="high" alt="">
  <div class="wrap">
    <h1><img src="page/logo.webp" width="747" height="530" alt="악마를 삼킨 자"></h1>
    <p class="lead">베어도 죽지 않는다. 흡수해야 끝난다.</p>
    <p class="how">폰과 PC 브라우저에서 바로 하는 3D 액션 RPG입니다. 설치나 가입 없이 무료로 할 수 있습니다.</p>
    <a class="play" href="./">게임 시작하기</a>
  </div>
</header>

<main>
<section>
  <div class="wrap">
    <h2>아침이면 다시 걸어 다닌다</h2>
    <p>한 달 전, 야영지 아래에서 땅이 열렸습니다. 악마는 베어 놓아도 아침이면 또 걸어 다닙니다. 산 사람이 제 몸에 흡수해야 그칩니다.</p>
    <p>겨울에 거인 모르반이 맨 아래의 군주를 흡수하러 내려갔습니다. 다녀와서 엘리즈 수녀네 문을 고쳐 주겠다고 했는데, 돌아오지 않았습니다. 그다음이 당신입니다. 당신의 몸속에도 이미 하나가 들어 있고, 내려가는 내내 말을 겁니다.</p>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>여섯 영웅, 여섯 악마</h2>
    <p>직업을 고르면 몸속의 악마도 함께 고르게 됩니다. 스킬은 모두 그 악마의 힘이고, 싸우는 방식도 직업마다 다릅니다.</p>
    <ul class="who">
${who}
    </ul>
  </div>
</section>

<section>
  <div class="wrap pair">
    <div>
      <h2>쓰러뜨린 악마가 내 스킬이 된다</h2>
      <p>보스를 쓰러뜨리면 그 악마를 흡수해 새 스킬을 얻습니다. 모두 아홉 개이고, 그중 두 개를 골라 전투 버튼에 끼웁니다. 끼우지 않은 힘은 작은 보너스로 남습니다.</p>
      <p>어울리는 두 개를 이어 쓰면 더 세집니다. 검은 방부액을 부어 놓고 그 위에 꺼지지 않는 등불을 세우면 웅덩이가 폭발합니다. 같은 힘도 직업에 따라 효과가 조금씩 다릅니다.</p>
    </div>
    <img src="page/absorb.webp" width="960" height="600" loading="lazy" alt="보스에게서 악마를 흡수하는 장면">
  </div>
</section>

<section>
  <div class="wrap">
    <h2>세 개의 장, 보스 열 명</h2>
    <ol class="ch">
${ch}
    </ol>
  </div>
</section>

<section>
  <div class="wrap pair">
    <img src="page/tower.webp" width="960" height="600" loading="lazy" alt="무한의 탑에서 싸우는 장면">
    <div>
      <h2>끝이 없는 탑</h2>
      <p>키운 캐릭터로 무한의 탑에 오릅니다. 5층마다 은총을 하나 고르고, 10층마다 보스가 나오고 무대가 바뀝니다. 다음에는 5층 단위로 이어서 시작할 수 있습니다.</p>
      <p>순위는 가장 높이 오른 층으로 매기고, 층이 같으면 그 층을 더 빨리 깬 쪽이 위입니다. 온라인 순위에는 직접 올리기로 한 사람의 기록만 올라갑니다.</p>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>조작</h2>
    <div class="keys">
      <img src="page/play.webp" width="780" height="1688" loading="lazy" alt="폰에서 싸우는 화면. 왼쪽 아래가 조이스틱, 오른쪽 아래가 공격과 스킬 버튼">
      <div>
        <h3>폰</h3>
        <dl>
          <dt>조이스틱</dt><dd>이동. 왼쪽과 오른쪽 가운데 고를 수 있습니다</dd>
          <dt>스킬 톡 누르기</dt><dd>알아서 조준합니다</dd>
          <dt>누른 채 끌기</dt><dd>직접 겨눕니다. 취소 표시 위에서 떼면 쓰지 않습니다</dd>
        </dl>
        <h3>PC</h3>
        <dl>
          <dt>WASD</dt><dd>이동</dd>
          <dt>마우스</dt><dd>조준, 왼쪽 버튼으로 공격</dd>
          <dt>1 2 3 4</dt><dd>스킬. Q E R F로도 됩니다</dd>
          <dt>Z X</dt><dd>흡수한 힘</dd>
          <dt>Space</dt><dd>회피</dd>
          <dt>C</dt><dd>물약</dd>
          <dt>G</dt><dd>열기, 말 걸기</dd>
        </dl>
      </div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>자주 묻는 질문</h2>
    <div class="ask">
      <details><summary>저장은 어디에 되나요?</summary><p>지금 쓰는 브라우저 안에 저절로 저장됩니다. 캐릭터는 여섯까지 만들 수 있습니다. 브라우저의 사이트 데이터를 지우면 캐릭터도 함께 사라집니다.</p></details>
      <details><summary>다른 기기로 캐릭터를 옮길 수 있나요?</summary><p>첫 화면의 「캐릭터」에서 「옮기기」를 열고 「코드 복사하기」를 누르세요. 새 기기에서는 첫 화면의 「캐릭터 가져오기」에 그 코드를 붙여 넣으면 됩니다. 코드를 가진 사람은 내 순위 기록을 바꿀 수 있으니 다른 사람에게 주지 마세요.</p></details>
      <details><summary>화면이 끊겨요.</summary><p>화질은 기기에 맞춰 저절로 조절됩니다. 그래도 끊기면 설정에서 화질을 「낮음」으로 바꿔 보세요.</p></details>
      <details><summary>3D 화면을 열 수 없다고 나와요.</summary><p>브라우저가 WebGL 2를 쓸 수 있어야 합니다. 앱 안에서 열린 화면이라면 크롬이나 사파리에서 다시 열어 보세요.</p></details>
      <details><summary>난이도를 고를 수 있나요?</summary><p>직접 고르지는 않습니다. 보통에서 시작해 제3장까지 마치면 악몽, 악몽을 마치면 지옥으로 넘어가 제1장부터 다시 시작합니다. 앞 난이도로는 돌아갈 수 없습니다.</p></details>
      <details><summary>온라인 순위에서 내 기록을 지우고 싶어요.</summary><p>첫 화면의 「무한의 탑」에서 「순위」를 누르고, 「온라인」 맨 아래의 「온라인에서 내 기록 지우기」를 두 번 누르세요. 서버에 있던 닉네임과 기록이 바로 지워집니다. 캐릭터를 모두 지웠다면 <a href="privacy.html#erase">개인정보처리방침</a>에 있는 단추로 지울 수 있습니다.</p></details>
    </div>
  </div>
</section>

<section class="last">
  <div class="wrap">
    <p>묘지는 북쪽 문 너머에 있습니다.</p>
    <a class="play" href="./">게임 시작하기</a>
  </div>
</section>
</main>

` + foot('about'));
fs.writeFileSync(R + '/privacy.html', head('개인정보처리방침 | 악마를 삼킨 자', '브라우저 게임 「악마를 삼킨 자」가 어떤 정보를 어디에 저장하고, 어떻게 지울 수 있는지 설명합니다.', 'privacy.html') + `<body>
<main class="doc">
  <a class="home" href="about.html">악마를 삼킨 자</a>
  <h1>개인정보처리방침</h1>
  <p class="date">시행일: 2026년 12월 26일</p>
  <div class="sum">
    <ul>
      <li>가입이 없습니다. 이름, 전화번호, 이메일을 묻지 않습니다.</li>
      <li>캐릭터와 설정은 쓰는 사람의 브라우저에만 저장됩니다.</li>
      <li>온라인 순위에 올리기로 했을 때만 닉네임과 탑 기록이 서버로 갑니다. 언제든 지울 수 있습니다.</li>
    </ul>
  </div>

  <h2>1. 내 기기에만 저장되는 정보</h2>
  <p>아래 정보는 브라우저의 저장 공간(로컬 저장소)에 있습니다. 게임이 다음에 이어지도록 하는 데 씁니다.</p>
  <ul>
    <li>캐릭터, 장비, 진행 상황, 탑 기록</li>
    <li>소리, 화질, 버튼 크기, 언어 같은 설정과 기기에 맞춘 화질 값</li>
    <li>닉네임, 그리고 온라인 순위에서 내 기록을 알아보기 위한 이름표(무작위로 만든 번호와 비밀값, 올리는 중인지, 마지막으로 올린 기록)</li>
  </ul>
  <p>브라우저에서 이 사이트의 데이터를 지우면 모두 사라집니다. 온라인에 올린 기록은 서버에 남으니 <a href="#erase">먼저 온라인에서 지우세요</a>. 「저장 옮기기」 코드에는 캐릭터와 닉네임, 이름표가 들어 있습니다. 코드를 가진 사람은 내 순위 기록을 바꾸거나 지울 수 있으니 다른 사람에게 주지 마세요.</p>

  <h2>2. 온라인 순위에 올릴 때 서버로 가는 정보</h2>
  <p>첫 화면의 「무한의 탑」에서 「순위」를 열고 「온라인」에서 「기록 올리기」를 누르면 그때부터 보냅니다. 직업마다 가장 좋은 기록이 하나씩 올라갑니다. 그 뒤로는 기록이 좋아지거나 닉네임을 바꿀 때 저절로 갱신되고, 「저장 옮기기」로 옮긴 기기에서도 이어집니다.</p>
  <div class="tbl"><table>
    <tr><th scope="col">정보</th><th scope="col">쓰는 곳</th><th scope="col">공개 여부</th></tr>
    <tr><td>닉네임</td><td>순위표에 표시</td><td>공개</td></tr>
    <tr><td>직업, 레벨, 층, 그 층을 깬 시간</td><td>순위 계산과 표시</td><td>공개</td></tr>
    <tr><td>무작위 번호와 비밀값</td><td>순위에서 내 기록을 찾고, 나만 고치거나 지울 수 있게 확인. 비밀값은 원래 값을 알 수 없게 바꿔서 저장</td><td>비공개</td></tr>
    <tr><td>처음 올린 시각, 마지막으로 올린 시각, 기록이 바뀐 시각</td><td>기록 관리</td><td>비공개</td></tr>
  </table></div>
  <p>닉네임에는 실명이나 연락처처럼 본인을 알아볼 수 있는 말을 쓰지 마세요.</p>

  <h2 id="erase">3. 보관 기간과 지우는 방법</h2>
  <p>순위 기록은 지울 때까지, 또는 순위 서비스를 끝낼 때까지 보관합니다. 게임에서 캐릭터를 지워도 온라인 기록은 남습니다.</p>
  <p>지우려면 게임의 「무한의 탑」에서 「순위」를 열고 「온라인」 맨 아래의 「온라인에서 내 기록 지우기」를 두 번 누르거나, 기록을 올린 브라우저에서 아래 단추를 누르세요. 2번의 정보가 모두 서버에서 바로 지워집니다.</p>
  <p class="erase"><button type="button" id="del" disabled>온라인에서 내 기록 지우기</button> <span id="say" role="status"></span></p>
  <p>기기를 잃어버렸거나 브라우저 데이터를 지워서 직접 지울 수 없으면 아래 문의처로 알려 주세요. 알려 주신 닉네임, 직업, 층과 맞는 기록을 찾아 지웁니다.</p>

  <h2>4. 게임을 띄우는 데 쓰는 외부 서비스</h2>
  <p>게임이나 이 안내 페이지를 열면 브라우저가 GitHub와 Google 서버에 접속하고, 온라인 순위를 쓰면 Supabase 서버에도 접속합니다. 이때 인터넷 통신에 필요한 IP 주소와 브라우저 종류 같은 접속 정보가 그 회사로 갑니다. GitHub와 Google의 서버는 외국에 있을 수 있습니다. 운영자는 이 정보로 방문자를 추적하지 않습니다.</p>
  <div class="tbl"><table>
    <tr><th scope="col">서비스</th><th scope="col">하는 일</th><th scope="col">그 회사의 방침</th></tr>
    <tr><td>GitHub Pages</td><td>게임 파일을 보내 줍니다. 보안을 위해 방문자의 IP 주소를 기록합니다</td><td><a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub 개인정보 안내</a></td></tr>
    <tr><td>Google Fonts</td><td>글꼴을 보내 줍니다</td><td><a href="https://developers.google.com/fonts/faq/privacy">Google Fonts 개인정보 안내</a></td></tr>
    <tr><td>Supabase</td><td>온라인 순위를 저장합니다. 저장 위치는 서울입니다. 온라인 순위를 보거나, 기록과 닉네임을 올리고 지울 때만 접속합니다</td><td><a href="https://supabase.com/privacy">Supabase 개인정보 안내</a></td></tr>
  </table></div>
  <p>이 밖에 다른 회사에 정보를 팔거나 넘기지 않습니다. 법에 따라 요구받은 경우는 예외입니다.</p>

  <h2>5. 쿠키와 광고</h2>
  <p>지금 이 게임은 쿠키를 쓰지 않고, 광고도 없습니다.</p>
  <p>앞으로 Google 애드센스 광고를 넣을 수 있습니다. 광고를 시작하면 이 방침을 시행일과 함께 다시 올리고, 그때부터 아래 내용이 적용됩니다.</p>
  <ul>
    <li>Google을 비롯한 외부 광고 회사가 쿠키를 써서, 이 사이트나 다른 사이트를 방문한 기록에 맞는 광고를 보여 줄 수 있습니다.</li>
    <li><a href="https://adssettings.google.com">Google 광고 설정</a>에서 맞춤 광고를 끌 수 있습니다. 다른 광고 회사의 맞춤 광고는 <a href="https://www.aboutads.info">aboutads.info</a>에서 끌 수 있습니다.</li>
    <li>Google이 정보를 쓰는 방식은 <a href="https://policies.google.com/technologies/partner-sites">Google의 안내</a>에 있습니다.</li>
  </ul>

  <h2>6. 어린이</h2>
  <p>나이를 묻지 않으며, 만 14세 미만 어린이의 개인정보를 일부러 모으지 않습니다. 어린이가 온라인 순위에 올린 기록을 지우고 싶은 보호자는 3번의 방법으로 지우거나 문의처로 알려 주세요.</p>

  <h2>7. 이용자의 권리</h2>
  <p>내 정보를 보여 달라거나, 고치거나 지워 달라거나, 더 쓰지 말라고 요청할 수 있습니다. 닉네임 바꾸기와 기록 지우기는 게임 안에서 바로 되고, 나머지는 문의처로 요청하면 됩니다.</p>

  <h2>8. 운영자와 문의처</h2>
  <p>운영자: <a href="https://github.com/kkm8793-spec">kkm8793-spec</a> (GitHub 계정)</p>
  <p>문의: <a href="https://github.com/kkm8793-spec/abyss-bell/issues">GitHub 문의 게시판</a>. 누구나 볼 수 있는 곳이니 연락처 같은 개인적인 내용은 적지 마세요.</p>

  <h2>9. 방침이 바뀔 때</h2>
  <p>내용이 바뀌면 이 페이지에 새 시행일과 함께 올립니다.</p>
</main>
<script type="module">
// 캐릭터를 모두 지워 게임 안에서 갈 수 없을 때도 여기서 지울 수 있다
import { forget, whoami } from './js/rank.js';
const b = document.getElementById('del'), say = document.getElementById('say'); let sure = 0;
if (whoami().on) { b.disabled = false; say.textContent = '이 브라우저에서 올린 닉네임: ' + whoami().nick; } else say.textContent = '이 브라우저에서 올린 기록이 없습니다.';
b.addEventListener('click', async () => {
  if (!sure) { sure = performance.now(); b.textContent = '정말 지울까요? 한 번 더 누르면 지워집니다'; return; } if (performance.now() - sure < 500) return;
  b.disabled = true; say.textContent = '지우는 중입니다.';
  try { await forget(); b.textContent = '지웠습니다'; say.textContent = '서버에서 닉네임과 기록을 모두 지웠습니다.'; } catch { sure = 0; b.disabled = false; b.textContent = '온라인에서 내 기록 지우기'; say.textContent = '지우지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.'; }
});
</script>

` + foot('privacy'));
