/* The same cipher as mini_git.c, with the same names.
   A snapshot is: canary (22 bytes) + the file, every byte shifted. */

const canary = "SAFEGIT_OK:SAFEGIT_OK:"; /* 22 characters, used to check the password */

/* how far byte number i is moved */
function getShift(password, i) {
  const len = password.length;
  return (password.charCodeAt(i % len) + i) % 256;
}

/* SNAP: write the canary and then the file, both encrypted */
function encrypt(file, password) {
  const dst = new Uint8Array(22 + file.length);
  for (let i = 0; i < dst.length; i++) {
    const c = i < 22 ? canary.charCodeAt(i) : file[i - 22];
    dst[i] = (c + getShift(password, i)) % 256;
  }
  return dst;
}

/* undo the shift on every byte, canary included */
function decrypt(snapshot, password) {
  const dst = new Uint8Array(snapshot.length);
  for (let i = 0; i < snapshot.length; i++)
    dst[i] = (snapshot[i] - getShift(password, i) + 256) % 256;
  return dst;
}

/* check the password using the first 22 bytes */
function passwordOk(snapshot, password) {
  if (password.length < 1 || password.length > 11 || snapshot.length < 22) return false;
  for (let i = 0; i < 22; i++)
    if ((snapshot[i] - getShift(password, i) + 256) % 256 !== canary.charCodeAt(i)) return false;
  return true;
}

/* STATUS: compare byte by byte */
function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++)
    if (a[i] !== b[i]) return false;
  return true;
}
