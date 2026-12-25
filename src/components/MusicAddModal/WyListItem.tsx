import { View } from 'react-native'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { BorderWidths } from '@/theme'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import type { WyCloudPlaylist } from '@/store/wyAccount/state'

export default ({ playlist, onPress, width }: {
  playlist: WyCloudPlaylist
  onPress: (playlist: WyCloudPlaylist) => void
  width: number
}) => {
  const theme = useTheme()

  return (
    <View style={{ ...styles.listItem, width }}>
      <Button
        style={{ ...styles.button, backgroundColor: theme['c-button-background'], borderColor: theme['c-primary-light-400-alpha-300'] }}
        onPress={() => onPress(playlist)}
      >
        <Text numberOfLines={1} size={14} color={theme['c-button-font']}>{playlist.name}</Text>
      </Button>
    </View>
  )
}

const styles = createStyle({
  listItem: {
    paddingRight: 13,
  },
  button: {
    height: 36,
    paddingLeft: 10,
    paddingRight: 10,
    marginRight: 10,
    marginBottom: 10,
    borderRadius: 4,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: BorderWidths.normal1,
  },
})
