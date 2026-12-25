import { View } from 'react-native'
import Aside from '../Horizontal/Aside'
import Header from '../Horizontal/Header'
import Main from '../Horizontal/Main'
import PlayerBar from '@/components/player/PlayerBar'
import StatusBar from '@/components/common/StatusBar'
import { createStyle } from '@/utils/tools'

const styles = createStyle({
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  content: {
    flex: 1,
    overflow: 'hidden',
  },
})

// 竖屏（含车机窄分屏）与横屏保持同一套布局：左侧菜单栏常驻，内容区直切各视图
export default () => {
  return (
    <>
      <StatusBar />
      <View style={styles.container}>
        <Aside />
        <View style={styles.content}>
          <Header />
          <Main />
          <PlayerBar isHome />
        </View>
      </View>
    </>
  )
}
