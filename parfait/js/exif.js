// 从照片文件里读出拍摄时间（JPEG 的 EXIF 信息），读不到就返回 null。
// 只读文件开头一小段，不依赖第三方库。返回 "YYYY-MM-DDTHH:mm"（照片里记录的本地时间）。

const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME_ORIGINAL = 0x9003; // 拍摄时间
const TAG_DATETIME_DIGITIZED = 0x9004;
const TAG_DATETIME = 0x0132; // 文件修改时间，最后才用

export async function photoTakenAt(file) {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer();
    const view = new DataView(buf);
    if (view.byteLength < 4 || view.getUint16(0) !== 0xFFD8) return null; // 不是 JPEG
    let off = 2;
    while (off + 4 <= view.byteLength) {
      if (view.getUint8(off) !== 0xFF) return null;
      const marker = view.getUint8(off + 1);
      const len = view.getUint16(off + 2);
      if (marker === 0xE1 && readAscii(view, off + 4, 6) === 'Exif\0\0') {
        return parseTiff(view, off + 10);
      }
      if (marker === 0xDA) return null; // 图像数据开始了，没找到 EXIF
      off += 2 + len;
    }
  } catch {
    // 读不了就当没有
  }
  return null;
}

function parseTiff(view, start) {
  const order = view.getUint16(start);
  const le = order === 0x4949; // "II" 小端
  if (!le && order !== 0x4D4D) return null;
  const u16 = (o) => view.getUint16(start + o, le);
  const u32 = (o) => view.getUint32(start + o, le);

  const readIfd = (ifdOff) => {
    const tags = {};
    if (ifdOff <= 0 || start + ifdOff + 2 > view.byteLength) return tags;
    const n = u16(ifdOff);
    for (let i = 0; i < n; i++) {
      const e = ifdOff + 2 + i * 12;
      if (start + e + 12 > view.byteLength) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const count = u32(e + 4);
      if (type === 2) {
        const valOff = count > 4 ? u32(e + 8) : e + 8;
        tags[tag] = readAscii(view, start + valOff, count).replace(/\0.*$/, '');
      } else if (type === 4) {
        tags[tag] = u32(e + 8);
      }
    }
    return tags;
  };

  const ifd0 = readIfd(u32(4));
  const exif = ifd0[TAG_EXIF_IFD] ? readIfd(ifd0[TAG_EXIF_IFD]) : {};
  return toLocal(exif[TAG_DATETIME_ORIGINAL]) || toLocal(exif[TAG_DATETIME_DIGITIZED]) || toLocal(ifd0[TAG_DATETIME]);
}

function readAscii(view, off, len) {
  let s = '';
  for (let i = 0; i < len && off + i < view.byteLength; i++) s += String.fromCharCode(view.getUint8(off + i));
  return s;
}

// "2026:11:15 19:02:33" → "2026-11-15T19:02"
function toLocal(s) {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(s || '');
  if (!m || m[1] === '0000') return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
}
