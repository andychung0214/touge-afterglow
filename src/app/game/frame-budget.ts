/**
 * 以連續兩秒的畫面間隔判斷負載。降級後需要更長的穩定期才恢復，
 * 避免短暫停頓或單一複雜彎道造成畫布反覆重設。
 */
export class FrameBudget {
  private elapsed = 0;
  private frames = 0;
  private slow = 0;
  private steady = 0;
  private level = 0;
  private readonly scales = [1, 0.85, 0.7, 0.56];

  get scale() {
    return this.scales[this.level];
  }

  sample(dt: number) {
    // 忽略載入首幀、切換分頁和暫停恢復後的大幅跳時。
    if (dt <= 0 || dt >= 0.25) return;
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 1) return;
    const fps = this.frames / this.elapsed;
    this.elapsed = this.frames = 0;
    this.slow = fps < 42 ? this.slow + 1 : 0;
    this.steady = fps > 56 ? this.steady + 1 : 0;
    if (this.slow >= 2 && this.level < this.scales.length - 1) {
      this.level++;
      this.slow = 0;
    } else if (this.steady >= 8 && this.level > 0) {
      this.level--;
      this.steady = 0;
    }
  }
}
