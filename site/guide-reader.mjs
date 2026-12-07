function pdfAsset(path) {
  return new URL('./pdfjs/' + path, import.meta.url).href;
}

let viewerStyles;

function loadViewerStyles() {
  viewerStyles ??= new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = pdfAsset('pdf_viewer.css');
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', () => {
      link.remove();
      viewerStyles = undefined;
      reject(new Error('PDF viewer styles are unavailable'));
    }, { once: true });
    document.head.append(link);
  });
  return viewerStyles;
}

function control(text, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.setAttribute('aria-label', label);
  return button;
}

function setUnavailable(button, unavailable) {
  button.setAttribute('aria-disabled', String(unavailable));
}

export async function mountGuideReader(element, { loadDocument, signal, openingPage }) {
  if (signal.aborted) return;
  const status = document.createElement('p');
  status.className = 'guide-reader-status note';
  status.setAttribute('role', 'status');
  status.textContent = 'Загружаем путеводитель…';
  element.replaceChildren(status);
  element.setAttribute('aria-busy', 'true');

  let loadingTask;
  let pageView;
  let observer;
  signal.addEventListener('abort', () => {
    observer?.disconnect();
    pageView?.destroy();
    loadingTask?.destroy().catch(() => {});
  }, { once: true });

  function showFailure() {
    if (signal.aborted) return;
    element.removeAttribute('aria-busy');
    status.classList.remove('sr-only');
    element.prepend(status);
    status.textContent = 'Путеводитель не открылся. Попробуйте скачать PDF.';
  }

  try {
    const [pdfjs, blob] = await Promise.all([
      import('./pdfjs/pdf.mjs'),
      Promise.resolve().then(loadDocument),
      loadViewerStyles()
    ]);
    if (signal.aborted) return;
    const { EventBus, LinkTarget, PDFLinkService, PDFPageView } = await import('./pdfjs/pdf_viewer.mjs');
    const data = new Uint8Array(await blob.arrayBuffer());
    if (signal.aborted) return;

    pdfjs.GlobalWorkerOptions.workerSrc = pdfAsset('pdf.worker.mjs');
    loadingTask = pdfjs.getDocument({
      data,
      cMapUrl: pdfAsset('cmaps/'),
      standardFontDataUrl: pdfAsset('standard_fonts/'),
      wasmUrl: pdfAsset('wasm/'),
      iccUrl: pdfAsset('iccs/'),
      isEvalSupported: false,
      enableXfa: false
    });
    const pdf = await loadingTask.promise;
    if (signal.aborted) return;

    const toolbar = document.createElement('div');
    toolbar.className = 'guide-reader-toolbar';
    const pages = document.createElement('div');
    pages.className = 'guide-reader-controls';
    pages.setAttribute('role', 'group');
    pages.setAttribute('aria-label', 'Страницы PDF');
    const previous = control('←', 'Предыдущая страница');
    const next = control('→', 'Следующая страница');
    const pageSelect = document.createElement('select');
    pageSelect.setAttribute('aria-label', 'Перейти к странице PDF');
    for (let number = 1; number <= pdf.numPages; number++) {
      pageSelect.add(new Option(number + ' из ' + pdf.numPages, String(number)));
    }
    status.classList.add('sr-only');
    pages.append(previous, pageSelect, next);

    const scale = document.createElement('div');
    scale.className = 'guide-reader-controls';
    scale.setAttribute('role', 'group');
    scale.setAttribute('aria-label', 'Масштаб PDF');
    const smaller = control('−', 'Уменьшить страницу');
    const larger = control('+', 'Увеличить страницу');
    const zoomLabel = document.createElement('span');
    zoomLabel.className = 'note';
    scale.append(smaller, zoomLabel, larger);
    toolbar.append(pages, scale);

    const frame = document.createElement('div');
    frame.className = 'guide-reader-frame';
    frame.setAttribute('role', 'region');
    frame.setAttribute('aria-label', 'Просмотр страницы');
    const sheet = document.createElement('div');
    sheet.className = 'pdfViewer';
    frame.append(sheet);
    element.replaceChildren(toolbar, frame, status);

    const eventBus = new EventBus();
    const linkService = new PDFLinkService({
      eventBus,
      externalLinkTarget: LinkTarget.BLANK,
      externalLinkRel: 'noopener noreferrer',
      ignoreDestinationZoom: true
    });
    let pageNumber = Number.isInteger(openingPage) && openingPage > 0 && openingPage <= pdf.numPages ? openingPage : 1;
    let zoom = 1;
    let frameWidth;
    let renderRequest = 0;
    linkService.setDocument(pdf);
    linkService.setViewer({
      get currentPageNumber() { return pageNumber; },
      set currentPageNumber(value) { moveTo(value); },
      scrollPageIntoView({ pageNumber: number }) { moveTo(number); },
      nextPage() { moveTo(pageNumber + 1); },
      previousPage() { moveTo(pageNumber - 1); }
    });

    function updateControls() {
      setUnavailable(previous, pageNumber === 1);
      setUnavailable(next, pageNumber === pdf.numPages);
      pageSelect.value = String(pageNumber);
      setUnavailable(smaller, zoom === 1);
      setUnavailable(larger, zoom === 3);
      zoomLabel.textContent = Math.round(zoom * 100) + '%';
      frame.tabIndex = zoom > 1 ? 0 : -1;
    }

    async function renderPage({ scrollToPage = false } = {}) {
      const currentRequest = ++renderRequest;
      const number = pageNumber;
      const width = Math.max(1, frame.clientWidth);
      frameWidth = width;
      updateControls();
      frame.setAttribute('aria-busy', 'true');
      try {
        const pdfPage = await pdf.getPage(number);
        if (signal.aborted || currentRequest !== renderRequest) return;
        const cssScale = width * zoom / pdfPage.getViewport({ scale: 1 }).width;
        pageView?.destroy();
        sheet.replaceChildren();
        pageView = new PDFPageView({
          id: number,
          container: sheet,
          eventBus,
          scale: cssScale / (96 / 72),
          defaultViewport: pdfPage.getViewport({ scale: cssScale }),
          annotationMode: pdfjs.AnnotationMode.ENABLE,
          enableAutoLinking: false,
          enableDetailCanvas: false,
          imageResourcesPath: pdfAsset('images/'),
          maxCanvasPixels: 8 * 1024 * 1024,
          maxCanvasDim: 4096,
          layerProperties: {
            annotationStorage: pdf.annotationStorage,
            enableScripting: false,
            linkService
          },
          abortSignal: signal
        });
        pageView.setPdfPage(pdfPage);
        await pageView.draw();
        if (signal.aborted || currentRequest !== renderRequest) return;
        status.classList.add('sr-only');
        status.textContent = 'Страница ' + number + ' из ' + pdf.numPages;
        if (scrollToPage) frame.scrollIntoView({ block: 'start' });
      } catch {
        if (currentRequest === renderRequest) showFailure();
      } finally {
        if (!signal.aborted && currentRequest === renderRequest) {
          frame.removeAttribute('aria-busy');
          element.removeAttribute('aria-busy');
        }
      }
    }

    function moveTo(number) {
      if (!Number.isInteger(number) || number < 1 || number > pdf.numPages || pageNumber === number) return;
      pageNumber = number;
      frame.scrollLeft = 0;
      renderPage({ scrollToPage: true });
    }

    function changeZoom(step) {
      const value = Math.max(1, Math.min(3, zoom + step));
      if (value === zoom) return;
      zoom = value;
      frame.scrollLeft = 0;
      renderPage();
    }

    previous.addEventListener('click', () => moveTo(pageNumber - 1), { signal });
    next.addEventListener('click', () => moveTo(pageNumber + 1), { signal });
    pageSelect.addEventListener('change', () => moveTo(Number(pageSelect.value)), { signal });
    smaller.addEventListener('click', () => changeZoom(-0.25), { signal });
    larger.addEventListener('click', () => changeZoom(0.25), { signal });
    observer = new ResizeObserver(() => {
      element.style.setProperty('--guide-toolbar-height', toolbar.offsetHeight + 'px');
      if (frame.clientWidth && frame.clientWidth !== frameWidth) renderPage();
    });
    observer.observe(frame);
    observer.observe(toolbar);
    await renderPage();
  } catch {
    showFailure();
  }
}
