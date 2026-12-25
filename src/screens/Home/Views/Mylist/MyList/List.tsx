import { memo, useEffect, useRef, useState } from 'react'
import { View, TouchableOpacity, FlatList, type NativeScrollEvent, type NativeSyntheticEvent, type FlatListProps } from 'react-native'

import { Icon } from '@/components/common/Icon'

import { useTheme } from '@/store/theme/hook'
import { useActiveListId, useListFetching, useMyList } from '@/store/list/hook'
import { useWyAccount } from '@/store/wyAccount/hook'
import { createStyle } from '@/utils/tools'
import { LIST_SCROLL_POSITION_KEY } from '@/config/constant'
import { getListPosition, saveListPosition } from '@/utils/data'
import { setActiveList } from '@/core/list'
import Text from '@/components/common/Text'
import Loading from '@/components/common/Loading'
import { type Position } from './ListMenu'
import { scaleSizeH } from '@/utils/pixelRatio'
import WyAccountModal, { type WyAccountModalType } from './WyAccountModal'
import { logoutWyAccount, refreshPlaylists } from '@/core/wyAccount'
import * as navigations from '@/navigation/navigation'
import commonState from '@/store/common/state'

type FlatListType = FlatListProps<LX.List.MyListInfo>

const ITEM_HEIGHT = scaleSizeH(40)

const ListItem = memo(({ item, index, activeId, onPress, onShowMenu }: {
  onPress: (item: LX.List.MyListInfo) => void
  index: number
  activeId: string
  item: LX.List.MyListInfo
  onShowMenu: (item: LX.List.MyListInfo, index: number, position: { x: number, y: number, w: number, h: number }) => void
}) => {
  const theme = useTheme()
  const moreButtonRef = useRef<TouchableOpacity>(null)
  const fetching = useListFetching(item.id)

  const active = activeId == item.id

  const handleShowMenu = () => {
    if (moreButtonRef.current?.measure) {
      moreButtonRef.current.measure((fx, fy, width, height, px, py) => {
        // console.log(fx, fy, width, height, px, py)
        onShowMenu(item, index, { x: Math.ceil(px), y: Math.ceil(py), w: Math.ceil(width), h: Math.ceil(height) })
      })
    }
  }

  const handlePress = () => {
    onPress(item)
  }

  return (
    <View style={{ ...styles.listItem, height: ITEM_HEIGHT }}>
      {
        active
          ? <Icon style={styles.listActiveIcon} name="chevron-right" size={12} color={theme['c-primary-font']} />
          : null
      }
      { fetching ? <Loading color={active ? theme['c-primary-font'] : theme['c-font']} style={styles.loading} /> : null }
      <TouchableOpacity style={styles.listName} onPress={handlePress}>
        <Text numberOfLines={1} color={active ? theme['c-primary-font'] : theme['c-font']}>{item.name}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={handleShowMenu} ref={moreButtonRef} style={styles.listMoreBtn}>
        <Icon name="dots-vertical" color={theme['c-350']} size={12} />
      </TouchableOpacity>
    </View>
  )
}, (prevProps, nextProps) => {
  return !!(prevProps.item === nextProps.item &&
    prevProps.index === nextProps.index &&
    prevProps.item.name == nextProps.item.name &&
    prevProps.activeId != nextProps.item.id &&
    nextProps.activeId != nextProps.item.id
  )
})

const Row = ({ text, onPress, rightText, rightPress, muted }: {
  text: string
  onPress?: () => void
  rightText?: string
  rightPress?: () => void
  muted?: boolean
}) => {
  const theme = useTheme()
  return (
    <View style={{ ...styles.listItem, height: ITEM_HEIGHT }}>
      <TouchableOpacity style={styles.listName} onPress={onPress}>
        <Text numberOfLines={1} color={muted ? theme['c-350'] : theme['c-font']}>{text}</Text>
      </TouchableOpacity>
      {rightText
        ? (
            <TouchableOpacity style={styles.listMoreBtn} onPress={rightPress ?? onPress}>
              <Text numberOfLines={1} color={theme['c-350']}>{rightText}</Text>
            </TouchableOpacity>
          )
        : null}
    </View>
  )
}

export default ({ onShowMenu }: {
  onShowMenu: (info: { listInfo: LX.List.MyListInfo, index: number }, position: Position) => void
}) => {
  const flatListRef = useRef<FlatList>(null)
  const modalRef = useRef<WyAccountModalType>(null)
  const allList = useMyList()
  const activeListId = useActiveListId()
  const wyAccount = useWyAccount()

  const handleToggleList = (item: LX.List.MyListInfo) => {
    // setVisiblePanel(false)
    global.app_event.changeLoveListVisible(false)
    requestAnimationFrame(() => {
      setActiveList(item.id)
    })
  }

  const handleOpenDaily = () => {
    navigations.pushSonglistDetailScreen(commonState.componentIds.home!, {
      id: '__daily__',
      name: '每日推荐',
      author: '',
      img: '',
      desc: '',
      play_count: '',
      total: '',
      source: 'wy',
    })
  }

  const handleOpenCloud = (item: { id: string, name: string, author: string, img: string, desc: string, play_count: number | string, total: number }) => {
    navigations.pushSonglistDetailScreen(commonState.componentIds.home!, {
      id: item.id,
      name: item.name,
      author: item.author,
      img: item.img,
      desc: item.desc,
      play_count: String(item.play_count),
      total: String(item.total),
      source: 'wy',
    })
  }

  const handleLogout = async() => {
    await logoutWyAccount()
  }

  const handleRefresh = async() => {
    await refreshPlaylists().catch(() => {})
  }

  const openModal = () => modalRef.current?.show()

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    void saveListPosition(LIST_SCROLL_POSITION_KEY, nativeEvent.contentOffset.y)
  }

  const showMenu = (listInfo: LX.List.MyListInfo, index: number, position: Position) => {
    onShowMenu({ listInfo, index }, position)
  }

  useEffect(() => {
    void getListPosition(LIST_SCROLL_POSITION_KEY).then((offset) => {
      flatListRef.current?.scrollToOffset({ offset, animated: false })
    })
  }, [])

  const renderItem: FlatListType['renderItem'] = ({ item, index }) => (
    <ListItem
      key={item.id}
      item={item}
      index={index}
      activeId={activeListId}
      onPress={handleToggleList}
      onShowMenu={showMenu}
    />
  )
  const getkey: FlatListType['keyExtractor'] = item => item.id
  const getItemLayout: FlatListType['getItemLayout'] = (data, index) => {
    return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
  }

  const footer = (
    <View>
      {wyAccount.isLogin
        ? (
            <>
              <Row
                text={wyAccount.profile?.nickname ?? '已登录'}
                rightText="退出"
                rightPress={handleLogout}
              />
              <Row text="切换账号" onPress={openModal} />
              <Row text="每日推荐" onPress={handleOpenDaily} />
              {wyAccount.fetching
                ? <Row text="正在加载歌单…" muted />
                : wyAccount.playlists.length
                  ? wyAccount.playlists.map(item => (
                      <Row
                        key={item.id}
                        text={`${item.name}（${item.total}）`}
                        onPress={() => handleOpenCloud(item)}
                      />
                    ))
                  : <Row text="暂无歌单，点击刷新" onPress={handleRefresh} />}
            </>
          )
        : <Row text="网易云歌单" onPress={openModal} />}
    </View>
  )

  return (
    <>
      <FlatList
        ref={flatListRef}
        onScroll={handleScroll}
        style={styles.container}
        data={allList}
        maxToRenderPerBatch={9}
        // updateCellsBatchingPeriod={80}
        windowSize={9}
        removeClippedSubviews={true}
        initialNumToRender={18}
        renderItem={renderItem}
        keyExtractor={getkey}
        ListFooterComponent={footer}
        // extraData={activeIndex}
        getItemLayout={getItemLayout}
      />
      <WyAccountModal ref={modalRef} />
    </>
  )
}


const styles = createStyle({
  container: {
    flexShrink: 1,
    flexGrow: 0,
  },
  listItem: {
    height: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 5,
    paddingLeft: 5,
    // borderBottomWidth: BorderWidths.normal,
  },
  sectionLabel: {
    height: scaleSizeH(28),
    justifyContent: 'center',
    paddingLeft: 10,
    paddingRight: 5,
  },
  listActiveIcon: {
    // width: 18,
    marginLeft: 3,
    // paddingRight: 5,
    textAlign: 'center',
  },
  loading: {
    marginLeft: 5,
  },
  listName: {
    height: '100%',
    // height: 46,
    // paddingTop: 12,
    // paddingBottom: 12,
    justifyContent: 'center',
    flexGrow: 1,
    flexShrink: 1,
    paddingLeft: 5,
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
  // listNameText: {
  //   // height: 46,
  //   fontSize: 14,
  // },
  listMoreBtn: {
    height: '100%',
    width: 60,
    // height: 46,
    paddingRight: 5,
    justifyContent: 'center',
    alignItems: 'flex-end',
    // backgroundColor: 'rgba(0,0,0,0.1)',
  },
})
