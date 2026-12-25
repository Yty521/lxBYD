import { TouchableOpacity } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { scaleSizeW } from '@/utils/pixelRatio'
import { HEADER_HEIGHT } from '@/config/constant'
import EqIcon from '../EqIcon'

const BTN_WIDTH = scaleSizeW(HEADER_HEIGHT)

export default ({ onPress }: { onPress: () => void }) => {
  const theme = useTheme()
  return (
    <TouchableOpacity
      style={{ width: BTN_WIDTH, height: BTN_WIDTH, justifyContent: 'center', alignItems: 'center' }}
      activeOpacity={0.5}
      onPress={onPress}
    >
      <EqIcon size={20} color={theme['c-550']} />
    </TouchableOpacity>
  )
}
