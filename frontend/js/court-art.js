// Hình vẽ sân nhìn từ trên xuống, đúng tỉ lệ vạch của từng môn.
// Vạch được vẽ 2 lớp (trắng và vàng chồng lên) để khi rê chuột chỉ cần đổi opacity.
const COURT_LINES = {
  football: `<rect x="22" y="22" width="276" height="196"/><path d="M160 22V218"/><circle cx="160" cy="120" r="32"/>
    <path d="M22 62H66V178H22M298 62H254V178H298M22 92H38V148H22M298 92H282V148H298"/><path d="M66 104a22 22 0 0 1 0 32M254 104a22 22 0 0 0 0 32"/>`,
  badminton: `<rect x="20" y="56" width="280" height="128"/><path d="M20 66H300M20 174H300M36 56V184M284 56V184M119 56V184M201 56V184M20 120H119M201 120H300"/>
    <path d="M160 48V192" stroke-dasharray="4 3"/>`,
  tennis: `<rect x="20" y="55" width="280" height="130"/><path d="M20 71H300M20 169H300M85 71V169M235 71V169M85 120H235M20 120H27M293 120H300"/>
    <path d="M160 46V194" stroke-dasharray="4 3"/>`,
};

function courtArt(type) {
  const kind = type in COURT_LINES ? type : 'football';
  const lines = COURT_LINES[kind];
  const stripes = kind === 'football'
    ? Array.from({ length: 5 }, (_, i) => `<rect class="art-stripe" x="${i * 64}" width="32" height="240"/>`).join('')
    : '<rect class="art-inner" x="20" y="55" width="280" height="130"/>';
  return `<svg class="court-art art-${kind}" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect class="art-ground" width="320" height="240"/>${stripes}
    <g class="art-lines">${lines}</g><g class="art-lines art-lines-hot">${lines}</g></svg>`;
}
