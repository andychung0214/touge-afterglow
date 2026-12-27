/**
 * 多指操作只在比賽中交給遊戲。瀏覽器強制放大時，同步縮放整個場景與按鈕，
 * 保留原本的邏輯尺寸，避免觸控座標偏移或反覆重建 WebGL 繪圖緩衝區。
 */
export function fitRaceViewport(root: HTMLElement): () => void {
  const viewport = window.visualViewport;
  const prevent = (e: Event) => {
    if (e.cancelable) e.preventDefault();
  };
  const multiTouch = (e: TouchEvent) => {
    if (e.touches.length > 1) prevent(e);
  };
  let frame = 0;
  const clear = () => {
    for (const key of ['width', 'height', 'transform']) root.style.removeProperty(key);
  };
  const fit = () => {
    frame = 0;
    if (!viewport || !viewport.width || !viewport.height || !viewport.scale) return;
    const { width, height, scale, offsetLeft, offsetTop } = viewport;
    if (scale === 1 && !offsetLeft && !offsetTop) {
      clear();
      return;
    }
    root.style.width = Math.round(width * scale) + 'px';
    root.style.height = Math.round(height * scale) + 'px';
    root.style.transform =
      'translate3d(' + offsetLeft + 'px,' + offsetTop + 'px,0) scale(' + 1 / scale + ')';
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(fit);
  };
  // WebKit 也可能在多點觸控時派送獨立的手勢事件。
  for (const event of ['gesturestart', 'gesturechange']) {
    root.addEventListener(event, prevent, { passive: false });
  }
  root.addEventListener('touchmove', multiTouch, { passive: false });
  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  fit();
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pageshow', schedule);
    window.removeEventListener('resize', schedule);
    viewport?.removeEventListener('resize', schedule);
    viewport?.removeEventListener('scroll', schedule);
    root.removeEventListener('gesturestart', prevent);
    root.removeEventListener('gesturechange', prevent);
    root.removeEventListener('touchmove', multiTouch);
    clear();
  };
}
