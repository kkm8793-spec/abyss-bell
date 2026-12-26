// 영어 소개 페이지와 개인정보처리방침. tools/pages.mjs가 부른다. 한국어판(pages.mjs)을 고치면 여기도 같이 고칠 것
import fs from 'node:fs';
const U = 'https://kkm8793-spec.github.io/abyss-bell/', H = ['easy', 'medium', 'hard'], ISSUES = 'https://github.com/kkm8793-spec/abyss-bell/issues';
const say = {
  knight: 'Every blow builds Rage, given or taken. He doesn\'t back off. He swings a greatsword from the middle of the crowd.',
  mage: 'Alternate fire, ice and lightning and resonance builds, making each spell stronger. Clears wide areas from far away.',
  rogue: 'Carves marks with daggers, steps behind the target and sets them all off at once. If it dies, the step is ready again.',
  gunner: 'Hits harder the farther away you are. Lays traps, falls back, and picks where the fight happens.',
  witch: 'Sends skeletons ahead and bursts the corpses of the fallen. The more enemies die, the stronger she gets.',
  lancer: 'A long spear that hurts most at the very tip. Counter an attack and it cuts everything around you.' };
const CH = [null,
  ['The demons you cut down are walking again by morning. Take the gravedigger\'s key, cross the sunken abbey, and go down after a giant who went to take in a lord and never came back.', 'The Elementalist fighting Morvan the Giant beneath a hanging heart'],
  ['The tower floor gave way, and there are more stairs. In a city that sank a hundred years ago, people walk around asleep.', 'The Hexshot surrounded by sleepwalkers in a flooded bathhouse'],
  ['The night after you take in the Lord of Sleep, inside your own sleeping head. The places you passed through are bent out of shape, and there is a door you locked so you could forget it.', 'The Blood Knight fighting an enemy with his own face in a room with a broken mirror']];
const head = (t, d, f, og) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${t}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="${d}">
<meta name="theme-color" content="#0a0807">
<link rel="canonical" href="${U}${f}">
<link rel="alternate" hreflang="en" href="${U}${f}">
<link rel="alternate" hreflang="ko" href="${U}${f.replace('-en', '')}">
${og ? `<meta property="og:type" content="website">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${U}${f}">
<meta property="og:image" content="${U}page/og.jpg">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
` : ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&amp;family=Grenze:wght@400;500&amp;display=swap">
<link rel="stylesheet" href="page/page.css">
</head>
`;
const foot = on => `<footer>
  <div class="wrap">
    <ul>
      <li><a href="./?lang=en">Play</a></li>
      <li><a href="about-en.html"${on === 'about' ? ' aria-current="page"' : ''}>About</a></li>
      <li><a href="privacy-en.html"${on === 'privacy' ? ' aria-current="page"' : ''}>Privacy</a></li>
      <li><a href="${ISSUES}">Contact</a></li>
      <li><a href="${on}.html" lang="ko" hreflang="ko">한국어</a></li>
    </ul>
    <p>A dark game, with blood and monsters.${on === 'about' ? ' Every picture on this page was drawn by the game itself. Some were taken from a moved camera.' : ''}</p>
  </div>
</footer>
</body>
</html>
`;
export function make({ R, CLASSES, CLASS_ORDER, CHAPTERS, AREAS, DEMONS }) {
  const who = CLASS_ORDER.map(k => { const c = CLASSES[k], d = DEMONS[k]; return `      <li style="--c:${c.color}">
        <img src="page/c-${k}.webp" width="480" height="600" loading="lazy" alt="${c.name}">
        <div>
          <blockquote>${d.pick}<cite>${d.name}, ${d.title}, inside the ${c.name}</cite></blockquote>
          <h3>${c.name}</h3>
          <p>${say[k]}</p>
          <p class="sk"><span>Skills: ${c.skills.map(s => s.name).join(', ')}</span><span>To play: ${H[c.diff - 1]}</span></p>
        </div>
      </li>`; }).join('\n');
  const ch = [1, 2, 3].map(i => `      <li>
        <img src="page/ch${i}.webp" width="960" height="600" loading="lazy" alt="${CH[i][1]}">
        <div>
          <h3><small>${CHAPTERS[i].name}</small>${CHAPTERS[i].title}</h3>
          <p>${CH[i][0]}</p>
          <p class="go">${CHAPTERS[i].areas.map(a => AREAS[a].name).join(', ')}</p>
        </div>
      </li>`).join('\n');
  fs.writeFileSync(R + '/about-en.html', head('The Devil I Carry | A 3D action RPG in your browser', 'Killing a demon doesn\'t end it. Someone has to take it in. Pick one of six heroes, each carrying a demon of their own, and go down. Plays in your browser on phone and PC.', 'about-en.html', true) + `<body>
<header class="top">
  <img src="page/hero.webp" width="1600" height="900" fetchpriority="high" alt="">
  <div class="wrap">
    <h1><img src="page/logo-en.webp" width="747" height="530" alt="The Devil I Carry"></h1>
    <p class="lead">Killing it won't end it. Someone has to take it in.</p>
    <p class="how">A 3D action RPG that plays right in your browser, on phone and PC. Free, with nothing to install and no account.</p>
    <a class="play" href="./?lang=en">Play now</a>
  </div>
</header>

<main>
<section>
  <div class="wrap">
    <h2>They get up again by morning</h2>
    <p>Last autumn the ground opened under the camp. Cut a demon down and it's walking again the next morning. It only stops when a living person takes it into their own body.</p>
    <p>In winter Morvan, a giant of a man, went down to take in the lord at the bottom. He said he'd fix Sister Elise's door when he got back. He didn't get back. You're next. There's already one inside you, and it talks the whole way down.</p>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>Six heroes, six demons</h2>
    <p>When you choose a class, you choose the demon that comes with it. Every skill is that demon's power, and each class fights its own way.</p>
    <ul class="who">
${who}
    </ul>
  </div>
</section>

<section>
  <div class="wrap pair">
    <div>
      <h2>Beat a demon, keep its power</h2>
      <p>Defeat a boss and you absorb the demon inside it as a new skill. There are nine, and you carry two into battle. The ones you leave out still give a small bonus.</p>
      <p>Some pairs work better together. Pour out embalming fluid, stand a lamp in it, and the pool explodes. The same power also behaves a little differently for each class.</p>
    </div>
    <img src="page/absorb.webp" width="960" height="600" loading="lazy" alt="Absorbing the demon from a boss">
  </div>
</section>

<section>
  <div class="wrap">
    <h2>Three chapters, ten bosses</h2>
    <ol class="ch">
${ch}
    </ol>
  </div>
</section>

<section>
  <div class="wrap pair">
    <img src="page/tower.webp" width="960" height="600" loading="lazy" alt="Fighting in the Endless Tower">
    <div>
      <h2>A tower with no top</h2>
      <p>Take your character up the Endless Tower. Choose a blessing every 5 floors. Every 10 floors there's a boss, and the place changes. Next time you can start again from any fifth floor you've cleared.</p>
      <p>Ranking goes by the highest floor, then by who cleared it faster. Only people who choose to post a record appear online.</p>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>Controls</h2>
    <div class="keys">
      <img src="page/play.webp" width="780" height="1688" loading="lazy" alt="A fight on a phone. Joystick at the bottom left, attack and skill buttons at the bottom right. The text on screen is Korean">
      <div>
        <h3>Phone</h3>
        <dl>
          <dt>Joystick</dt><dd>Move. Put it on the left or the right</dd>
          <dt>Tap a skill</dt><dd>It aims for you</dd>
          <dt>Hold and drag</dt><dd>Aim it yourself. Let go over the cancel mark and it won't fire</dd>
        </dl>
        <h3>PC</h3>
        <dl>
          <dt>WASD</dt><dd>Move</dd>
          <dt>Mouse</dt><dd>Aim, left button to attack</dd>
          <dt>1 2 3 4</dt><dd>Skills. Q E R F work too</dd>
          <dt>Z X</dt><dd>Absorbed powers</dd>
          <dt>Space</dt><dd>Dodge</dd>
          <dt>C</dt><dd>Potion</dd>
          <dt>G</dt><dd>Open, talk</dd>
        </dl>
      </div>
    </div>
  </div>
</section>

<section>
  <div class="wrap">
    <h2>Questions</h2>
    <div class="ask">
      <details><summary>Where is my game saved?</summary><p>It saves by itself inside the browser you're using. You can have up to six characters. If you clear this site's data in your browser, the characters go with it.</p></details>
      <details><summary>Can I move my characters to another device?</summary><p>On the title screen, open Characters, then Transfer, and press Copy code. On the new device, choose Import characters on the title screen and paste the code. Anyone with the code can change your ranking record, so don't give it away.</p></details>
      <details><summary>It stutters.</summary><p>Graphics quality adjusts to your device by itself. If it still stutters, set Graphics to Low in the settings.</p></details>
      <details><summary>It says my device can't show 3D.</summary><p>Your browser needs WebGL 2. If the page opened inside another app, open it again in Chrome or Safari.</p></details>
      <details><summary>Can I choose the difficulty?</summary><p>Not directly. You start on Normal. Finish chapter 3 and you move on to Nightmare, then Hell, starting again from chapter 1 each time. You can't go back to an earlier difficulty.</p></details>
      <details><summary>How do I delete my online records?</summary><p>On the title screen open Endless Tower, then Ranks, then Online, and press Delete my online records twice at the bottom. Your nickname and records are erased from the server right away. If you've already deleted all your characters, use the button in the <a href="privacy-en.html#erase">privacy policy</a>.</p></details>
    </div>
  </div>
</section>

<section class="last">
  <div class="wrap">
    <p>The graveyard is past the north gate.</p>
    <a class="play" href="./?lang=en">Play now</a>
  </div>
</section>
</main>

` + foot('about'));
  fs.writeFileSync(R + '/privacy-en.html', head('Privacy policy | The Devil I Carry', 'What the browser game The Devil I Carry stores, where it stores it, and how to delete it.', 'privacy-en.html') + `<body>
<main class="doc">
  <a class="home" href="about-en.html">The Devil I Carry</a>
  <h1>Privacy policy</h1>
  <p class="date">In effect from December 26, 2026</p>
  <div class="sum">
    <ul>
      <li>There is no sign-up. We don't ask for your name, phone number or email.</li>
      <li>Your characters and settings are stored only in your own browser.</li>
      <li>Your nickname and tower records go to a server only if you choose to post them. You can delete them at any time.</li>
    </ul>
  </div>

  <h2>1. What stays on your device</h2>
  <p>This is kept in your browser's storage (local storage) so the game can carry on where you left off.</p>
  <ul>
    <li>Characters, gear, progress and tower records</li>
    <li>Settings such as sound, graphics, button size and language, and the graphics level that suits your device</li>
    <li>Your nickname, and a tag that lets the online ranking recognize your records (a random number and a secret, whether you are posting, and the last record posted)</li>
  </ul>
  <p>Clearing this site's data in your browser erases all of it. Records you posted online stay on the server, so <a href="#erase">delete those first</a>. The code from Move your save contains your characters, nickname and tag. Anyone who has it can change or delete your ranking records, so don't give it to anyone.</p>

  <h2>2. What goes to the server when you post to the online ranking</h2>
  <p>Nothing is sent until you open Endless Tower on the title screen, then Ranks, then Online, and press Post record. Your best record for each class is posted. After that it updates by itself when you beat a record or change your nickname, and carries on from any device you move your save to.</p>
  <div class="tbl"><table>
    <tr><th scope="col">Information</th><th scope="col">What it's for</th><th scope="col">Who sees it</th></tr>
    <tr><td>Nickname</td><td>Shown in the ranking</td><td>Everyone</td></tr>
    <tr><td>Class, level, floor, clear time</td><td>Working out and showing the ranking</td><td>Everyone</td></tr>
    <tr><td>Random number and secret</td><td>Finding your records and making sure only you can change or delete them. The secret is stored in a form that can't be turned back</td><td>Not public</td></tr>
    <tr><td>When you first posted, last posted, and when a record changed</td><td>Looking after the records</td><td>Not public</td></tr>
  </table></div>
  <p>Please don't use your real name, contact details or anything else that identifies you as a nickname.</p>

  <h2 id="erase">3. How long it's kept, and how to delete it</h2>
  <p>Ranking records are kept until you delete them or the ranking service ends. Deleting a character in the game does not delete its online record.</p>
  <p>To delete them, open Endless Tower, then Ranks, then Online, and press Delete my online records twice at the bottom. Or press the button below in the browser you posted from. Everything in section 2 is erased from the server right away.</p>
  <p class="erase"><button type="button" id="del" disabled>Delete my online records</button> <span id="say" role="status"></span></p>
  <p>If you've lost the device or cleared your browser data and can't delete them yourself, use the contact below. Tell us the nickname, class and floor, and we'll find the matching record and delete it.</p>

  <h2>4. Outside services the game uses</h2>
  <p>When you open the game or these pages, your browser connects to GitHub and Google servers. If you use the online ranking, it also connects to Supabase. Those companies then receive what any connection needs, such as your IP address and browser type. GitHub's and Google's servers may be in other countries. We don't use this to track visitors.</p>
  <div class="tbl"><table>
    <tr><th scope="col">Service</th><th scope="col">What it does</th><th scope="col">Its policy</th></tr>
    <tr><td>GitHub Pages</td><td>Sends the game files. Records visitors' IP addresses for security</td><td><a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub privacy statement</a></td></tr>
    <tr><td>Google Fonts</td><td>Sends the fonts</td><td><a href="https://developers.google.com/fonts/faq/privacy">Google Fonts and privacy</a></td></tr>
    <tr><td>Supabase</td><td>Stores the online ranking, in Seoul. Contacted only when you open the online ranking, or post or delete records or a nickname</td><td><a href="https://supabase.com/privacy">Supabase privacy policy</a></td></tr>
  </table></div>
  <p>We don't sell or pass on information to any other company, unless the law requires it.</p>

  <h2>5. Cookies and ads</h2>
  <p>Right now the game uses no cookies and shows no ads.</p>
  <p>We may add Google AdSense ads later. When we do, we'll post this policy again with a new date, and the following applies from then on.</p>
  <ul>
    <li>Google and other outside ad companies may use cookies to show ads based on your visits to this and other sites.</li>
    <li>You can turn off personalized ads in <a href="https://adssettings.google.com">Google Ads Settings</a>, and those of other ad companies at <a href="https://www.aboutads.info">aboutads.info</a>.</li>
    <li><a href="https://policies.google.com/technologies/partner-sites">Google explains</a> how it uses this information.</li>
  </ul>

  <h2>6. Children</h2>
  <p>We don't ask for your age, and we don't knowingly collect personal information from children under 14. A parent or guardian who wants a child's ranking record removed can delete it as described in section 3 or contact us.</p>

  <h2>7. Your rights</h2>
  <p>You can ask to see your information, have it corrected or deleted, or ask us to stop using it. You can change your nickname and delete records in the game itself. For anything else, contact us.</p>

  <h2>8. Who runs this, and contact</h2>
  <p>Run by <a href="https://github.com/kkm8793-spec">kkm8793-spec</a> (GitHub account)</p>
  <p>Contact: <a href="${ISSUES}">GitHub issues</a>. Anyone can read what's posted there, so please don't include personal details.</p>

  <h2>9. Changes</h2>
  <p>If this policy changes, the new version will be posted here with a new date.</p>
</main>
<script type="module">
// 캐릭터를 모두 지워 게임 안에서 갈 수 없을 때도 여기서 지울 수 있다
import { forget, whoami } from './js/rank.js';
const b = document.getElementById('del'), say = document.getElementById('say'); let sure = 0;
if (whoami().on) { b.disabled = false; say.textContent = 'Nickname posted from this browser: ' + whoami().nick; } else say.textContent = 'Nothing has been posted from this browser.';
b.addEventListener('click', async () => {
  if (!sure) { sure = performance.now(); b.textContent = 'Sure? Press again to delete'; return; } if (performance.now() - sure < 500) return;
  b.disabled = true; say.textContent = 'Deleting.';
  try { await forget(); b.textContent = 'Deleted'; say.textContent = 'Your nickname and records are gone from the server.'; } catch { sure = 0; b.disabled = false; b.textContent = 'Delete my online records'; say.textContent = 'Couldn\\'t delete them. Check your internet and try again.'; }
});
</script>

` + foot('privacy'));
}
