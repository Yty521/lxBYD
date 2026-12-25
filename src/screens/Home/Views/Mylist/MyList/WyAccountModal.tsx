import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { View, TextInput } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'

import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import Loading from '@/components/common/Loading'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { loginWithCookie } from '@/core/wyAccount'

export interface WyAccountModalType {
  show: () => void
}

const WyAccountModal = forwardRef<WyAccountModalType, {}>((props, ref) => {
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const closedRef = useRef(true)

  const [cookieText, setCookieText] = useState('')
  const [cookieLoading, setCookieLoading] = useState(false)
  const [cookieMessage, setCookieMessage] = useState('')

  const handlePaste = async() => {
    try {
      const text = await Clipboard.getString() as string
      if (text) setCookieText(String(text))
    } catch (err) {
      console.log('paste cookie failed', err)
    }
  }

  const handleCookieLogin = async() => {
    if (!cookieText.trim()) {
      setCookieMessage('请先粘贴 Cookie')
      return
    }
    setCookieLoading(true)
    setCookieMessage('')
    try {
      await loginWithCookie(cookieText)
      setCookieMessage('')
      dialogRef.current?.setVisible(false)
    } catch (err: any) {
      setCookieMessage(String(err?.message ?? '登录失败'))
    } finally {
      setCookieLoading(false)
    }
  }

  useImperativeHandle(ref, () => ({
    show() {
      closedRef.current = false
      dialogRef.current?.setVisible(true)
      setCookieMessage('')
    },
  }))

  const handleHide = () => {
    closedRef.current = true
  }

  return (
    <Dialog ref={dialogRef} title="网易云音乐登录" onHide={handleHide} bgHide>
      <View style={styles.main}>
        <Text size={12} color={theme['c-350']} style={styles.tip}>
          在浏览器登录 music.163.com 后，复制包含 MUSIC_U 的完整 Cookie 粘贴到下方。
        </Text>
        <TextInput
          style={styles.cookieInput}
          multiline
          numberOfLines={5}
          autoCapitalize="none"
          autoComplete="off"
          placeholder="MUSIC_U=...; __csrf=...; ..."
          placeholderTextColor={theme['c-primary-dark-100-alpha-600']}
          value={cookieText}
          onChangeText={setCookieText}
        />
        <View style={styles.btnRow}>
          <Button style={[styles.actionBtn, { backgroundColor: theme['c-button-background'] }]} onPress={handlePaste}>
            <Text color={theme['c-button-font']}>粘贴剪贴板</Text>
          </Button>
          <Button
            style={[styles.actionBtn, { backgroundColor: theme['c-button-background'] }]}
            onPress={handleCookieLogin}
            disabled={cookieLoading}
          >
            {cookieLoading
              ? <Loading color={theme['c-button-font']} />
              : <Text color={theme['c-button-font']}>登录</Text>}
          </Button>
        </View>
        {cookieMessage ? <Text size={12} color={theme['c-350']}>{cookieMessage}</Text> : null}
      </View>
    </Dialog>
  )
})

export default WyAccountModal

const styles = createStyle({
  main: {
    flexGrow: 0,
    alignItems: 'center',
    paddingTop: 15,
    paddingBottom: 25,
    paddingLeft: 15,
    paddingRight: 15,
  },
  tip: {
    textAlign: 'left',
    marginBottom: 8,
    lineHeight: 18,
  },
  cookieInput: {
    width: '100%',
    height: 110,
    padding: 8,
    fontSize: 12,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
    textAlignVertical: 'top',
  },
  btnRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  actionBtn: {
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 20,
    paddingRight: 20,
    marginHorizontal: 6,
    alignItems: 'center',
    borderRadius: 4,
  },
})
