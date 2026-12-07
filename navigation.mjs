export const cabinetNavigation = [
  ['/account/', 'Главная'],
  ['/account/guides/', 'Гиды'],
  ['/account/benefits/', 'Привилегии'],
  ['/account/news/', 'A–News'],
  ['/account/calendar/', 'Афиша']
];

const externalLinkMark = `<svg class="external-link-mark" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
  <path d="M2.5 9.5 9.5 2.5m-5 0h5v5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const cabinetFooter = `<footer class="footer wrap">
  <a href="https://anton-gorokhovatsky.github.io/a-house/">
    <span>Сайт <span class="external-link-ending">A–House${externalLinkMark}</span></span>
  </a>
</footer>`;
