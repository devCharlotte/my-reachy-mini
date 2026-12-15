async function extract(bytes, wanted) {
  const view = new DataView(bytes);
  const u16 = i => view.getUint16(i, true), u32 = i => view.getUint32(i, true);
  let end = bytes.byteLength-22;
  while (end >= 0 && u32(end) !== 0x06054b50) end--;
  if (end < 0 || u16(end + 10) > 500) throw Error();
  const decoder = new TextDecoder();
  let idx = u32(end + 16);
  for (let n = 0; n < u16(end + 10); n++) {
    if (u32(idx) !== 0x02014b50) throw Error();
    const name = decoder.decode(bytes.slice(idx + 46, idx + 46 + u16(idx + 28)));
    if (name === wanted) {
      const start = u32(idx + 42);
      const pos = start + 30 + u16(start + 26) + u16(start + 28);
      const data = bytes.slice(pos, pos + u32(idx + 20));
      let stream = new Blob([data]).stream();
      if (u16(idx + 10) === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
      else if (u16(idx + 10) !== 0) throw Error();
      const reader = stream.getReader();
      let xml = '', total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((total += value.length) > 3000000) { await reader.cancel(); throw Error(); }
        xml += decoder.decode(value, { stream: true });
      }
      if (/<!DOCTYPE/i.test(xml)) throw Error();
      const doc = new DOMParser().parseFromString(xml + decoder.decode(), 'application/xml');
      if (doc.querySelector('parsererror')) throw Error();
      return doc;
    }
    idx += 46 + u16(idx + 28) + u16(idx + 30) + u16(idx + 32);
  }
}

export async function excel(bytes) {
  try {
    const strings = await extract(bytes, 'xl/sharedStrings.xml');
    const table = Array.from(strings?.querySelectorAll('si') ?? [], el => el.textContent.trim());
    const sheet = await extract(bytes, 'xl/worksheets/sheet1.xml');
    return Array.from(sheet.querySelectorAll('row'), row => {
      const fields = [];
      for (const c of row.querySelectorAll('c')) {
        if (!/^[AB]\d+$/.test(c.getAttribute('r'))) continue;
        if (c.querySelector('f')) throw Error();
        const col = c.getAttribute('r')[0] === 'A' ? 0 : 1;
        const v = c.textContent.trim(), type = c.getAttribute('t');
        fields[col] = type === 's' ? table[Number(v)] :
          (v && (!type || type === 'n')) ? Number(v) : v;
      }
      return fields;
    });
  } catch {
    throw Error('일반 Excel 첫 시트의 A·B열에 값만 넣거나 UTF-8 CSV로 저장해 주세요.');
  }
}
