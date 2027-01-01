// 사진·영상 파일 다루기: 사진 줄이기, 데모용 저장(IndexedDB)
export const MAX_VIDEO = 50 * 1024 * 1024;   // Supabase 무료 요금제의 파일당 한도와 같음

/** 사진은 긴 쪽 1600px로 줄이고(촬영 위치 정보도 함께 사라짐), 영상은 그대로 둠 */
export async function prepareFile(file, max = 1600) {
  if (file.type.startsWith('video/')) {
    if (file.size > MAX_VIDEO) throw new Error(`'${file.name}' 영상이 너무 커요(${Math.round(file.size / 1048576)}MB). 50MB까지 올릴 수 있어요. 긴 영상은 유튜브에 올리고 링크를 넣어 주세요.`);
    return { type: 'video', blob: file, ext: (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error(`'${file.name}' 파일은 열 수 없어요. 사진(JPG, PNG)이나 영상만 올릴 수 있어요.`); }
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
    return { type: 'image', blob, ext: 'jpg' };
  } finally { URL.revokeObjectURL(url); }
}

/** 주보: 그림은 조금 크게(긴 쪽 2200px), PDF는 한 쪽씩 그림으로 바꿈. 파일 하나가 여러 쪽일 수 있어 목록으로 돌려줌 */
export async function prepareBulletin(file) {
  if (/\.(hwp|hwpx|docx?|pptx?)$/i.test(file.name)) throw new Error(`'${file.name}'은 바로 올릴 수 없어요. 한글에서 'PDF로 저장'한 뒤 그 파일을 올려 주세요.`);
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    if (file.type.startsWith('video/')) throw new Error('주보에는 사진이나 PDF만 올릴 수 있어요.');
    return [await prepareFile(file, 2200)];
  }
  const pdfjs = await import('./vendor/pdf.min.js');
  globalThis.pdfjsWorker ||= await import('./vendor/pdf.worker.min.js');
  let doc;
  try { doc = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise; }
  catch { throw new Error(`'${file.name}' PDF를 열 수 없어요. 암호가 걸려 있거나 깨진 파일인지 확인해 주세요.`); }
  if (doc.numPages > 20) throw new Error('주보는 20쪽까지 올릴 수 있어요.');
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i), v1 = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: 2200 / Math.max(v1.width, v1.height) });
    const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport, background: '#fff' }).promise;
    out.push({ type: 'image', blob: await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)), ext: 'jpg' }); c.width = 0;
  }
  await doc.destroy();
  return out;
}

let dbp;
const open = () => (dbp ||= new Promise((res, rej) => {
  const q = indexedDB.open('topaz-media', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('files');
  q.onsuccess = () => res(q.result); q.onerror = () => rej(new Error('이 브라우저에는 사진을 저장할 수 없어요.'));
}));
async function run(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(new Error('저장 공간이 부족해서 올리지 못했어요.')); });
}
export const putFile = (id, blob) => run('readwrite', s => s.put(blob, id));
export const getFile = id => run('readonly', s => s.get(id));
export const delFile = id => run('readwrite', s => s.delete(id));
export const clearFiles = () => run('readwrite', s => s.clear());
