import { View } from 'react-native'

// 自绘均衡器波形图标：五根高低错落的竖条，一眼可辨为音效/均衡器
const BARS = [0.45, 0.95, 0.6, 0.85, 0.5]

export interface EqIconProps {
  size?: number
  color: string
}

const EqIcon = ({ size = 20, color }: EqIconProps) => {
  const barW = size * 0.15
  const gap = size * 0.16
  const barH = size * 0.72
  const totalW = barW * BARS.length + gap * (BARS.length - 1)

  return (
    <View style={{ width: totalW, height: size, flexDirection: 'row', alignItems: 'center' }}>
      {BARS.map((ratio, i) => (
        <View
          key={i}
          style={{
            width: barW,
            height: barH * ratio,
            marginLeft: i === 0 ? 0 : gap,
            borderRadius: barW / 2,
            backgroundColor: color,
          }}
        />
      ))}
    </View>
  )
}

export default EqIcon
