import { useWindowSize } from '@/utils/hooks'
import { isHorizontalMode } from '../tools'


// 窄栏（如车机三七分屏的窄侧）宽度不足以容纳横版三栏，强制回退竖版布局
const MIN_HORIZONTAL_WIDTH = 650

export default () => {
  const windowSize = useWindowSize()

  return windowSize.width >= MIN_HORIZONTAL_WIDTH && isHorizontalMode(windowSize.width, windowSize.height)
}
