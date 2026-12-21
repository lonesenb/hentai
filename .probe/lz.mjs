const keyStrBase64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
const baseReverseDic = {};
function getBaseValue(alphabet, character) {
  if (!baseReverseDic[alphabet]) {
    baseReverseDic[alphabet] = {};
    for (let i = 0; i < alphabet.length; i++) baseReverseDic[alphabet][alphabet.charAt(i)] = i;
  }
  return baseReverseDic[alphabet][character];
}
export function decompressFromBase64(input) {
  if (input == null) return '';
  if (input === '') return null;
  return _decompress(input.length, 32, (index) => getBaseValue(keyStrBase64, input.charAt(index)));
}
function _decompress(length, resetValue, getNextValue) {
  const dictionary = [];
  let enlargeIn = 4, dictSize = 4, numBits = 3, entry = '', result = [], i, w, bits, resb, maxpower, power, c;
  const data = {val: getNextValue(0), position: resetValue, index: 1};
  for (i = 0; i < 3; i += 1) dictionary[i] = i;
  bits = 0; maxpower = 4; power = 1;
  while (power !== maxpower) {
    resb = data.val & data.position;
    data.position >>= 1;
    if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
    bits |= (resb > 0 ? 1 : 0) * power;
    power <<= 1;
  }
  switch (bits) {
    case 0:
      bits = 0; maxpower = 256; power = 1;
      while (power !== maxpower) { resb = data.val & data.position; data.position >>= 1;
        if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
        bits |= (resb > 0 ? 1 : 0) * power; power <<= 1; }
      c = String.fromCharCode(bits); break;
    case 1:
      bits = 0; maxpower = 65536; power = 1;
      while (power !== maxpower) { resb = data.val & data.position; data.position >>= 1;
        if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
        bits |= (resb > 0 ? 1 : 0) * power; power <<= 1; }
      c = String.fromCharCode(bits); break;
    case 2: return '';
  }
  dictionary[3] = c; w = c; result.push(c);
  while (true) {
    if (data.index > length) return '';
    bits = 0; maxpower = Math.pow(2, numBits); power = 1;
    while (power !== maxpower) { resb = data.val & data.position; data.position >>= 1;
      if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
      bits |= (resb > 0 ? 1 : 0) * power; power <<= 1; }
    switch (c = bits) {
      case 0:
        bits = 0; maxpower = 256; power = 1;
        while (power !== maxpower) { resb = data.val & data.position; data.position >>= 1;
          if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
          bits |= (resb > 0 ? 1 : 0) * power; power <<= 1; }
        dictionary[dictSize++] = String.fromCharCode(bits); c = dictSize - 1; enlargeIn--; break;
      case 1:
        bits = 0; maxpower = 65536; power = 1;
        while (power !== maxpower) { resb = data.val & data.position; data.position >>= 1;
          if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
          bits |= (resb > 0 ? 1 : 0) * power; power <<= 1; }
        dictionary[dictSize++] = String.fromCharCode(bits); c = dictSize - 1; enlargeIn--; break;
      case 2: return result.join('');
    }
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
    let ent;
    if (dictionary[c] !== undefined) ent = dictionary[c]; else { if (c === dictSize) ent = w + w.charAt(0); else return null; }
    result.push(ent);
    dictionary[dictSize++] = w + ent.charAt(0);
    enlargeIn--; w = ent;
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
  }
}
