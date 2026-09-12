import { read, save, lines } from './storage.js';
import { Reader } from './tts.js';
const text = document.querySelector('#text'), rate = document.querySelector('#rate'), list = document.querySelector('#list'), status = document.querySelector('#status');
text.value = read('reader.text', '');
const savedRate = read('reader.rate', '1');
rate.value = ['0.8','1','1.2'].includes(savedRate) ? savedRate : '1';
const reader = new Reader((item, state) => {
  for (const button of list.children) { button.classList.toggle('playing', button === item && state === 'playing'); button.classList.toggle('loading', button === item && state === 'loading'); button.setAttribute('aria-pressed', String(button === item && state === 'playing')); }
  status.className = state === 'error' ? 'error' : '';
  status.textContent = state === 'error' ? '暂时无法朗读，请检查网络后再次点击。' : state === 'loading' ? '正在准备语音…' : '';
});
const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg>';
const preloadStatus = document.createElement('p');
preloadStatus.id = 'preload-status';
preloadStatus.setAttribute('role', 'status');
status.before(preloadStatus);
function prepareAudio() {
  reader.stop();
  void reader.preload(lines(text.value), Number(rate.value), ({ready, failed, total}) => {
    preloadStatus.textContent = !total ? '' : ready + failed < total
      ? `正在加载音频 ${ready}/${total}${failed ? `，${failed} 项暂未成功` : ''}…`
      : failed ? `已加载 ${ready}/${total}，${failed} 项加载失败，点击该项可重试。${window.lastSpeechError ? `（${window.lastSpeechError}）` : ""}`
      : `音频已全部就绪（${total} 项）`;
  });
}
function render() {
  reader.cancelPreload();
  reader.stop();
  const reading = location.pathname === '/read';
  document.querySelector('#editor').hidden = reading;
  document.querySelector('#reading').hidden = !reading;
  document.body.classList.toggle('reading-page', reading);
  document.title = reading ? '朗读列表 · 英语朗读' : '英语朗读';
  list.replaceChildren();
  if (!reading) return;
  lines(text.value).forEach((line, index) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'item'; button.lang = 'en-GB'; button.setAttribute('aria-label', line); button.setAttribute('aria-pressed','false');
    const number = document.createElement('span'); number.className = 'number'; number.textContent = index + 1; number.setAttribute('aria-hidden','true');
    const content = document.createElement('span'); content.className = 'content'; content.textContent = line;
    const speaker = document.createElement('span'); speaker.className = 'speaker'; speaker.innerHTML = icon;
    button.append(number, content, speaker); button.addEventListener('click', () => reader.play(line, Number(rate.value), button)); list.append(button);
  });
  if (!list.children.length) status.textContent = '暂无内容，请返回编辑。';
  prepareAudio();
}
function navigate(path) { history.pushState(null, '', path); render(); window.scrollTo(0,0); }
text.addEventListener('input', () => { document.querySelector('#input-status').textContent = save('reader.text', text.value) ? '' : '浏览器未允许本地保存。'; });
rate.addEventListener('change', () => { save('reader.rate', rate.value); prepareAudio(); });
document.querySelector('#generate').addEventListener('click', () => { if (!lines(text.value).length) { document.querySelector('#input-status').textContent = '请先输入英语内容。'; return; } navigate('/read'); });
document.querySelector('#back').addEventListener('click', event => { event.preventDefault(); navigate('/'); });
window.addEventListener('popstate', render);
window.addEventListener('pagehide', () => reader.clear());
render();


document.querySelector('#clear-text').addEventListener('click', () => {
  reader.clear();
  text.value = '';
  list.replaceChildren();
  preloadStatus.textContent = '';
  document.querySelector('#input-status').textContent = save('reader.text', '') ? '' : '内容已清空，但浏览器未允许更新本地保存。';
  text.focus();
});

